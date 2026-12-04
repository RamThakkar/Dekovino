namespace Dekovino.Partners.Domain;

/// <summary>Whether a client or dealer may use the platform.</summary>
public enum PartnerStatus
{
    /// <summary>Onboarded without an access end date yet; cannot sign in until activated (renewed).</summary>
    PendingActivation = 0,

    /// <summary>May sign in until <see cref="Partner.AccessValidTill"/>.</summary>
    Active = 1,

    /// <summary>Access withdrawn by an administrator; restore to re-enable.</summary>
    Revoked = 2,
}
