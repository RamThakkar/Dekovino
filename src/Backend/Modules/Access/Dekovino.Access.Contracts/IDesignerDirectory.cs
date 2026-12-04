namespace Dekovino.Access.Contracts;

/// <summary>A designer as other modules see it.</summary>
public sealed record DesignerRef(Guid Id, string Name, string? EmployeeId, string? Email = null, string? WhatsApp = null);

/// <summary>Read access to designers (users with the designer role) for other modules.</summary>
public interface IDesignerDirectory
{
    /// <summary>The active designer, or null when the user isn't one or is revoked.</summary>
    Task<DesignerRef?> FindActiveAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<DesignerRef>> FindManyAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken = default);
}
