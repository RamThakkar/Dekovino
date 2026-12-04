using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Ordering.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DealerApp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ChallanKey",
                schema: "ordering",
                table: "Orders",
                type: "nvarchar(512)",
                maxLength: 512,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ChallanUploadedAtUtc",
                schema: "ordering",
                table: "Orders",
                type: "datetimeoffset",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ChallanKey",
                schema: "ordering",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ChallanUploadedAtUtc",
                schema: "ordering",
                table: "Orders");
        }
    }
}
