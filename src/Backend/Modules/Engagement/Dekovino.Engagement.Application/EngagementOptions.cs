using System.ComponentModel.DataAnnotations;
using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Engagement.Application;

/// <summary>Engagement settings, bound from <c>Engagement</c>.</summary>
public sealed class EngagementOptions
{
    public const string SectionName = "Engagement";

    /// <summary>Upload purpose (Storage:UploadPolicies) for a design request's reference image.</summary>
    [Required]
    public string DesignReferencePurpose { get; set; } = "design-reference";

    /// <summary>Upload purpose (Storage:UploadPolicies) for the designer's final image.</summary>
    [Required]
    public string DesignResultPurpose { get; set; } = "design-result";

    /// <summary>Upload purpose for a scene library photo (public: the storefront shows it).</summary>
    [Required]
    public string SceneImagePurpose { get; set; } = "scene-image";

    /// <summary>Notice kind sent to the admin when a customer raises a custom design request.</summary>
    [Required]
    public string DesignRequestedKind { get; set; } = "design-requested";

    /// <summary>Notice kind sent to the customer when the client answers their enquiry.</summary>
    [Required]
    public string EnquiryAnsweredKind { get; set; } = "enquiry-answered";

    /// <summary>Notice kind (Notifications:RequestKinds) sent to a designer when a request is assigned.</summary>
    [Required]
    public string DesignAssignedKind { get; set; } = "design-request-assigned";

    /// <summary>Notice kind for Admin's "Log designer reminder".</summary>
    [Required]
    public string DesignerReminderKind { get; set; } = "designer-reminder";

    /// <summary>Notice kind sent to the customer when the design is returned.</summary>
    [Required]
    public string DesignReadyKind { get; set; } = "design-ready";

    /// <summary>Notice kind for the designer's "Nudge end user".</summary>
    [Required]
    public string CustomerFollowUpKind { get; set; } = "customer-follow-up";

    /// <summary>Notice kind sent to the client when a customer raises an enquiry.</summary>
    [Required]
    public string EnquiryRaisedKind { get; set; } = "enquiry-raised";

    /// <summary>What a used package is recorded as being used for (Billing).</summary>
    [Required]
    public string PackageUsedFor { get; set; } = "design-request";

    /// <summary>Shortest accepted answer to an enquiry, so the customer gets a useful reply.</summary>
    [Range(1, 1000)]
    public int MinAnswerLength { get; set; } = 20;
}

/// <summary>Commits changes to the Engagement module's data.</summary>
public interface IEngagementUnitOfWork : IUnitOfWork;

public static class EngagementCodeKinds
{
    public const string DesignRequest = "design-request";
    public const string Enquiry = "enquiry";
    public const string RoomScene = "room-scene";
}
