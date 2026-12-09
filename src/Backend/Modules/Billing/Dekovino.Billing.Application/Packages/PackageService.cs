using Dekovino.Billing.Domain;
using Dekovino.Billing.Domain.Packages;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Values;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Billing.Application.Packages;

public sealed record PackageDto(
    Guid Id, string Code, string Name, string? Description, decimal Price, string Currency, int ValidityDays, bool IsActive);

public sealed record SearchPackagesQuery(string? Search, bool? IsActive, int PageNumber, int PageSize);

public sealed record SavePackageRequest(string Name, string? Description, decimal Price, int ValidityDays, bool IsActive = true);

public sealed class SavePackageRequestValidator : AbstractValidator<SavePackageRequest>
{
    public SavePackageRequestValidator(IOptions<BillingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var maxDays = options.Value.MaxPackageValidityDays;
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Package.NameMaxLength);
        RuleFor(x => x.Description).MaximumLength(Package.DescriptionMaxLength);
        RuleFor(x => x.Price).GreaterThan(0).Must(Money.HasValidScale)
            .WithMessage("Enter a price up to ₹10 crore with at most 2 decimals.");
        RuleFor(x => x.ValidityDays).InclusiveBetween(1, maxDays);
    }
}

internal sealed class SearchPackagesSpec : Specification<Package>
{
    public SearchPackagesSpec(SearchPackagesQuery query)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Name.Contains(term) || p.Code.Contains(term));
        }

        if (query.IsActive is { } active)
        {
            AddCriteria(p => p.IsActive == active);
        }

        AddOrderBy(p => p.Price);
        AddOrderBy(p => p.Name);
        AddOrderBy(p => p.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

internal sealed class PackageNameTakenSpec : Specification<Package>
{
    public PackageNameTakenSpec(string name, Guid? exceptId)
    {
        var trimmed = name.Trim();
        AddCriteria(p => p.Name == trimmed);
        if (exceptId is { } id)
        {
            AddCriteria(p => p.Id != id);
        }
    }
}

/// <summary>"Package prices" (and the package list on "Payments &amp; subscriptions").</summary>
public sealed class PackageService
{
    private readonly IRepository<Package> _packages;
    private readonly IBillingUnitOfWork _unitOfWork;
    private readonly ICodeGenerator _codes;
    private readonly BillingOptions _options;

    public PackageService(IRepository<Package> packages, IBillingUnitOfWork unitOfWork, ICodeGenerator codes, IOptions<BillingOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _packages = packages;
        _unitOfWork = unitOfWork;
        _codes = codes;
        _options = options.Value;
    }

    public async Task<PagedResult<PackageDto>> SearchAsync(SearchPackagesQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _packages.PageAsync(new SearchPackagesSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        return new PagedResult<PackageDto>(page.Items.Select(ToDto).ToList(), page.TotalCount, page.PageNumber, page.PageSize);
    }

    public async Task<PackageDto> GetAsync(Guid id, CancellationToken cancellationToken = default) =>
        ToDto(await LoadAsync(id, cancellationToken).ConfigureAwait(false));

    public async Task<PackageDto> CreateAsync(SavePackageRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        await EnsureNameFreeAsync(request.Name, null, cancellationToken).ConfigureAwait(false);
        var code = await _codes.NextAsync(BillingCodeKinds.Package, cancellationToken).ConfigureAwait(false);
        var package = Package.Create(code, request.Name, request.Description, request.Price, request.ValidityDays, _options.MaxPackageValidityDays);
        if (!request.IsActive)
        {
            package.Update(request.Name, request.Description, request.Price, request.ValidityDays, false, _options.MaxPackageValidityDays);
        }

        await _packages.AddAsync(package, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(package);
    }

    public async Task<PackageDto> UpdateAsync(Guid id, SavePackageRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var package = await LoadAsync(id, cancellationToken).ConfigureAwait(false);
        await EnsureNameFreeAsync(request.Name, id, cancellationToken).ConfigureAwait(false);
        package.Update(request.Name, request.Description, request.Price, request.ValidityDays, request.IsActive, _options.MaxPackageValidityDays);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(package);
    }

    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        _packages.Remove(await LoadAsync(id, cancellationToken).ConfigureAwait(false));
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private PackageDto ToDto(Package p) =>
        new(p.Id, p.Code, p.Name, p.Description, p.Price, _options.Currency, p.ValidityDays, p.IsActive);

    private async Task EnsureNameFreeAsync(string name, Guid? exceptId, CancellationToken cancellationToken)
    {
        if (await _packages.AnyAsync(new PackageNameTakenSpec(name, exceptId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException($"A package named '{name.Trim()}' already exists.", BillingErrors.PackageNameTaken);
        }
    }

    private async Task<Package> LoadAsync(Guid id, CancellationToken cancellationToken) =>
        await _packages.GetByIdAsync(id, cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Package {id} was not found.", BillingErrors.PackageNotFound);
}
