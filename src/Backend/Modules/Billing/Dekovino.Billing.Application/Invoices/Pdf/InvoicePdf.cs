using System.Globalization;

namespace Dekovino.Billing.Application.Invoices.Pdf;

/// <summary>Everything printed on a tax invoice.</summary>
internal sealed record InvoiceSheet(
    string Number,
    DateOnly Date,
    bool Business,
    string SellerName,
    string? SellerTradeName,
    string SellerAddress,
    string SellerGstin,
    string SellerState,
    string? SellerContact,
    string BuyerName,
    string? BuyerCompany,
    string? BuyerGstin,
    string? BuyerAddress,
    string? BuyerContact,
    string PlaceOfSupply,
    string Reference,
    string PaymentCode,
    string? PaymentMethod,
    string Description,
    string HsnSac,
    decimal Quantity,
    string Unit,
    decimal TaxRatePercent,
    decimal Discount,
    decimal TaxableValue,
    decimal Cgst,
    decimal Sgst,
    decimal Igst,
    decimal Total,
    bool InterState,
    string Currency,
    IReadOnlyList<string> Notes);

/// <summary>Lays out a tax invoice on one A4 page (a second page only if the notes run long).</summary>
internal static class InvoicePdf
{
    private const float Left = 40;
    private const float Right = PdfPage.Width - 40;
    private const float Middle = 330;

