using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Contracts;
using Dekovino.Customers.Application.Accounts;
using Dekovino.Customers.Domain;
using Dekovino.Customers.Domain.Customers;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Application.Profiles;

public sealed record CustomerAddressDto(
    Guid Id, string? Label, string RecipientName, string RecipientMobile, string Line, string? City, string? State, string Pincode, bool IsDefault);

/// <summary>"Account details": the profile is complete once the name is given.</summary>
public sealed record CustomerProfileDto(
    Guid UserId,
    string Mobile,
    string? Name,
    string? Email,
    bool ProfileComplete,
    string TermsVersion,
    DateTimeOffset TermsAcceptedAtUtc,
    IReadOnlyList<CustomerAddressDto> Addresses);

public sealed record UpdateProfileRequest(string Name, string? Email);

/// <summary>A delivery address; <see cref="IsDefault"/> makes it the one checkout suggests.</summary>
public sealed record SaveAddressRequest(
    string? Label, string RecipientName, string RecipientMobile, string Line, string? City, string? State, string Pincode, bool IsDefault = false);

/// <summary>A saved design. <see cref="IsAvailable"/> is false once it can no longer be bought.</summary>
public sealed record WishlistItemDto(
    Guid ProductId, string Name, string DesignCode, string BrandName, Uri ThumbnailUrl, bool IsAvailable, DateTimeOffset AddedAtUtc);

public sealed class UpdateProfileRequestValidator : AbstractValidator<UpdateProfileRequest>
{
    public UpdateProfileRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Customer.NameMaxLength);
        RuleFor(x => x.Email).MaximumLength(Customer.EmailMaxLength).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
    }
}

public sealed class SaveAddressRequestValidator : AbstractValidator<SaveAddressRequest>
{
    public SaveAddressRequestValidator()
    {
        RuleFor(x => x.Label).MaximumLength(CustomerAddress.LabelMaxLength);
        RuleFor(x => x.RecipientName).NotEmpty().MaximumLength(CustomerAddress.NameMaxLength);
        RuleFor(x => x.RecipientMobile).NotEmpty().Must(PhoneNumber.IsValid).WithMessage("Enter a valid mobile number.");
        RuleFor(x => x.Line).NotEmpty().MaximumLength(CustomerAddress.LineMaxLength);
        RuleFor(x => x.City).MaximumLength(CustomerAddress.PlaceMaxLength);
        RuleFor(x => x.State).MaximumLength(CustomerAddress.PlaceMaxLength);
        RuleFor(x => x.Pincode).NotEmpty().Must(Pincode.IsValid).WithMessage("Enter a 6-digit pincode.");
    }
}

internal sealed class CustomerOfUserSpec : Specification<Customer>
{
    public CustomerOfUserSpec(Guid userId) => AddCriteria(c => c.UserId == userId);
}

/// <summary>The signed-in customer's account details, saved addresses and wishlist.</summary>
public sealed class CustomerProfileService
{
    private readonly IRepository<Customer> _customers;
    private readonly ICustomersUnitOfWork _unitOfWork;
    private readonly IStoreCatalogue _catalogue;
    private readonly ICustomerAccounts _accounts;
    private readonly IClock _clock;
    private readonly CustomersOptions _options;

    public CustomerProfileService(
        IRepository<Customer> customers,
        ICustomersUnitOfWork unitOfWork,
        IStoreCatalogue catalogue,
        ICustomerAccounts accounts,
        IClock clock,
        IOptions<CustomersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _customers = customers;
        _unitOfWork = unitOfWork;
        _catalogue = catalogue;
        _accounts = accounts;
        _clock = clock;
        _options = options.Value;
    }

    public async Task<CustomerProfileDto> GetAsync(Guid userId, CancellationToken cancellationToken = default) =>
        ToDto(await LoadAsync(userId, cancellationToken).ConfigureAwait(false));

    public async Task<CustomerProfileDto> UpdateAsync(Guid userId, UpdateProfileRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var profile = await ChangeAsync(userId, c => c.UpdateProfile(request.Name, request.Email), cancellationToken).ConfigureAwait(false);
        await _accounts.SetNameAsync(userId, profile.Name!, cancellationToken).ConfigureAwait(false);
        return profile;
    }

