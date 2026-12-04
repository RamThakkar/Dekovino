using System.ComponentModel.DataAnnotations;

namespace Dekovino.Partners.Application;

/// <summary>Partners module settings, bound from <c>Partners</c>.</summary>
public sealed class PartnersOptions
{
    public const string SectionName = "Partners";

    /// <summary>Most rows accepted by one client or dealer import.</summary>
    [Range(1, 1000)]
    public int ImportMaxRows { get; set; } = 50;

    /// <summary>Role given to client sign-in accounts (created if missing).</summary>
    [Required]
    public string ClientRole { get; set; } = "Client Admin";

    /// <summary>Role given to dealer sign-in accounts (created if missing).</summary>
    [Required]
    public string DealerRole { get; set; } = "Dealer";

    /// <summary>Upload purpose (Storage:UploadPolicies) for client ID proofs.</summary>
    [Required]
    public string ClientIdProofPurpose { get; set; } = "client-id-proof";

    /// <summary>Upload purpose (Storage:UploadPolicies) for dealer ID proofs.</summary>
    [Required]
    public string DealerIdProofPurpose { get; set; } = "dealer-id-proof";

    /// <summary>Dealers must replace the password Admin gave them at their first sign-in (MS 4).</summary>
    public bool DealerMustChangePassword { get; set; } = true;

    /// <summary>Notice kind (Notifications:RequestKinds) for a client's "remind dealer to activate".</summary>
    [Required]
    public string DealerActivationReminderKind { get; set; } = "dealer-activation-reminder";

    /// <summary>Notice kind logged for the client when its account is created at onboarding.</summary>
    [Required]
    public string ClientAccountCreatedKind { get; set; } = "client-account-created";

    /// <summary>Notice kind logged for the client when Admin sets its password.</summary>
    [Required]
    public string ClientPasswordChangedKind { get; set; } = "client-password-changed";

    /// <summary>Notice kind logged for the dealer when Admin sets its password.</summary>
    [Required]
    public string DealerPasswordChangedKind { get; set; } = "dealer-password-changed";
}

/// <summary>Code kinds (configured under <c>Codes</c>) issued by this module.</summary>
public static class PartnerCodeKinds
{
    public const string Client = "client";
    public const string Dealer = "dealer";
}
