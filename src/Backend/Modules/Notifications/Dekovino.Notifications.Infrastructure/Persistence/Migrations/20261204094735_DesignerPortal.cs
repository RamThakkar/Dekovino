using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Notifications.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DesignerPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "RecipientUserId",
                schema: "notifications",
                table: "Notices",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notices_RecipientUser",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "RecipientUserId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notices_RecipientUser",
                schema: "notifications",
                table: "Notices");

            migrationBuilder.DropColumn(
                name: "RecipientUserId",
                schema: "notifications",
                table: "Notices");
        }
    }
}
