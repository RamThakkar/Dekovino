namespace Dekovino.BuildingBlocks.Abstractions.Time;

/// <summary>
/// Abstraction over "now" so time-dependent logic is testable and always UTC.
/// Never use DateTime.UtcNow directly in domain/application/infrastructure code.
/// </summary>
public interface IClock
{
    DateTimeOffset UtcNow { get; }
}

/// <summary>Default implementation backed by the system clock.</summary>
public sealed class SystemClock : IClock
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
}
