using System.ComponentModel.DataAnnotations;
using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Billing.Application;

/// <summary>Billing settings, bound from <c>Billing</c>.</summary>
public sealed class BillingOptions
{
    public const string SectionName = "Billing";

    /// <summary>ISO 4217 currency of every price; set from <c>Platform:Currency</c>.</summary>
    [Required]
    [RegularExpression("^[A-Z]{3}$")]
    public string Currency { get; set; } = "INR";

    /// <summary>Longest package validity accepted.</summary>
    [Range(1, 3650)]
    public int MaxPackageValidityDays { get; set; } = 365;

    /// <summary>Payment purpose of package purchases.</summary>
    [Required]
    public string PackagePaymentPurpose { get; set; } = "package";
}

/// <summary>Commits changes to the Billing module's data.</summary>
public interface IBillingUnitOfWork : IUnitOfWork;

/// <summary>Code kinds (configured under <c>Codes</c>) issued by this module.</summary>
public static class BillingCodeKinds
{
    public const string Package = "package";
    public const string Payment = "payment";
}
