using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Customers.Domain.Customers;

/// <summary>A delivery address as the customer enters it ("Deliver to": self or someone else).</summary>
public sealed record AddressDetails(
    string? Label, string RecipientName, string RecipientMobile, string Line, string? City, string? State, string Pincode);

/// <summary>A saved delivery address. One address of a customer is the default.</summary>
public sealed class CustomerAddress
{
    public const int LabelMaxLength = 50;
    public const int NameMaxLength = 200;
    public const int LineMaxLength = 500;
    public const int PlaceMaxLength = 100;

    private CustomerAddress()
    {
        RecipientName = string.Empty;
        RecipientMobile = string.Empty;
        Line = string.Empty;
        Pincode = string.Empty;
    }

    public Guid Id { get; private set; }

    public string? Label { get; private set; }

    public string RecipientName { get; private set; }

    public string RecipientMobile { get; private set; }

    public string Line { get; private set; }

    public string? City { get; private set; }

    public string? State { get; private set; }

    public string Pincode { get; private set; }

    public bool IsDefault { get; internal set; }

    internal static CustomerAddress Create(AddressDetails details)
    {
        var address = new CustomerAddress { Id = Guid.CreateVersion7() };
        address.Set(details);
        return address;
    }

    /// <summary>True when both are the same place for the same recipient (case, extra spaces and the label are ignored).</summary>
    internal bool SameAs(CustomerAddress other)
    {
        ArgumentNullException.ThrowIfNull(other);
        static string Key(string? text) => string.Join(' ', (text ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).ToUpperInvariant();
        return Key(RecipientName) == Key(other.RecipientName) && RecipientMobile == other.RecipientMobile && Key(Line) == Key(other.Line)
            && Key(City) == Key(other.City) && Key(State) == Key(other.State) && Pincode == other.Pincode;
    }

    internal void Set(AddressDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        if (!PhoneNumber.IsValid(details.RecipientMobile))
        {
            throw new DomainException("Enter a valid mobile number for the recipient.", CustomersErrors.InvalidMobile);
        }

        if (!BuildingBlocks.Abstractions.Values.Pincode.IsValid(details.Pincode))
        {
            throw new DomainException("Enter a 6-digit pincode.", CustomersErrors.InvalidPincode);
        }

        Label = Customer.Optional(details.Label, LabelMaxLength, "Label");
        RecipientName = Customer.Required(details.RecipientName, NameMaxLength, "Recipient name");
        RecipientMobile = PhoneNumber.Normalize(details.RecipientMobile);
        Line = Customer.Required(details.Line, LineMaxLength, "Address");
        City = Customer.Optional(details.City, PlaceMaxLength, "City");
        State = Customer.Optional(details.State, PlaceMaxLength, "State");
        Pincode = BuildingBlocks.Abstractions.Values.Pincode.Create(details.Pincode).Value;
    }
}

/// <summary>A product the customer saved (heart).</summary>
public sealed record WishlistItem(Guid ProductId, DateTimeOffset AddedAtUtc);

/// <summary>
/// A customer (end user) of the storefront. Signs in with the mobile number and a one-time
/// code; <see cref="UserId"/> is the sign-in account. Spans every client (no tenant). The
/// profile is complete once the name is given; the terms version accepted at sign-up is kept.
/// </summary>
public sealed class Customer : AuditableAggregate
{
    public const int NameMaxLength = 200;
    public const int EmailMaxLength = 256;
    public const int MobileMaxLength = 20;
    public const int TermsVersionMaxLength = 32;

    private readonly List<CustomerAddress> _addresses = [];
    private readonly List<WishlistItem> _wishlist = [];

    private Customer()
    {
        Mobile = string.Empty;
        TermsVersion = string.Empty;
    }

    public Guid UserId { get; private set; }

    /// <summary>Normalised mobile number (the sign-in name).</summary>
    public string Mobile { get; private set; }

    public string? Name { get; private set; }

    public string? Email { get; private set; }

    /// <summary>The terms and conditions version accepted at sign-up.</summary>
    public string TermsVersion { get; private set; }

    public DateTimeOffset TermsAcceptedAtUtc { get; private set; }

