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
}

/// <summary>Commits changes to the Engagement module's data.</summary>
public interface IEngagementUnitOfWork : IUnitOfWork;

public static class EngagementCodeKinds
{
    public const string DesignRequest = "design-request";
    public const string Enquiry = "enquiry";
}
