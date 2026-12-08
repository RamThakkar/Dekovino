using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Access.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "access");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_dashboard_grant",
                schema: "access");

            migrationBuilder.CreateTable(
                name: "DashboardGrants",
                schema: "access",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    DashboardKey = table.Column<string>(type: "citext", unicode: false, maxLength: 64, nullable: false),
                    ValidTill = table.Column<DateOnly>(type: "date", nullable: false),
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
                    table.PrimaryKey("PK_DashboardGrants", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DashboardGrants_Tenant_ValidTill",
                schema: "access",
                table: "DashboardGrants",
                columns: new[] { "TenantId", "ValidTill" });

            migrationBuilder.CreateIndex(
                name: "UX_DashboardGrants_Code",
                schema: "access",
                table: "DashboardGrants",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UX_DashboardGrants_User_Dashboard_Active",
                schema: "access",
                table: "DashboardGrants",
                columns: new[] { "UserId", "DashboardKey" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DashboardGrants",
                schema: "access");

            migrationBuilder.DropSequence(
                name: "Code_dashboard_grant",
                schema: "access");
        }
    }
}
