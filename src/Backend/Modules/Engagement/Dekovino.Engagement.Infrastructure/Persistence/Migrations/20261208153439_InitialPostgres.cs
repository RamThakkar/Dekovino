using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Engagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "engagement");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateSequence(
                name: "Code_design_request",
                schema: "engagement");

            migrationBuilder.CreateSequence(
                name: "Code_enquiry",
                schema: "engagement");

            migrationBuilder.CreateTable(
                name: "DesignRequests",
                schema: "engagement",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    Brief = table.Column<string>(type: "citext", maxLength: 2000, nullable: true),
                    CustomerName = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    CustomerMobile = table.Column<string>(type: "citext", unicode: false, maxLength: 20, nullable: true),
                    PackageId = table.Column<Guid>(type: "uuid", nullable: true),
                    CustomerUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReferenceImageKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true),
                    DesignerId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    ResultImageKey = table.Column<string>(type: "citext", maxLength: 512, nullable: true),
                    ResultAttachedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    StartedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeliveredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    RaisedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    StatusChangedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    HotspotsJson = table.Column<string>(type: "text", nullable: true),
                    LooksJson = table.Column<string>(type: "text", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DesignRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Enquiries",
                schema: "engagement",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Subject = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    Question = table.Column<string>(type: "citext", maxLength: 4000, nullable: false),
                    CustomerName = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    CustomerMobile = table.Column<string>(type: "citext", unicode: false, maxLength: 20, nullable: true),
                    ProductId = table.Column<Guid>(type: "uuid", nullable: true),
                    CustomerUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<string>(type: "character varying(32)", unicode: false, maxLength: 32, nullable: false),
                    Answer = table.Column<string>(type: "citext", maxLength: 4000, nullable: true),
                    RaisedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    AnsweredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Enquiries", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DesignRequests_CustomerUserId",
                schema: "engagement",
                table: "DesignRequests",
                column: "CustomerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DesignRequests_DesignerId",
                schema: "engagement",
                table: "DesignRequests",
                column: "DesignerId");

            migrationBuilder.CreateIndex(
                name: "IX_DesignRequests_Status_Changed",
                schema: "engagement",
                table: "DesignRequests",
                columns: new[] { "Status", "StatusChangedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "UX_DesignRequests_Code",
                schema: "engagement",
                table: "DesignRequests",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Enquiries_CustomerUserId",
                schema: "engagement",
                table: "Enquiries",
                column: "CustomerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Enquiries_Tenant_Status_Raised",
                schema: "engagement",
                table: "Enquiries",
                columns: new[] { "TenantId", "Status", "RaisedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "UX_Enquiries_Code",
                schema: "engagement",
                table: "Enquiries",
                column: "Code",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DesignRequests",
                schema: "engagement");

            migrationBuilder.DropTable(
                name: "Enquiries",
                schema: "engagement");

            migrationBuilder.DropSequence(
                name: "Code_design_request",
                schema: "engagement");

            migrationBuilder.DropSequence(
                name: "Code_enquiry",
                schema: "engagement");
        }
    }
}
