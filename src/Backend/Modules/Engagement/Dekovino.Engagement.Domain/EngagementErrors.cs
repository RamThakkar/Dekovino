using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain;

/// <summary>Error codes of the Engagement module (returned as <c>errorCode</c>).</summary>
public static class EngagementErrors
{
    public const string RequiredField = "engagement.required_field";
    public const string TooLong = "engagement.field_too_long";
    public const string InvalidTransition = "engagement.invalid_status_change";
    public const string DesignNotFound = "engagement.design_request_not_found";
    public const string EnquiryNotFound = "engagement.enquiry_not_found";
    public const string DesignerNotFound = "engagement.designer_not_found";
    public const string ClientNotFound = "engagement.client_not_found";
    public const string ProductNotOfClient = "engagement.product_not_of_client";
    public const string ProfileIncomplete = "engagement.profile_incomplete";
    public const string PackageRequired = "engagement.package_required";
    public const string ResultRequired = "engagement.design_result_required";
    public const string NoDesigner = "engagement.no_designer_assigned";
    public const string InvalidScene = "engagement.invalid_room_scene";
    public const string PhotoRequired = "engagement.room_photo_required";
    public const string SceneNotFound = "engagement.scene_not_found";
    public const string SceneEmpty = "engagement.scene_without_hotspots";

    internal static string Required(string? value, int maxLength, string field) =>
        Optional(value, maxLength, field) ?? throw new DomainException($"{field} is required.", RequiredField);

    internal static string? Optional(string? value, int maxLength, string field)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength
            ? trimmed
            : throw new DomainException($"{field} must be {maxLength} characters or fewer.", TooLong);
    }
}
