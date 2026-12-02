using System.ComponentModel.DataAnnotations;

namespace Dekovino.BuildingBlocks.Security.Authentication;

/// <summary>
/// Strongly-typed, validated JWT bearer configuration. Bound from the "Jwt"
/// configuration section. The signing key MUST come from a secret store
/// (AWS Secrets Manager / env var), never from a committed appsettings file.
/// </summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    [Required]
    public string Issuer { get; set; } = string.Empty;

    [Required]
    public string Audience { get; set; } = string.Empty;

    /// <summary>Symmetric signing key (HS256). Minimum 32 bytes for HS256.</summary>
    [Required]
    [MinLength(32)]
    public string SigningKey { get; set; } = string.Empty;

    /// <summary>Clock skew allowance in seconds (default 30).</summary>
    [Range(0, 300)]
    public int ClockSkewSeconds { get; set; } = 30;
}
