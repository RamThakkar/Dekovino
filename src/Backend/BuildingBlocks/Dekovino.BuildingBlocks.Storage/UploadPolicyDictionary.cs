using Dekovino.BuildingBlocks.Abstractions.Storage;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Storage;

/// <summary>All upload policies by purpose (case-insensitive), bound from <c>Storage:UploadPolicies</c>.</summary>
public sealed class UploadPolicyDictionary : Dictionary<string, UploadPolicyOptions>
{
    public UploadPolicyDictionary()
        : base(StringComparer.OrdinalIgnoreCase)
    {
    }
}

/// <summary>
/// Fails startup on a policy that could never work or would be unsafe: bad
/// purpose or folder name, no size limit, or a file type without a signature check.
/// </summary>
public sealed partial class UploadPolicyValidator : IValidateOptions<UploadPolicyDictionary>
{
    /// <summary>S3 accepts a single PUT up to 5 GB.</summary>
    public const long MaxSinglePutBytes = 5L * 1024 * 1024 * 1024;

    public ValidateOptionsResult Validate(string? name, UploadPolicyDictionary options)
    {
        ArgumentNullException.ThrowIfNull(options);

        var failures = new List<string>();
        foreach (var (purpose, policy) in options)
        {
            var at = $"{UploadPolicyOptions.SectionName}:{purpose}";
            if (!Slug().IsMatch(purpose))
            {
                failures.Add($"{at}: the purpose must be lower-case letters, digits and dashes.");
            }

            if (!Slug().IsMatch(policy.Folder))
            {
                failures.Add($"{at}:Folder must be lower-case letters, digits and dashes.");
            }

            if (policy.MaxBytes is <= 0 or > MaxSinglePutBytes)
            {
                failures.Add($"{at}:MaxBytes must be between 1 and {MaxSinglePutBytes}.");
            }

            if (policy.AllowedContentTypes.Length == 0)
            {
                failures.Add($"{at}:AllowedContentTypes must list at least one type.");
            }

            failures.AddRange(policy.AllowedContentTypes
                .Where(type => !FileSignatures.IsSupported(type))
                .Select(type => $"{at}: '{type}' has no file signature check; add one to FileSignatures first."));
        }

        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }

    [System.Text.RegularExpressions.GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial System.Text.RegularExpressions.Regex Slug();
}
