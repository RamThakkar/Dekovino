using Dekovino.Notifications.Contracts;
using Microsoft.Extensions.Options;

namespace Dekovino.Notifications.Application;

/// <summary>Fails startup when a kind another module logs (<see cref="RequiredNoticeKinds"/>) is not configured.</summary>
internal sealed class RequiredNoticeKindsValidator(IOptions<RequiredNoticeKinds> required) : IValidateOptions<NotificationsOptions>
{
    public ValidateOptionsResult Validate(string? name, NotificationsOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var failures = required.Value.Kinds
            .Where(k => !options.RequestKinds.Exists(o => string.Equals(o.Key, k.Key, StringComparison.OrdinalIgnoreCase)))
            .Select(k => $"Notifications:RequestKinds has no kind '{k.Key}' (used by {k.Value}).")
            .ToList();
        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }
}
