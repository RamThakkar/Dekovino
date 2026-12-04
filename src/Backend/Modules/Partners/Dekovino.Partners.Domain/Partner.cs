using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Partners.Domain;

/// <summary>
/// What clients and dealers share: a human code, name, contact details, an
/// access period with its status, an optional ID proof file and the sign-in
/// account. The access rules (renew, revoke, restore) live here once.
/// </summary>
public abstract class Partner : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable
{
    public const int CodeMaxLength = 32;
    public const int NameMaxLength = 200;
    public const int EmailMaxLength = 256;
    public const int PhoneMaxLength = 20;
    public const int GstMaxLength = 15;
    public const int FileKeyMaxLength = 512;

    protected Partner()
    {
        Code = string.Empty;
        Name = string.Empty;
    }

    /// <summary>Human-readable code shown in the portals (e.g. CLI-0001). The key is <see cref="Entity{TId}.Id"/>.</summary>
    public string Code { get; private set; }

    public string Name { get; private set; }

    public string? Email { get; private set; }

    /// <summary>GSTIN, upper case.</summary>
    public string? Gst { get; private set; }

    public DateOnly OnboardedOn { get; private set; }

    /// <summary>Last day of access; null until the partner is activated.</summary>
    public DateOnly? AccessValidTill { get; private set; }

    public PartnerStatus Status { get; private set; }

    /// <summary>The sign-in account (Identity user id).</summary>
    public Guid? UserId { get; private set; }

    /// <summary>Storage key of the private ID proof file.</summary>
    public string? IdProofKey { get; private set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }

    /// <summary>The account may sign in (status only; the end date is checked at sign-in).</summary>
    public bool CanSignIn() => Status == PartnerStatus.Active;

    public bool IsAccessExpired(DateOnly today) => AccessValidTill is { } until && until < today;

    /// <summary>Sets the access period. Starts as Active with an end date, otherwise Pending activation.</summary>
    protected void Initialize(string code, DateOnly onboardedOn, DateOnly? accessValidTill)
    {
        Id = Guid.CreateVersion7();
        Code = Required(code, CodeMaxLength, "Code");
        ChangeAccessPeriod(onboardedOn, accessValidTill);
        Status = accessValidTill is null ? PartnerStatus.PendingActivation : PartnerStatus.Active;
    }

    protected void SetName(string name) => Name = Required(name, NameMaxLength, "Name");

    protected void SetEmail(string? email, bool required)
    {
        var value = required ? Required(email, EmailMaxLength, "Email") : Optional(email, EmailMaxLength, "Email");
        Email = value?.ToLowerInvariant();
    }

    protected void SetGst(string? gst) => Gst = Optional(gst, GstMaxLength, "GST number")?.ToUpperInvariant();

    /// <summary>Edits the dates without changing the status (use <see cref="Renew"/> to activate).</summary>
    public void ChangeAccessPeriod(DateOnly onboardedOn, DateOnly? accessValidTill)
    {
        if (accessValidTill is { } until && until < onboardedOn)
        {
            throw new DomainException("The access end date cannot be before the onboarding date.", PartnerErrors.InvalidAccessPeriod);
        }

        OnboardedOn = onboardedOn;
        AccessValidTill = accessValidTill;
    }

    /// <summary>"Renew activation": sets a new end date (today or later) and makes the partner Active.</summary>
    public void Renew(DateOnly accessValidTill, DateOnly today)
    {
        if (accessValidTill < today)
        {
            throw new DomainException("The new access end date must be today or later.", PartnerErrors.RenewalInPast);
        }

        ChangeAccessPeriod(OnboardedOn, accessValidTill);
        Status = PartnerStatus.Active;
    }

    public void Revoke()
    {
        if (Status == PartnerStatus.Revoked)
        {
            throw new DomainException($"{Code} is already revoked.", PartnerErrors.AlreadyRevoked);
        }

        Status = PartnerStatus.Revoked;
    }

    /// <summary>Undoes a revoke: Active again, or Pending activation when there is no end date.</summary>
    public void Restore()
    {
        if (Status != PartnerStatus.Revoked)
        {
            throw new DomainException($"{Code} is not revoked.", PartnerErrors.NotRevoked);
        }

        Status = AccessValidTill is null ? PartnerStatus.PendingActivation : PartnerStatus.Active;
    }

    public void LinkAccount(Guid userId)
    {
        if (UserId is not null)
        {
            throw new InvalidOperationException($"{Code} already has a sign-in account.");
        }

        UserId = userId;
    }

    /// <summary>Replaces the ID proof; returns the previous key so the caller can delete that file.</summary>
    public string? ReplaceIdProof(string? key)
    {
        var previous = IdProofKey;
        IdProofKey = Optional(key, FileKeyMaxLength, "ID proof");
        return previous;
    }

    /// <summary>Validated, normalised phone number (see <see cref="PhoneNumber"/>); null when empty and optional.</summary>
    protected static string? Phone(string? value, string field, bool required)
    {
        var trimmed = required ? Required(value, PhoneMaxLength, field) : Optional(value, PhoneMaxLength, field);
        if (trimmed is null)
        {
            return null;
        }

        return PhoneNumber.IsValid(trimmed)
            ? PhoneNumber.Normalize(trimmed)
            : throw new DomainException($"{field} is not a valid phone number.", PartnerErrors.InvalidPhone);
    }

    protected static string Required(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new DomainException($"{field} is required.", PartnerErrors.Required);
        }

        return Optional(value, maxLength, field)!;
    }

    protected static string? Optional(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length > maxLength
            ? throw new DomainException($"{field} must be {maxLength} characters or fewer.", PartnerErrors.TooLong)
            : trimmed;
    }
}
