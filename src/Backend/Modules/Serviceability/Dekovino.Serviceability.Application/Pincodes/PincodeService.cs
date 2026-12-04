using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.Serviceability.Application.Pincodes.Contracts;
using Dekovino.Serviceability.Application.Pincodes.Specifications;
using Dekovino.Serviceability.Domain.Pincodes;

namespace Dekovino.Serviceability.Application.Pincodes;

/// <summary>
/// Orchestrates pincode use cases over the generic repository and unit of work.
/// Note: repository writes only stage changes; <see cref="IUnitOfWork.SaveChangesAsync"/>
/// commits them, so each use case is a single atomic transaction.
/// </summary>
public sealed class PincodeService : IPincodeService
{
    private readonly IRepository<ServiceablePincode> _repository;
    private readonly IServiceabilityUnitOfWork _unitOfWork;

    public PincodeService(IRepository<ServiceablePincode> repository, IServiceabilityUnitOfWork unitOfWork)
    {
        _repository = repository;
        _unitOfWork = unitOfWork;
    }

    public async Task<ServiceablePincodeDto> RegisterAsync(
        RegisterPincodeRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var code = Pincode.Create(request.Code);

        var exists = await _repository
            .AnyAsync(new PincodeByCodeSpec(code.Value), cancellationToken)
            .ConfigureAwait(false);

        if (exists)
        {
            throw new ConflictException($"Pincode {code.Value} is already registered.", "pincode.already_registered");
        }

        var entity = ServiceablePincode.Register(code, request.Region, request.IsServiceable);

        await _repository.AddAsync(entity, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        return ToDto(entity);
    }

    public Task<PagedResult<ServiceablePincodeDto>> SearchAsync(
        SearchPincodesQuery query,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);

        var spec = new SearchPincodesSpec(query);
        return _repository.PageAsync(spec, query.PageNumber, query.PageSize, cancellationToken);
    }

    public async Task<ServiceablePincodeDto?> GetByCodeAsync(
        string code,
        CancellationToken cancellationToken = default)
    {
        var normalized = Pincode.Create(code).Value;

        var entity = await _repository
            .FirstOrDefaultAsync(new PincodeByCodeSpec(normalized), cancellationToken)
            .ConfigureAwait(false);

        return entity is null ? null : ToDto(entity);
    }

    public async Task SetServiceableAsync(
        string code,
        bool isServiceable,
        CancellationToken cancellationToken = default)
    {
        var normalized = Pincode.Create(code).Value;

        var entity = await _repository
            .FirstOrDefaultAsync(new PincodeByCodeSpec(normalized), cancellationToken)
            .ConfigureAwait(false)
            ?? throw new NotFoundException($"Pincode {normalized} was not found.");

        if (isServiceable)
        {
            entity.MarkServiceable();
        }
        else
        {
            entity.MarkUnserviceable();
        }

        _repository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    public async Task RemoveAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = Pincode.Create(code).Value;

        var entity = await _repository
            .FirstOrDefaultAsync(new PincodeByCodeSpec(normalized), cancellationToken)
            .ConfigureAwait(false)
            ?? throw new NotFoundException($"Pincode {normalized} was not found.");

        // Soft delete: the DbContext converts this to an UPDATE automatically.
        _repository.Remove(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    private static ServiceablePincodeDto ToDto(ServiceablePincode p) =>
        new(p.Id, p.Code, p.Region, p.IsServiceable, p.CreatedAtUtc);
}
