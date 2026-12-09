using System.Globalization;
using Dekovino.Billing.Application.Invoices;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Dekovino.Billing.Infrastructure.Persistence;

/// <summary>
/// Next number of a financial year's invoice series: one upsert that locks the year's row
/// until the issuing transaction ends, so concurrent invoices queue up and a rolled-back
/// invoice gives its number back (no gaps, no duplicates).
/// </summary>
internal sealed class InvoiceNumbers(BillingDbContext context) : IInvoiceNumbers
{
    private const string Sql =
        "INSERT INTO \"" + BillingDbContext.Schema + "\".\"InvoiceCounters\" (\"FinancialYear\", \"LastNumber\") VALUES (@year, 1) "
        + "ON CONFLICT (\"FinancialYear\") DO UPDATE SET \"LastNumber\" = \"InvoiceCounters\".\"LastNumber\" + 1 RETURNING \"LastNumber\"";

    public async Task<int> NextAsync(string financialYear, CancellationToken cancellationToken = default)
    {
        var transaction = context.Database.CurrentTransaction
            ?? throw new InvalidOperationException("Invoice numbers are taken inside the transaction that saves the invoice.");
        await using var command = context.Database.GetDbConnection().CreateCommand();
        command.CommandText = Sql;
        command.Transaction = transaction.GetDbTransaction();
        var year = command.CreateParameter();
        year.ParameterName = "year";
        year.Value = financialYear;
        command.Parameters.Add(year);
        return Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false), CultureInfo.InvariantCulture);
    }
}
