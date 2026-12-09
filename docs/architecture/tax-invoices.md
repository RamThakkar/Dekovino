# Tax invoices

Every paid online payment (a laminate order or a design package) gets one GST tax invoice
from **IONS Technograph LLP** (GSTIN `24AAMFI3667H1Z5`, Gujarat). The code is in the Billing
module: `Dekovino.Billing.Domain/Invoices/Invoice.cs` and
`Dekovino.Billing.Application/Invoices/`.

## How it works

1. **At payment.** The customer picks their state (the place of supply). They can also tick
   "I need a GST invoice for my business" and enter the business name, GSTIN and billing
   address. Orders send this with `POST /api/customer/orders/{id}/payment` (`invoice`).
   Packages send it with `POST /api/customer/packages/{id}/purchase`. The choices are
   kept on the payment (`Payments.Invoice`).
2. **When it's paid.** The invoice is issued as soon as the payment is verified (checkout
   or webhook), right after the order or package is recorded. If issuing fails, the
   money stays captured and the error is logged. It is tried again on the next
   verification or webhook, or when the customer opens the order.
3. **Afterwards.** The invoice is stored as issued: seller, buyer, line and tax. Later
   changes elsewhere don't alter it. The PDF is drawn from that record on every download,
   so it never differs from what was issued. The customer gets an `invoice-issued` email
   (and an in-app notice).

## Numbers

`DKV/26-27/000001`: the prefix (`Billing:Invoices:NumberPrefix`, at most 3 characters),
the financial year (April to March) and a 6-digit sequence. That is 16 characters, the
GST maximum. The sequence is **gapless**:

- It is a counter row per financial year (`billing.InvoiceCounters`).
- The counter moves with an upsert inside the same transaction that saves the invoice.
- Concurrent invoices wait for each other, and a rolled-back invoice gives its number back.
- Unique indexes on the number, the payment and (year, sequence) make duplicates impossible.

## Tax

- **GST is included.** Prices include GST, so taxable value = total ÷ (1 + rate), rounded to
  the paisa. The tax is the rest.
- **Same state or not.** If the place of supply is Gujarat (the seller's state), the tax is
  split into CGST and SGST (half each). Otherwise it is all IGST.
- **Place of supply, in order of preference:**
  1. the state the customer chose;
  2. the state of the business's GSTIN;
  3. a guess from the delivery pincode;
  4. the seller's state, the GST rule when the buyer's address isn't known.
- **Discounts.** A promo discount is already off the amount paid. The invoice shows it
  for information.

## Settings (`Billing:Invoices` in `appsettings.json`)

| Key | Now | Meaning |
|---|---|---|
| `Seller` | IONS Technograph LLP, Prahladnagar address, `24AAMFI3667H1Z5`, trade name Dekovino | Printed on every invoice. The legal name, address and GSTIN are copied into each one. |
| `Items:order` | HSN `4823`, 18%, unit Sheet | Laminate orders |
| `Items:package` | SAC `998391`, 18%, unit Nos | Design packages |
| `Notes` | "Prices include GST." … | Printed under the totals |
| `NumberPrefix` | `DKV` | Start of the number |

The API refuses to start if the GSTIN is invalid, the prefix is too long, or an item has a
bad code or rate.

## Screens and endpoints

| Who | Where | API |
|---|---|---|
| Customer | Order page and My designs: "Tax invoice DKV/…" opens the PDF in the app's viewer | `GET /api/customer/invoices?relatedId=`, `GET /api/customer/invoices/{id}/pdf`, `GET /api/customer/invoices/preferences` |
| Super Admin | Payments & subscriptions → **Tax invoices**: search (number, buyer, GSTIN, order), B2C/B2B, month; open the PDF; **Export CSV** for a month | `GET /api/billing/invoices`, `GET /api/billing/invoices/{id}/pdf`, `GET /api/billing/invoices/export?month=yyyy-MM` |

The CSV has one row per invoice with the columns GSTR-1 needs: number, date, B2C/B2B, buyer,
GSTIN, place of supply, HSN/SAC, quantity, taxable value, rate, CGST, SGST, IGST and total.
It has a byte order mark so Excel reads it as UTF-8.

## The PDF

`Invoices/Pdf/SimplePdf.cs` writes the PDF directly, with no library:

- **Fonts.** It uses the standard Helvetica fonts that every PDF reader has. The API container
  has no fonts or native libraries, and the usual PDF libraries need them.
- **Size.** An invoice is about 5 KB.
- **Characters.** Text is limited to plain Latin characters. Accents are dropped (é → e),
  ₹ becomes "Rs.", and other scripts (e.g. Devanagari names) show as "?".

## To confirm with the CA before go-live

- **Who sells.** IONS invoices the full amount, laminate included. If the dealer or the brand
  is the seller of the goods, IONS should invoice only its own fee.
- **Codes and rates.** Laminates: HSN 4823 at 18%. Design packages: SAC 998391 at 18%.
- **Prices.** Prices include GST.
- **E-invoicing.** It isn't done. If IONS's turnover is over ₹5 crore, B2B invoices also need
  an IRN and QR code from the GST portal.
- **Credit notes.** There are none yet, so a refund or a cancelled invoice is handled outside
  the app for now.
- **Retention.** Invoices are never deleted by the app. GST law asks for about 8 years.