    public Task<CustomerProfileDto> AddAddressAsync(Guid userId, SaveAddressRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return ChangeAsync(userId, c => c.AddAddress(Details(request), request.IsDefault, _options.MaxAddresses), cancellationToken);
    }

    public Task<CustomerProfileDto> UpdateAddressAsync(Guid userId, Guid addressId, SaveAddressRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return ChangeAsync(userId, c => c.UpdateAddress(addressId, Details(request), request.IsDefault), cancellationToken);
    }

    public Task<CustomerProfileDto> RemoveAddressAsync(Guid userId, Guid addressId, CancellationToken cancellationToken = default) =>
        ChangeAsync(userId, c => c.RemoveAddress(addressId), cancellationToken);

    /// <summary>Saved designs, newest first.</summary>
    public async Task<IReadOnlyList<WishlistItemDto>> WishlistAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var customer = await LoadAsync(userId, cancellationToken).ConfigureAwait(false);
        var saved = customer.Wishlist.OrderByDescending(w => w.AddedAtUtc).ToList();
        var products = (await _catalogue.FindProductsAsync(saved.Select(w => w.ProductId).ToList(), cancellationToken).ConfigureAwait(false))
            .ToDictionary(p => p.Id);

        return saved
            .Where(w => products.ContainsKey(w.ProductId))
            .Select(w =>
            {
                var p = products[w.ProductId];
                return new WishlistItemDto(p.Id, p.Name, p.DesignCode, p.BrandName, p.ThumbnailUrl, p.IsAvailable, w.AddedAtUtc);
            })
            .ToList();
    }

    /// <summary>Saves a design that can be bought now.</summary>
    public async Task<IReadOnlyList<WishlistItemDto>> SaveAsync(Guid userId, Guid productId, CancellationToken cancellationToken = default)
    {
        var product = (await _catalogue.FindProductsAsync([productId], cancellationToken).ConfigureAwait(false)).FirstOrDefault();
        if (product is not { IsAvailable: true })
        {
            throw new NotFoundException($"Product {productId} is not available.", CustomersErrors.ProductNotAvailable);
        }

        await ChangeAsync(userId, c => c.Save(productId, _clock.UtcNow, _options.MaxWishlistItems), cancellationToken).ConfigureAwait(false);
        return await WishlistAsync(userId, cancellationToken).ConfigureAwait(false);
    }

    public async Task<IReadOnlyList<WishlistItemDto>> UnsaveAsync(Guid userId, Guid productId, CancellationToken cancellationToken = default)
    {
        await ChangeAsync(userId, c => c.Unsave(productId), cancellationToken).ConfigureAwait(false);
        return await WishlistAsync(userId, cancellationToken).ConfigureAwait(false);
    }

    private async Task<CustomerProfileDto> ChangeAsync(Guid userId, Action<Customer> change, CancellationToken cancellationToken)
    {
        var customer = await LoadAsync(userId, cancellationToken).ConfigureAwait(false);
        change(customer);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return ToDto(customer);
    }

    private async Task<Customer> LoadAsync(Guid userId, CancellationToken cancellationToken) =>
        await _customers.FirstOrDefaultAsync(new CustomerOfUserSpec(userId), cancellationToken).ConfigureAwait(false)
        ?? throw new UnauthorizedAccessException("This is only available to customer accounts.");

    private static AddressDetails Details(SaveAddressRequest r) => new(r.Label, r.RecipientName, r.RecipientMobile, r.Line, r.City, r.State, r.Pincode);

    private static CustomerProfileDto ToDto(Customer c) => new(
        c.UserId, c.Mobile, c.Name, c.Email, c.IsProfileComplete, c.TermsVersion, c.TermsAcceptedAtUtc,
        c.Addresses
            .OrderByDescending(a => a.IsDefault)
            .ThenBy(a => a.Id)
            .Select(a => new CustomerAddressDto(a.Id, a.Label, a.RecipientName, a.RecipientMobile, a.Line, a.City, a.State, a.Pincode, a.IsDefault))
            .ToList());
}
