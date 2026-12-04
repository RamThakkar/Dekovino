using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Engagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DesignerPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "DeliveredAtUtc",
                schema: "engagement",
                table: "DesignRequests",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ResultAttachedAtUtc",
                schema: "engagement",
                table: "DesignRequests",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ResultImageKey",
                schema: "engagement",
                table: "DesignRequests",
                type: "nvarchar(512)",
                maxLength: 512,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "StartedAtUtc",
                schema: "engagement",
                table: "DesignRequests",
                type: "datetimeoffset",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DeliveredAtUtc",
                schema: "engagement",
                table: "DesignRequests");

            migrationBuilder.DropColumn(
                name: "ResultAttachedAtUtc",
                schema: "engagement",
                table: "DesignRequests");

            migrationBuilder.DropColumn(
                name: "ResultImageKey",
                schema: "engagement",
                table: "DesignRequests");

            migrationBuilder.DropColumn(
                name: "StartedAtUtc",
                schema: "engagement",
                table: "DesignRequests");
        }
    }
}
