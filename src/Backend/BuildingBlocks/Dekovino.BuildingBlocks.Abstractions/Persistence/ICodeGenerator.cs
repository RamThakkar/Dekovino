namespace Dekovino.BuildingBlocks.Abstractions.Persistence;

/// <summary>
/// Issues the human-readable codes shown next to records (<c>CLI-0001</c>,
/// <c>DLR-0042</c>). Codes come from a database sequence per kind, so they are
/// unique even with several API tasks; prefix and width are configuration.
/// The primary key stays a GUID.
/// </summary>
public interface ICodeGenerator
{
    /// <param name="kind">Code kind, e.g. <c>client</c>; needs <c>Codes:&lt;kind&gt;</c> and a sequence in a module model.</param>
    /// <param name="cancellationToken">Cancellation.</param>
    Task<string> NextAsync(string kind, CancellationToken cancellationToken = default);
}
