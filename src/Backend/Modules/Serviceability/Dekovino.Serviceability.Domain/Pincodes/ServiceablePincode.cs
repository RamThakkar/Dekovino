using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Serviceability.Domain.Pincodes;

/// <summary>
/// Master record declaring whether a pincode is serviceable, maintained by Super
/// Admin. Globally scoped (NOT tenant-owned) because it is a platform master that
/// dealers and clients read. Soft-deletable and auditable.
/// <para>
/// All mutation goes through methods that protect invariants; EF Core sets the
/// state via the private constructor + property setters configured in the mapping.
/// </para>
/// </summary>
public sealed class ServiceablePincode
    : Entity, IAggregateRoot, IAuditableEntity, ISoftDeletable
{
    // EF Core materialization constructor.
    private ServiceablePincode()
    {
        _code = string.Empty;
        Region = string.Empty;
    }

    private ServiceablePincode(Guid id, Pincode code, string region, bool isServiceable)
    {
        Id = id;
        _code = code.Value;
        Region = region;
        IsServiceable = isServiceable;
    }

    private string _code;

    /// <summary>The 6-digit pincode, stored as a string; exposed as a value object.</summary>
    public string Code => _code;

    public Pincode PincodeValue => Pincode.Create(_code);

    /// <summary>Logistics region / zone this pincode belongs to.</summary>
    public string Region { get; private set; }

    /// <summary>Whether the platform currently services this pincode.</summary>
    public bool IsServiceable { get; private set; }

    // IAuditableEntity (populated by AuditableDbContext).
    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

    // ISoftDeletable (populated by AuditableDbContext).
    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAtUtc { get; set; }

    public string? DeletedBy { get; set; }

    public static ServiceablePincode Register(Pincode code, string region, bool isServiceable)
    {
        ArgumentNullException.ThrowIfNull(code);
        ValidateRegion(region);

        return new ServiceablePincode(Guid.CreateVersion7(), code, region.Trim(), isServiceable);
    }

    public void ChangeRegion(string region)
    {
        ValidateRegion(region);
        Region = region.Trim();
    }

    public void MarkServiceable()
    {
        if (IsServiceable)
        {
            throw new DomainException($"Pincode {_code} is already serviceable.");
        }

        IsServiceable = true;
    }

    public void MarkUnserviceable()
    {
        if (!IsServiceable)
        {
            throw new DomainException($"Pincode {_code} is already unserviceable.");
        }

        IsServiceable = false;
    }

    private static void ValidateRegion(string region)
    {
        if (string.IsNullOrWhiteSpace(region))
        {
            throw new DomainException("Region is required.");
        }

        if (region.Trim().Length > 100)
        {
            throw new DomainException("Region must be 100 characters or fewer.");
        }
    }
}
