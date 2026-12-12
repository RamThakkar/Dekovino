namespace Dekovino.BuildingBlocks.Abstractions.Privacy;

/// <summary>
/// One part of the system that holds personal data about a customer (profile, orders, enquiries, payments, …).
/// Each module registers its own source; "Download my data" asks every source and joins the answers (DPDP).
/// </summary>
public interface IPersonalDataSource
{
    /// <summary>The heading in the downloaded file, e.g. "orders".</summary>
    string Section { get; }

    /// <summary>Everything this part holds about the customer whose sign-in account is <paramref name="userId"/>.</summary>
    Task<object> ExportAsync(Guid userId, CancellationToken cancellationToken = default);
}
