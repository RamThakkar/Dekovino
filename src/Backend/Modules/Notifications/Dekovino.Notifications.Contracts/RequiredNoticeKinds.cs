namespace Dekovino.Notifications.Contracts;

/// <summary>
/// Notice kinds other modules log through <see cref="INotificationLog"/>. Modules add
/// theirs as options (<c>services.AddOptions&lt;RequiredNoticeKinds&gt;().Configure(...)</c>);
/// the Notifications module fails startup when one is missing from
/// <c>Notifications:RequestKinds</c>, instead of failing the first request that logs it.
/// </summary>
public sealed class RequiredNoticeKinds
{
    /// <summary>Kind key → who requires it (for the startup error).</summary>
    public Dictionary<string, string> Kinds { get; } = new(StringComparer.OrdinalIgnoreCase);

    public void Add(string? kind, string requiredBy)
    {
        if (!string.IsNullOrWhiteSpace(kind))
        {
            Kinds[kind.Trim()] = requiredBy;
        }
    }
}
