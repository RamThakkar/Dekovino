using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Billing.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddInvoices : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Invoice",
                schema: "billing",
                table: "Payments",
                type: "character varying(4000)",
                maxLength: 4000,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "InvoiceCounters",
                schema: "billing",
                columns: table => new
                {
                    FinancialYear = table.Column<string>(type: "citext", unicode: false, maxLength: 8, nullable: false),
                    LastNumber = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InvoiceCounters", x => x.FinancialYear);
                });

            migrationBuilder.CreateTable(
                name: "Invoices",
                schema: "billing",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Number = table.Column<string>(type: "citext", unicode: false, maxLength: 16, nullable: false),
                    FinancialYear = table.Column<string>(type: "citext", unicode: false, maxLength: 8, nullable: false),
                    Sequence = table.Column<int>(type: "integer", nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    IssuedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Kind = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    PaymentId = table.Column<Guid>(type: "uuid", nullable: false),
                    PaymentCode = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    PaymentMethod = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: true),
                    Purpose = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    RelatedId = table.Column<Guid>(type: "uuid", nullable: false),
                    Reference = table.Column<string>(type: "citext", maxLength: 64, nullable: false),
                    CustomerUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    SellerName = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    SellerAddress = table.Column<string>(type: "citext", maxLength: 500, nullable: false),
                    SellerGstin = table.Column<string>(type: "citext", unicode: false, maxLength: 15, nullable: false),
                    BuyerName = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    BuyerCompany = table.Column<string>(type: "citext", maxLength: 200, nullable: true),
                    BuyerGstin = table.Column<string>(type: "citext", unicode: false, maxLength: 15, nullable: true),
                    BuyerAddress = table.Column<string>(type: "citext", maxLength: 500, nullable: true),
                    BuyerEmail = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    BuyerMobile = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: true),
                    PlaceOfSupply = table.Column<string>(type: "citext", unicode: false, maxLength: 2, nullable: false),
                    Description = table.Column<string>(type: "citext", maxLength: 300, nullable: false),
                    HsnSac = table.Column<string>(type: "citext", unicode: false, maxLength: 8, nullable: false),
                    Quantity = table.Column<decimal>(type: "numeric(18,3)", precision: 18, scale: 3, nullable: false),
                    Unit = table.Column<string>(type: "citext", maxLength: 16, nullable: false),
                    TaxRatePercent = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    Discount = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    TaxableValue = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Cgst = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Sgst = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Igst = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Total = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Currency = table.Column<string>(type: "citext", unicode: false, maxLength: 3, nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Invoices", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Invoices_Customer_Related",
                schema: "billing",
                table: "Invoices",
                columns: new[] { "CustomerUserId", "RelatedId" });

            migrationBuilder.CreateIndex(
                name: "IX_Invoices_Date",
                schema: "billing",
                table: "Invoices",
                column: "InvoiceDate");

            migrationBuilder.CreateIndex(
                name: "UX_Invoices_Number",
                schema: "billing",
                table: "Invoices",
                column: "Number",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Invoices_PaymentId",
                schema: "billing",
                table: "Invoices",
                column: "PaymentId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Invoices_Year_Sequence",
                schema: "billing",
                table: "Invoices",
                columns: new[] { "FinancialYear", "Sequence" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "InvoiceCounters",
                schema: "billing");

            migrationBuilder.DropTable(
                name: "Invoices",
                schema: "billing");

            migrationBuilder.DropColumn(
                name: "Invoice",
                schema: "billing",
                table: "Payments");
        }
    }
}
