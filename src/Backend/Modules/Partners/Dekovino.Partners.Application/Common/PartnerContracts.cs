namespace Dekovino.Partners.Application.Common;

/// <summary>"Renew activation": the new last day of access (today or later).</summary>
public sealed record RenewAccessRequest(DateOnly AccessValidTill);

/// <summary>An administrator sets the partner's sign-in password.</summary>
public sealed record SetPasswordRequest(string Password);

/// <summary>Result of a bulk import (all rows or none are created).</summary>
public sealed record ImportResult(int Created, IReadOnlyList<string> Codes);
