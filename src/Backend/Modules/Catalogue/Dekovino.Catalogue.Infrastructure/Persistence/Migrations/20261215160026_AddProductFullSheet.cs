using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Catalogue.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddProductFullSheet : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FullSheetKey",
                schema: "catalogue",
                table: "Products",
                type: "citext",
                maxLength: 512,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FullSheetKey",
                schema: "catalogue",
                table: "Products");
        }
    }
}
