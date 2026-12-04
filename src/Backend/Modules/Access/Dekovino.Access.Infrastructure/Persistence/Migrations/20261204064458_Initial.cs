using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Access.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "access");

            migrationBuilder.CreateSequence(
                name: "Code_dashboard_grant",
                schema: "access");

            migrationBuilder.CreateTable(
                name: "DashboardGrants",
                schema: "access",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "varchar(32)", unicode: false, maxLength: 32, nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DashboardKey = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    ValidTill = table.Column<DateOnly>(type: "date", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    CreatedBy = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ModifiedBy = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    DeletedBy = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: true)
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
                filter: "[IsDeleted] = 0");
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
