namespace Dekovino.BuildingBlocks.Abstractions.Time;

/// <summary>
/// "Today" in the business's local time. Access validity dates (client, dealer,
/// brand) are calendar dates, so "valid until 12 Oct" must end at midnight local
/// time, not UTC. The offset is configuration (<c>Platform:UtcOffsetMinutes</c>).
/// </summary>
public interface IBusinessCalendar
{
    DateOnly Today { get; }
}

/// <summary>
/// Fixed-offset calendar. A fixed offset (not a time-zone id) is used because the
/// runtime image has no time-zone database, and India observes no daylight saving.
/// </summary>
public sealed class FixedOffsetBusinessCalendar : IBusinessCalendar
{
    private readonly IClock _clock;
    private readonly TimeSpan _offset;

    public FixedOffsetBusinessCalendar(IClock clock, TimeSpan utcOffset)
    {
        ArgumentNullException.ThrowIfNull(clock);
        if (utcOffset < TimeSpan.FromHours(-14) || utcOffset > TimeSpan.FromHours(14))
        {
            throw new ArgumentOutOfRangeException(nameof(utcOffset), "UTC offset must be between -14 and +14 hours.");
        }

        _clock = clock;
        _offset = utcOffset;
    }

    public DateOnly Today => DateOnly.FromDateTime(_clock.UtcNow.ToOffset(_offset).DateTime);
}
