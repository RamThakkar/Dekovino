namespace Dekovino.Access.Domain;

/// <summary>Error codes of the Access module (returned as <c>errorCode</c>).</summary>
public static class AccessErrors
{
    public const string Required = "access.required_field";
    public const string UserNotFound = "access.user_not_found";
    public const string UserStillActive = "access.user_still_active";
    public const string UnknownRole = "access.unknown_role";
    public const string UnknownModule = "access.unknown_module";
    public const string UnknownWorkArea = "access.unknown_work_area";
    public const string UnknownDashboard = "access.unknown_dashboard";
    public const string ReferenceNotFound = "access.reference_not_found";
    public const string ReferenceTaken = "access.reference_taken";
    public const string EmailTaken = "access.email_taken";
    public const string NotADesigner = "access.not_a_designer";
    public const string NotAClientUser = "access.not_a_client_user";
    public const string GrantNotFound = "access.dashboard_grant_not_found";
    public const string GrantExists = "access.dashboard_grant_exists";
    public const string SignInLockedOut = "auth.locked_out";
    public const string ResetLinkInvalid = "auth.reset_link_invalid";
    public const string ValidTillInPast = "access.valid_till_in_past";
}
