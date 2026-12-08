using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Marketing.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "marketing");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_discounted_range",
                schema: "marketing");

            migrationBuilder.CreateSequence(
                name: "Code_promo_code",
                schema: "marketing");

            migrationBuilder.CreateTable(
                name: "Promotions",
                schema: "marketing",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 150, nullable: false),
                    DiscountType = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    DiscountValue = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    ValidTill = table.Column<DateOnly>(type: "date", nullable: false),
                    Condition = table.Column<string>(type: "citext", maxLength: 500, nullable: true),
                    CategoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductId = table.Column<Guid>(type: "uuid", nullable: false),
                    CatalogueId = table.Column<Guid>(type: "uuid", nullable: true),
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
                    table.PrimaryKey("PK_Promotions", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Promotions_Kind_ValidTill",
                schema: "marketing",
                table: "Promotions",
                columns: new[] { "Kind", "ValidTill" });

            migrationBuilder.CreateIndex(
                name: "IX_Promotions_ProductId",
                schema: "marketing",
                table: "Promotions",
                column: "ProductId");

            migrationBuilder.CreateIndex(
                name: "UX_Promotions_Code",
                schema: "marketing",
                table: "Promotions",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Promotions_Kind_Tenant_Name_Active",
                schema: "marketing",
                table: "Promotions",
                columns: new[] { "Kind", "TenantId", "Name" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Promotions",
                schema: "marketing");

            migrationBuilder.DropSequence(
                name: "Code_discounted_range",
                schema: "marketing");

            migrationBuilder.DropSequence(
                name: "Code_promo_code",
                schema: "marketing");
        }
    }
}
