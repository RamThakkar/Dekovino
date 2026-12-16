using Dekovino.Billing.Application.Invoices;
using Dekovino.Billing.Domain.Invoices;
using Dekovino.BuildingBlocks.Abstractions.Security;
using Dekovino.BuildingBlocks.Api.Paging;
using Dekovino.BuildingBlocks.Api.Routing;
using Dekovino.BuildingBlocks.Contracts.Paging;
using Dekovino.BuildingBlocks.Security.Permissions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Dekovino.Billing.Api.Endpoints;

/// <summary>Tax invoices: the customer's own (list, PDF, last choices) and every invoice for Super Admin (list, PDF, monthly CSV).</summary>
public static class InvoiceEndpoints
{
    public static IEndpointRouteBuilder MapInvoiceEndpoints(this IEndpointRouteBuilder app)
    {
        var mine = app.MapApiGroup("customer/invoices", "Customer app").RequireAuthorization(Permissions.EndUser.OrdersRead);
        mine.MapGet("/", async Task<Ok<PagedResponse<InvoiceDto>>> (
                InvoiceService service, ICurrentUser user, [AsParameters] PageRequest page, Guid? relatedId, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.MineAsync(user.RequireUserId(), relatedId, page.PageNumber, page.PageSize, cancellationToken)).ToResponse()))
            .WithName("GetCustomerInvoices")
            .WithSummary("My tax invoices, newest first; relatedId: the invoice of one order or package purchase.");
        mine.MapGet("/preferences", async Task<Ok<InvoicePreferencesDto>> (InvoiceService service, ICurrentUser user, CancellationToken cancellationToken) =>
                TypedResults.Ok(await service.PreferencesAsync(user.RequireUserId(), cancellationToken)))
            .WithName("GetCustomerInvoicePreferences")
            .WithSummary("The state and business (GSTIN) of my last invoices, to fill in the next one.");
        mine.MapGet("/{id:guid}/pdf", async Task<FileContentHttpResult> (
                InvoiceService service, ICurrentUser user, Guid id, CancellationToken cancellationToken) =>
                Download(await service.PdfAsync(id, user.RequireUserId(), cancellationToken)))
            .Produces(StatusCodes.Status200OK, contentType: "application/pdf").ProducesProblem(StatusCodes.Status404NotFound)
            .WithName("GetCustomerInvoicePdf").WithSummary("One of my tax invoices as a PDF.");

        var all = app.MapApiGroup("billing/invoices", "Payments").RequireAuthorization(Permissions.SuperAdmin.PaymentsView);
        all.MapGet("/", async Task<Ok<PagedResponse<InvoiceDto>>> (
                InvoiceService service, [AsParameters] PageRequest page, string? search, InvoiceKind? kind, string? month, string? relatedIds, CancellationToken cancellationToken) =>
                TypedResults.Ok((await service.SearchAsync(new SearchInvoicesQuery(search, kind, month, page.PageNumber, page.PageSize, ParseIds(relatedIds)), cancellationToken))
                    .ToResponse()))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .WithName("SearchInvoices")
            .WithSummary("Tax invoices, newest first: search (number, buyer, GSTIN, order), kind (Consumer, Business), month (yyyy-MM), relatedIds (comma-separated ids: the invoices of those orders or purchases).");
        all.MapGet("/export", async Task<FileContentHttpResult> (InvoiceService service, string? month, CancellationToken cancellationToken) =>
                Download(await service.ExportAsync(month, cancellationToken)))
            .Produces(StatusCodes.Status200OK, contentType: "text/csv").ProducesProblem(StatusCodes.Status400BadRequest)
            .WithName("ExportInvoices").WithSummary("One month's invoices (month = yyyy-MM, default this month) as CSV, with the tax split.");
        all.MapGet("/{id:guid}/pdf", async Task<FileContentHttpResult> (InvoiceService service, Guid id, CancellationToken cancellationToken) =>
                Download(await service.PdfAsync(id, null, cancellationToken)))
            .Produces(StatusCodes.Status200OK, contentType: "application/pdf").ProducesProblem(StatusCodes.Status404NotFound)
            .WithName("GetInvoicePdf").WithSummary("A tax invoice as a PDF.");
        return app;
    }

    /// <summary>"id,id,…" → the valid ids (anything else is ignored); null when none were given.</summary>
    private static IReadOnlyCollection<Guid>? ParseIds(string? ids) =>
        string.IsNullOrWhiteSpace(ids) ? null : ids.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(id => Guid.TryParse(id, out var value) ? value : Guid.Empty).Where(id => id != Guid.Empty).Take(200).ToList();

    private static FileContentHttpResult Download(InvoiceFile file) => TypedResults.File(file.Content, file.ContentType, file.FileName);
}
