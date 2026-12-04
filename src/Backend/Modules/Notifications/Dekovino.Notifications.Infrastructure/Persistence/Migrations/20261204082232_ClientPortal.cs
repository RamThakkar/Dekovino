using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Notifications.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ClientPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "AcknowledgedAtUtc",
                schema: "notifications",
                table: "Notices",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AcknowledgedBy",
                schema: "notifications",
                table: "Notices",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ClientId",
                schema: "notifications",
                table: "Notices",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Client",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "ClientId", "Recipient", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Kind_Related",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "Kind", "RelatedId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notices_Client",
                schema: "notifications",
                table: "Notices");

            migrationBuilder.DropIndex(
                name: "IX_Notices_Kind_Related",
                schema: "notifications",
                table: "Notices");

            migrationBuilder.DropColumn(
                name: "AcknowledgedAtUtc",
                schema: "notifications",
                table: "Notices");

            migrationBuilder.DropColumn(
                name: "AcknowledgedBy",
                schema: "notifications",
                table: "Notices");

            migrationBuilder.DropColumn(
                name: "ClientId",
                schema: "notifications",
                table: "Notices");
        }
    }
}
