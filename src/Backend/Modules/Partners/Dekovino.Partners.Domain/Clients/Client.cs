using Dekovino.Partners.Domain.Dealers;

namespace Dekovino.Partners.Domain.Clients;

/// <summary>Editable details of a client company.</summary>
public sealed record ClientProfile(string Name, string Email, string? Gst, string? EnquiryMobile, string? SalesMobile);

/// <summary>
/// A client company (brand owner). Each client is a tenant: its dealers, brands and
/// products carry its id as their TenantId. Signs in with <see cref="Partner.Email"/>.
/// </summary>
public sealed class Client : Partner
{
    private readonly List<Dealer> _dealers = [];

    private Client()
    {
    }

    public string? EnquiryMobile { get; private set; }

    public string? SalesMobile { get; private set; }

    /// <summary>The client's dealers. Mapped for queries (counts); never loaded to change dealers.</summary>
    public IReadOnlyCollection<Dealer> Dealers => _dealers;

    public static Client Onboard(string code, ClientProfile profile, DateOnly onboardedOn, DateOnly? accessValidTill)
    {
        var client = new Client();
        client.Initialize(code, onboardedOn, accessValidTill);
        client.UpdateProfile(profile);
        return client;
    }

    public void UpdateProfile(ClientProfile profile)
    {
        ArgumentNullException.ThrowIfNull(profile);
        SetName(profile.Name);
        SetEmail(profile.Email, required: true);
        SetGst(profile.Gst);
        EnquiryMobile = Phone(profile.EnquiryMobile, "Enquiry mobile", required: false);
        SalesMobile = Phone(profile.SalesMobile, "Sales mobile", required: false);
    }
}
