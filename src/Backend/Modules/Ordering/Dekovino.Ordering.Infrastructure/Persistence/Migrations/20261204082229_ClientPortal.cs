using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Ordering.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ClientPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ConfirmedQuantity",
                schema: "ordering",
                table: "Orders",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DeliveryDays",
                schema: "ordering",
                table: "Orders",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ConfirmedQuantity",
                schema: "ordering",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "DeliveryDays",
                schema: "ordering",
                table: "Orders");
        }
    }
}