    public static byte[] Render(InvoiceSheet sheet)
    {
        ArgumentNullException.ThrowIfNull(sheet);
        var pages = new List<PdfPage>();
        var page = new PdfPage();
        pages.Add(page);

        // Heading
        page.Fill(0, 0, PdfPage.Width, 6, 0.25f);
        page.Logo(Left, 14, 22);
        page.Text(Left, 62, "TAX INVOICE", 20, bold: true);
        page.Text(Right, 40, "Original for recipient", 8, align: TextAlign.Right, gray: 0.4f);
        page.Text(Right, 54, sheet.Business ? "B2B - GST invoice" : "B2C", 8, align: TextAlign.Right, gray: 0.4f);

        // Seller (left) and invoice details (right)
        var y = 92f;
        page.Text(Left, y, sheet.SellerName, 12, bold: true);
        y += 14;
        if (!string.IsNullOrWhiteSpace(sheet.SellerTradeName))
        {
            page.Text(Left, y, $"Trading as {sheet.SellerTradeName}", 9, gray: 0.3f);
            y += 12;
        }

        y = Lines(page, Left, y, sheet.SellerAddress, Middle - Left - 20, 9);
        page.Text(Left, y, $"GSTIN: {sheet.SellerGstin}", 9, bold: true);
        y += 12;
        page.Text(Left, y, $"State: {sheet.SellerState}", 9);
        y += 12;
        if (!string.IsNullOrWhiteSpace(sheet.SellerContact))
        {
            page.Text(Left, y, sheet.SellerContact, 9, gray: 0.3f);
            y += 12;
        }

        var details = new List<(string Label, string Value)>
        {
            ("Invoice no.", sheet.Number),
            ("Invoice date", sheet.Date.ToString("dd MMM yyyy", CultureInfo.InvariantCulture)),
            ("Place of supply", sheet.PlaceOfSupply),
            ("Reference", sheet.Reference),
            ("Payment", string.IsNullOrWhiteSpace(sheet.PaymentMethod) ? $"{sheet.PaymentCode} (online)" : $"{sheet.PaymentCode} ({sheet.PaymentMethod})"),
            ("Reverse charge", "No"),
        };
        var dy = 92f;
        foreach (var (label, value) in details)
        {
            page.Text(Middle, dy, label, 9, gray: 0.4f);
            foreach (var line in PdfPage.Wrap(value, Right - Middle - 90, 9, bold: true))
            {
                page.Text(Middle + 90, dy, line, 9, bold: true);
                dy += 12;
            }
        }

        y = Math.Max(y, dy) + 10;
        page.Line(Left, y, Right, y);
        y += 20;

        // Bill to
        page.Text(Left, y, "Bill to", 9, gray: 0.4f);
        y += 14;
        page.Text(Left, y, sheet.BuyerCompany ?? sheet.BuyerName, 11, bold: true);
        y += 13;
        if (sheet.BuyerCompany is not null && !string.Equals(sheet.BuyerCompany, sheet.BuyerName, StringComparison.OrdinalIgnoreCase))
        {
            page.Text(Left, y, $"Attn: {sheet.BuyerName}", 9);
            y += 12;
        }

        if (!string.IsNullOrWhiteSpace(sheet.BuyerGstin))
        {
            page.Text(Left, y, $"GSTIN: {sheet.BuyerGstin}", 9, bold: true);
            y += 12;
        }

        y = Lines(page, Left, y, sheet.BuyerAddress, Right - Left, 9);
        if (!string.IsNullOrWhiteSpace(sheet.BuyerContact))
        {
            page.Text(Left, y, sheet.BuyerContact, 9, gray: 0.3f);
            y += 12;
        }

        y += 12;

        // The line
        float[] columns = [Left, Left + 24, 330, 385, 430, 470, Right];
        page.Fill(Left, y, Right - Left, 20, 0.93f);
        y += 14;
        page.Text(columns[0] + 6, y, "#", 8, bold: true);
        page.Text(columns[1] + 4, y, "Description", 8, bold: true);
        page.Text(columns[2] + 4, y, "HSN/SAC", 8, bold: true);
        page.Text(columns[4] - 4, y, "Qty", 8, bold: true, align: TextAlign.Right);
        page.Text(columns[4] + 4, y, "Unit", 8, bold: true);
        page.Text(columns[6] - 6, y, "Taxable value", 8, bold: true, align: TextAlign.Right);
        y += 18;
        var rowTop = y;
        page.Text(columns[0] + 6, y, "1", 9);
        var descriptionLines = PdfPage.Wrap(sheet.Description, columns[2] - columns[1] - 10, 9);
        var unitRate = sheet.Quantity > 0 ? sheet.TaxableValue / sheet.Quantity : sheet.TaxableValue;
        page.Text(columns[2] + 4, y, sheet.HsnSac, 9);
        page.Text(columns[4] - 4, y, Quantity(sheet.Quantity), 9, align: TextAlign.Right);
        page.Text(columns[4] + 4, y, sheet.Unit, 9);
        page.Text(columns[6] - 6, y, IndianAmounts.Format(sheet.TaxableValue), 9, align: TextAlign.Right);
        foreach (var line in descriptionLines)
        {
            page.Text(columns[1] + 4, y, line, 9);
            y += 12;
        }

        page.Text(columns[1] + 4, y, $"Rate {IndianAmounts.Format(unitRate)} per {sheet.Unit.ToLowerInvariant()} before GST", 8, gray: 0.4f);
        y = Math.Max(y + 12, rowTop + 24);
        page.Line(Left, y, Right, y);
        y += 20;

        // Totals
        var labelX = 360f;
        var rate = sheet.TaxRatePercent;
        var half = rate / 2;
        void Total(string label, decimal amount, bool strong = false)
        {
            page.Text(labelX, y, label, strong ? 11 : 9, bold: strong);
            page.Text(Right - 6, y, $"{(strong ? sheet.Currency + " " : string.Empty)}{IndianAmounts.Format(amount)}", strong ? 11 : 9, bold: strong,
                align: TextAlign.Right);
            y += strong ? 18 : 14;
        }

        Total("Taxable value", sheet.TaxableValue);
        if (sheet.InterState)
        {
            Total($"IGST @ {Percent(rate)}%", sheet.Igst);
        }
        else
        {
            Total($"CGST @ {Percent(half)}%", sheet.Cgst);
            Total($"SGST @ {Percent(half)}%", sheet.Sgst);
        }

        page.Line(labelX, y - 6, Right, y - 6);
        y += 6;
        Total("Total (GST included)", sheet.Total, strong: true);
        if (sheet.Discount > 0)
        {
            page.Text(labelX, y, $"Includes a discount of {sheet.Currency} {IndianAmounts.Format(sheet.Discount)}", 8, gray: 0.4f);
            y += 12;
        }

        y += 6;
        page.Text(Left, y, "Amount in words", 9, gray: 0.4f);
        y += 12;
        y = Lines(page, Left, y, IndianAmounts.InWords(sheet.Total), Right - Left, 9, bold: true) + 16;

        // Notes and signature
        var notes = sheet.Notes.Append("This is a computer-generated invoice and needs no signature.").ToList();
        page.Text(Left, y, "Notes", 9, gray: 0.4f);
        y += 12;
        foreach (var note in notes)
        {
            foreach (var line in PdfPage.Wrap(note, Right - Left - 150, 8))
            {
                if (y > PdfPage.Height - 60)
                {
                    page = new PdfPage();
                    pages.Add(page);
                    y = 60;
                }

                page.Text(Left, y, line, 8, gray: 0.25f);
                y += 11;
            }
        }

        page.Text(Right, Math.Max(y, PdfPage.Height - 90) - 20, $"For {sheet.SellerName}", 9, bold: true, align: TextAlign.Right);
        page.Line(Left, PdfPage.Height - 40, Right, PdfPage.Height - 40);
        page.Text(Left, PdfPage.Height - 28, $"{sheet.Number}  -  {sheet.SellerName}  -  GSTIN {sheet.SellerGstin}", 7, gray: 0.5f);
        return PdfFile.Write(pages, $"Tax invoice {sheet.Number}");
    }

    private static float Lines(PdfPage page, float x, float y, string? text, float width, float size, bool bold = false)
    {
        foreach (var line in PdfPage.Wrap(text, width, size, bold))
        {
            page.Text(x, y, line, size, bold);
            y += size + 3;
        }

        return y;
    }

    private static string Quantity(decimal value) =>
        value == decimal.Truncate(value) ? value.ToString("0", CultureInfo.InvariantCulture) : value.ToString("0.###", CultureInfo.InvariantCulture);

    private static string Percent(decimal value) => value.ToString("0.##", CultureInfo.InvariantCulture);
}
