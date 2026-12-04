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
}
