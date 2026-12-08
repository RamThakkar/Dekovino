using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Catalogue.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "catalogue");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_banner",
                schema: "catalogue");

            migrationBuilder.CreateSequence(
                name: "Code_brand",
                schema: "catalogue");

            migrationBuilder.CreateSequence(
                name: "Code_e_catalogue",
                schema: "catalogue");

            migrationBuilder.CreateSequence(
                name: "Code_product",
                schema: "catalogue");

            migrationBuilder.CreateTable(
                name: "Banners",
                schema: "catalogue",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 150, nullable: false),
                    Description = table.Column<string>(type: "citext", maxLength: 500, nullable: true),
                    ActionLabel = table.Column<string>(type: "citext", maxLength: 50, nullable: false),
                    Link = table.Column<string>(type: "citext", maxLength: 300, nullable: true),
                    Sequence = table.Column<int>(type: "integer", nullable: false),
                    ExpiresOn = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    ImageKey = table.Column<string>(type: "citext", maxLength: 512, nullable: false),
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
                    table.PrimaryKey("PK_Banners", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Brands",
                schema: "catalogue",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 100, nullable: false),
                    OnboardedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    AccessValidTill = table.Column<DateOnly>(type: "date", nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    ThumbnailKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true),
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
                    table.PrimaryKey("PK_Brands", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Categories",
                schema: "catalogue",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Slug = table.Column<string>(type: "citext", unicode: false, maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 100, nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Categories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "BrandCategories",
                schema: "catalogue",
                columns: table => new
                {
                    CategoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrandCategories", x => new { x.BrandId, x.CategoryId });
                    table.ForeignKey(
                        name: "FK_BrandCategories_Brands_BrandId",
                        column: x => x.BrandId,
                        principalSchema: "catalogue",
                        principalTable: "Brands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_BrandCategories_Categories_CategoryId",
                        column: x => x.CategoryId,
                        principalSchema: "catalogue",
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ECatalogues",
                schema: "catalogue",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    CategoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    FileKey = table.Column<string>(type: "citext", maxLength: 512, nullable: false),
                    SizeBytes = table.Column<long>(type: "bigint", nullable: false),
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
                    table.PrimaryKey("PK_ECatalogues", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ECatalogues_Brands_BrandId",
                        column: x => x.BrandId,
                        principalSchema: "catalogue",
                        principalTable: "Brands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ECatalogues_Categories_CategoryId",
                        column: x => x.CategoryId,
                        principalSchema: "catalogue",
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Products",
                schema: "catalogue",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    CategoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    CatalogueId = table.Column<Guid>(type: "uuid", nullable: true),
                    Name = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    DesignCode = table.Column<string>(type: "citext", maxLength: 64, nullable: false),
                    Group = table.Column<string>(type: "citext", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "citext", maxLength: 2000, nullable: true),
                    Dimensions = table.Column<string>(type: "citext", maxLength: 100, nullable: true),
                    Finishes = table.Column<List<string>>(type: "text[]", nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: true),
                    DiscountType = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: true),
                    DiscountValue = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    ImageKey = table.Column<string>(type: "citext", maxLength: 512, nullable: false),
                    ThumbnailKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true),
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
                    table.PrimaryKey("PK_Products", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Products_Brands_BrandId",
                        column: x => x.BrandId,
                        principalSchema: "catalogue",
                        principalTable: "Brands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Products_Categories_CategoryId",
                        column: x => x.CategoryId,
                        principalSchema: "catalogue",
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Products_ECatalogues_CatalogueId",
                        column: x => x.CatalogueId,
                        principalSchema: "catalogue",
                        principalTable: "ECatalogues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Banners_Status_Sequence",
                schema: "catalogue",
                table: "Banners",
                columns: new[] { "Status", "Sequence" });

            migrationBuilder.CreateIndex(
                name: "UX_Banners_Code",
                schema: "catalogue",
                table: "Banners",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BrandCategories_CategoryId",
                schema: "catalogue",
                table: "BrandCategories",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "UX_Brands_Code",
                schema: "catalogue",
                table: "Brands",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Brands_Tenant_Name_Active",
                schema: "catalogue",
                table: "Brands",
                columns: new[] { "TenantId", "Name" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "UX_Categories_Name",
                schema: "catalogue",
                table: "Categories",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Categories_Slug",
                schema: "catalogue",
                table: "Categories",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ECatalogues_BrandId",
                schema: "catalogue",
                table: "ECatalogues",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_ECatalogues_CategoryId",
                schema: "catalogue",
                table: "ECatalogues",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_ECatalogues_Tenant_Brand",
                schema: "catalogue",
                table: "ECatalogues",
                columns: new[] { "TenantId", "BrandId" });

            migrationBuilder.CreateIndex(
                name: "UX_ECatalogues_Code",
                schema: "catalogue",
                table: "ECatalogues",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Products_BrandId",
                schema: "catalogue",
                table: "Products",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_Products_CatalogueId",
                schema: "catalogue",
                table: "Products",
                column: "CatalogueId");

            migrationBuilder.CreateIndex(
                name: "IX_Products_CategoryId",
                schema: "catalogue",
                table: "Products",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_Products_Placement",
                schema: "catalogue",
                table: "Products",
                columns: new[] { "TenantId", "CategoryId", "BrandId" });

            migrationBuilder.CreateIndex(
                name: "UX_Products_Code",
                schema: "catalogue",
                table: "Products",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Products_Tenant_DesignCode_Active",
                schema: "catalogue",
                table: "Products",
                columns: new[] { "TenantId", "DesignCode" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Banners",
                schema: "catalogue");

            migrationBuilder.DropTable(
                name: "BrandCategories",
                schema: "catalogue");

            migrationBuilder.DropTable(
                name: "Products",
                schema: "catalogue");

            migrationBuilder.DropTable(
                name: "ECatalogues",
                schema: "catalogue");

            migrationBuilder.DropTable(
                name: "Brands",
                schema: "catalogue");

            migrationBuilder.DropTable(
                name: "Categories",
                schema: "catalogue");

            migrationBuilder.DropSequence(
                name: "Code_banner",
                schema: "catalogue");

            migrationBuilder.DropSequence(
                name: "Code_brand",
                schema: "catalogue");

            migrationBuilder.DropSequence(
                name: "Code_e_catalogue",
                schema: "catalogue");

            migrationBuilder.DropSequence(
                name: "Code_product",
                schema: "catalogue");
        }
    }
}
