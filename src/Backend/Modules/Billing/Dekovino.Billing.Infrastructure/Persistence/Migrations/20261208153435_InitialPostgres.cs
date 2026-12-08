using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Billing.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "billing");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_package",
                schema: "billing");

            migrationBuilder.CreateSequence(
                name: "Code_payment",
                schema: "billing");

            migrationBuilder.CreateTable(
                name: "PackagePurchases",
                schema: "billing",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PackageId = table.Column<Guid>(type: "uuid", nullable: false),
                    CustomerUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    PaymentId = table.Column<Guid>(type: "uuid", nullable: false),
                    Price = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    PurchasedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ValidUntil = table.Column<DateOnly>(type: "date", nullable: false),
                    UsedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    UsedFor = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: true),
                    UsedForId = table.Column<Guid>(type: "uuid", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PackagePurchases", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Packages",
                schema: "billing",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 150, nullable: false),
                    Description = table.Column<string>(type: "citext", maxLength: 500, nullable: true),
                    Price = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    ValidityDays = table.Column<int>(type: "integer", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Packages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Payments",
                schema: "billing",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Purpose = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    RelatedId = table.Column<Guid>(type: "uuid", nullable: false),
                    Reference = table.Column<string>(type: "citext", maxLength: 64, nullable: false),
                    CustomerUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Currency = table.Column<string>(type: "citext", unicode: false, maxLength: 3, nullable: false),
                    Gateway = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    GatewayOrderId = table.Column<string>(type: "citext", unicode: false, maxLength: 100, nullable: false),
                    GatewayPaymentId = table.Column<string>(type: "citext", unicode: false, maxLength: 100, nullable: true),
                    Method = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: true),
                    Status = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    FailureReason = table.Column<string>(type: "citext", maxLength: 300, nullable: true),
                    Details = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    PaidAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    FulfilledAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Payments", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PackagePurchases_Customer_Package",
                schema: "billing",
                table: "PackagePurchases",
                columns: new[] { "CustomerUserId", "PackageId" });

            migrationBuilder.CreateIndex(
                name: "UX_PackagePurchases_PaymentId",
                schema: "billing",
                table: "PackagePurchases",
                column: "PaymentId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Packages_Code",
                schema: "billing",
                table: "Packages",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Packages_Name_Active",
                schema: "billing",
                table: "Packages",
                column: "Name",
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_Payments_Customer",
                schema: "billing",
                table: "Payments",
                column: "CustomerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Payments_Purpose_Related",
                schema: "billing",
                table: "Payments",
                columns: new[] { "Purpose", "RelatedId" });

            migrationBuilder.CreateIndex(
                name: "UX_Payments_Code",
                schema: "billing",
                table: "Payments",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Payments_GatewayOrder",
                schema: "billing",
                table: "Payments",
                columns: new[] { "Gateway", "GatewayOrderId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PackagePurchases",
                schema: "billing");

            migrationBuilder.DropTable(
                name: "Packages",
                schema: "billing");

            migrationBuilder.DropTable(
                name: "Payments",
                schema: "billing");

            migrationBuilder.DropSequence(
                name: "Code_package",
                schema: "billing");

            migrationBuilder.DropSequence(
                name: "Code_payment",
                schema: "billing");
        }
    }
}