    public IReadOnlyCollection<CustomerAddress> Addresses => _addresses;

    public IReadOnlyCollection<WishlistItem> Wishlist => _wishlist;

    public bool IsProfileComplete => Name is not null;

    public static Customer Register(Guid userId, string mobile, string termsVersion, DateTimeOffset now)
    {
        if (userId == Guid.Empty)
        {
            throw new DomainException("A customer needs a sign-in account.", CustomersErrors.Required);
        }

        if (!PhoneNumber.IsValid(mobile))
        {
            throw new DomainException("Enter a valid mobile number.", CustomersErrors.InvalidMobile);
        }

        return new Customer
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Mobile = PhoneNumber.Normalize(mobile),
            TermsVersion = Required(termsVersion, TermsVersionMaxLength, "Terms version"),
            TermsAcceptedAtUtc = now,
        };
    }

    public void UpdateProfile(string name, string? email)
    {
        Name = Required(name, NameMaxLength, "Name");
        Email = Optional(email, EmailMaxLength, "Email")?.ToLowerInvariant();
    }

    /// <summary>Saves an address (the first one, or one marked default, becomes the default).</summary>
    public CustomerAddress AddAddress(AddressDetails details, bool makeDefault, int maxAddresses)
    {
        // The same address again is not saved twice: the one already saved is used (and made default when asked).
        var candidate = CustomerAddress.Create(details);
        var existing = _addresses.Find(a => a.SameAs(candidate));
        if (existing is not null)
        {
            if (makeDefault)
            {
                MakeDefault(existing);
            }

            return existing;
        }

        if (_addresses.Count >= maxAddresses)
        {
            throw new DomainException($"You can save up to {maxAddresses} addresses.", CustomersErrors.AddressLimit);
        }

        var address = candidate;
        _addresses.Add(address);
        if (makeDefault || _addresses.Count == 1)
        {
            MakeDefault(address);
        }

        return address;
    }

    public void UpdateAddress(Guid addressId, AddressDetails details, bool makeDefault)
    {
        var address = FindAddress(addressId);
        var candidate = CustomerAddress.Create(details);
        if (_addresses.Exists(a => a.Id != addressId && a.SameAs(candidate)))
        {
            throw new DomainException("You already saved this address.", CustomersErrors.AddressExists);
        }

        address.Set(details);
        if (makeDefault)
        {
            MakeDefault(address);
        }
    }

    /// <summary>Removes an address; when it was the default, the oldest remaining one becomes the default.</summary>
    public void RemoveAddress(Guid addressId)
    {
        var address = FindAddress(addressId);
        _addresses.Remove(address);
        if (address.IsDefault && _addresses.Count > 0)
        {
            MakeDefault(_addresses[0]);
        }
    }

    /// <summary>Saves a product to the wishlist (no change if already saved).</summary>
    public void Save(Guid productId, DateTimeOffset now, int maxItems)
    {
        if (_wishlist.Exists(w => w.ProductId == productId))
        {
            return;
        }

        if (_wishlist.Count >= maxItems)
        {
            throw new DomainException($"Your wishlist can hold up to {maxItems} designs.", CustomersErrors.WishlistLimit);
        }

        _wishlist.Add(new WishlistItem(productId, now));
    }

    public void Unsave(Guid productId) => _wishlist.RemoveAll(w => w.ProductId == productId);

    internal static string Required(string? value, int maxLength, string field) =>
        Optional(value, maxLength, field) ?? throw new DomainException($"{field} is required.", CustomersErrors.Required);

    internal static string? Optional(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength
            ? trimmed
            : throw new DomainException($"{field} can be at most {maxLength} characters.", CustomersErrors.TooLong);
    }

    private void MakeDefault(CustomerAddress address)
    {
        foreach (var a in _addresses)
        {
            a.IsDefault = ReferenceEquals(a, address);
        }
    }

    private CustomerAddress FindAddress(Guid addressId) =>
        _addresses.Find(a => a.Id == addressId)
        ?? throw new NotFoundException($"Address {addressId} was not found.", CustomersErrors.AddressNotFound);
}
