using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Partners.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "partners");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_client",
                schema: "partners");

            migrationBuilder.CreateSequence(
                name: "Code_dealer",
                schema: "partners");

            migrationBuilder.CreateTable(
                name: "Clients",
                schema: "partners",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EnquiryMobile = table.Column<string>(type: "citext", unicode: false, maxLength: 20, nullable: true),
                    SalesMobile = table.Column<string>(type: "citext", unicode: false, maxLength: 20, nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "citext", maxLength: 256, nullable: false),
                    Gst = table.Column<string>(type: "citext", unicode: false, maxLength: 15, nullable: true),
                    OnboardedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    AccessValidTill = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IdProofKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Clients", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Dealers",
                schema: "partners",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Mobile = table.Column<string>(type: "citext", unicode: false, maxLength: 20, nullable: false),
                    ReferenceCode = table.Column<string>(type: "citext", maxLength: 50, nullable: true),
                    Address = table.Column<string>(type: "citext", maxLength: 500, nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    Gst = table.Column<string>(type: "citext", unicode: false, maxLength: 15, nullable: true),
                    OnboardedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    AccessValidTill = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IdProofKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Dealers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Dealers_Clients_TenantId",
                        column: x => x.TenantId,
                        principalSchema: "partners",
                        principalTable: "Clients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DealerBrands",
                schema: "partners",
                columns: table => new
                {
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    DealerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ActivatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DealerBrands", x => new { x.DealerId, x.BrandId });
                    table.ForeignKey(
                        name: "FK_DealerBrands_Dealers_DealerId",
                        column: x => x.DealerId,
                        principalSchema: "partners",
                        principalTable: "Dealers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DealerServicePincodes",
                schema: "partners",
                columns: table => new
                {
                    Code = table.Column<string>(type: "citext", unicode: false, fixedLength: true, maxLength: 6, nullable: false),
                    DealerId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DealerServicePincodes", x => new { x.DealerId, x.Code });
                    table.ForeignKey(
                        name: "FK_DealerServicePincodes_Dealers_DealerId",
                        column: x => x.DealerId,
                        principalSchema: "partners",
                        principalTable: "Dealers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Clients_Name",
                schema: "partners",
                table: "Clients",
                column: "Name");

            migrationBuilder.CreateIndex(
                name: "IX_Clients_Status",
                schema: "partners",
                table: "Clients",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_Clients_UserId",
                schema: "partners",
                table: "Clients",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "UX_Clients_Code",
                schema: "partners",
                table: "Clients",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Clients_Email_Active",
                schema: "partners",
                table: "Clients",
                column: "Email",
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_DealerBrands_BrandId",
                schema: "partners",
                table: "DealerBrands",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_Dealers_Status",
                schema: "partners",
                table: "Dealers",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_Dealers_Tenant_Name",
                schema: "partners",
                table: "Dealers",
                columns: new[] { "TenantId", "Name" });

            migrationBuilder.CreateIndex(
                name: "IX_Dealers_UserId",
                schema: "partners",
                table: "Dealers",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "UX_Dealers_Code",
                schema: "partners",
                table: "Dealers",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_Dealers_Mobile_Active",
                schema: "partners",
                table: "Dealers",
                column: "Mobile",
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_DealerServicePincodes_Code",
                schema: "partners",
                table: "DealerServicePincodes",
                column: "Code");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DealerBrands",
                schema: "partners");

            migrationBuilder.DropTable(
                name: "DealerServicePincodes",
                schema: "partners");

            migrationBuilder.DropTable(
                name: "Dealers",
                schema: "partners");

            migrationBuilder.DropTable(
                name: "Clients",
                schema: "partners");

            migrationBuilder.DropSequence(
                name: "Code_client",
                schema: "partners");

            migrationBuilder.DropSequence(
                name: "Code_dealer",
                schema: "partners");
        }
    }
}
