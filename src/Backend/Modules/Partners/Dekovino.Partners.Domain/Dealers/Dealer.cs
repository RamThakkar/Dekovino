using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Partners.Domain.Dealers;

/// <summary>Editable details of a dealer.</summary>
public sealed record DealerProfile(
    string Name,
    string Mobile,
    string? Email,
    string? ReferenceCode,
    string? Address,
    string? Gst);

/// <summary>
/// A brand a dealer sells (a Catalogue brand of the dealer's client), assigned by Admin.
/// The dealer activates it in the app before its orders reach them (MS 4).
/// </summary>
public sealed class DealerBrand
{
    public DealerBrand(Guid brandId) => BrandId = brandId;

    public Guid BrandId { get; private set; }

    /// <summary>When the dealer activated the brand; null while not active.</summary>
    public DateTimeOffset? ActivatedAtUtc { get; private set; }

    public bool IsActive => ActivatedAtUtc is not null;

    internal void SetActive(bool active, DateTimeOffset now) => ActivatedAtUtc = active ? ActivatedAtUtc ?? now : null;
}

/// <summary>A pincode the dealer delivers to.</summary>
public sealed record DealerPincode(string Code);

/// <summary>
/// A dealer of one client (its tenant). Signs in with <see cref="Mobile"/>. Sells
/// one or more of the client's brands and serves a set of pincodes.
/// </summary>
public sealed class Dealer : Partner, ITenantOwned
{
    public const int ReferenceCodeMaxLength = 50;
    public const int AddressMaxLength = 500;

    private readonly List<DealerBrand> _brands = [];
    private readonly List<DealerPincode> _servicePincodes = [];

    private Dealer()
    {
        Mobile = string.Empty;
    }

    /// <summary>The client this dealer belongs to (tenant row-level security key).</summary>
    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    /// <summary>Normalised mobile number; also the sign-in name.</summary>
    public string Mobile { get; private set; }

    /// <summary>The dealer's own code or reference, as given by the client.</summary>
    public string? ReferenceCode { get; private set; }

    public string? Address { get; private set; }

    public IReadOnlyCollection<DealerBrand> Brands => _brands;

    public IReadOnlyCollection<DealerPincode> ServicePincodes => _servicePincodes;

    public static Dealer Onboard(
        string code,
        Guid clientId,
        DealerProfile profile,
        IEnumerable<Guid> brandIds,
        IEnumerable<string> pincodes,
        DateOnly onboardedOn,
        DateOnly? accessValidTill)
    {
        if (clientId == Guid.Empty)
        {
            throw new DomainException("A dealer must belong to a client.", PartnerErrors.Required);
        }

        var dealer = new Dealer { TenantId = clientId };
        dealer.Initialize(code, onboardedOn, accessValidTill);
        dealer.UpdateProfile(profile);
        dealer.AssignBrands(brandIds);
        dealer.SetServiceArea(pincodes);
        return dealer;
    }

    public void UpdateProfile(DealerProfile profile)
    {
        ArgumentNullException.ThrowIfNull(profile);
        SetName(profile.Name);
        Mobile = Phone(profile.Mobile, "Mobile", required: true)!;
        SetEmail(profile.Email, required: false);
        ReferenceCode = Optional(profile.ReferenceCode, ReferenceCodeMaxLength, "Dealer code");
        Address = Optional(profile.Address, AddressMaxLength, "Address");
        SetGst(profile.Gst);
    }

    /// <summary>Replaces the brand set (at least one). Unchanged brands keep their rows.</summary>
    public void AssignBrands(IEnumerable<Guid> brandIds)
    {
        ArgumentNullException.ThrowIfNull(brandIds);
        var target = brandIds.Where(id => id != Guid.Empty).ToHashSet();
        if (target.Count == 0)
        {
            throw new DomainException("A dealer needs at least one brand.", PartnerErrors.NoBrands);
        }

        _brands.RemoveAll(b => !target.Contains(b.BrandId));
        foreach (var id in target.Where(id => _brands.TrueForAll(b => b.BrandId != id)))
        {
            _brands.Add(new DealerBrand(id));
        }
    }

    /// <summary>The dealer activates (or deactivates) one of its assigned brands.</summary>
    public void SetBrandActive(Guid brandId, bool active, DateTimeOffset now)
    {
        var brand = _brands.Find(b => b.BrandId == brandId)
            ?? throw new DomainException("This brand is not assigned to the dealer.", PartnerErrors.UnknownBrand);
        brand.SetActive(active, now);
    }

    /// <summary>Replaces the service pincodes (at least one, each a valid pincode).</summary>
    public void SetServiceArea(IEnumerable<string> pincodes)
    {
        ArgumentNullException.ThrowIfNull(pincodes);
        var target = new HashSet<string>(StringComparer.Ordinal);
        foreach (var raw in pincodes.Where(p => !string.IsNullOrWhiteSpace(p)))
        {
            if (!Pincode.IsValid(raw))
            {
                throw new DomainException($"'{raw}' is not a valid pincode.", PartnerErrors.InvalidPincode);
            }

            target.Add(Pincode.Create(raw).Value);
        }

        if (target.Count == 0)
        {
            throw new DomainException("A dealer needs at least one service pincode.", PartnerErrors.NoServiceArea);
        }

        _servicePincodes.RemoveAll(p => !target.Contains(p.Code));
        foreach (var code in target.Where(c => _servicePincodes.TrueForAll(p => p.Code != c)))
        {
            _servicePincodes.Add(new DealerPincode(code));
        }
    }
}
