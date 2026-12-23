using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Catalogue.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCategoryThumbnail : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ThumbnailKey",
                schema: "catalogue",
                table: "Categories",
                type: "citext",
                maxLength: 512,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ThumbnailKey",
                schema: "catalogue",
                table: "Categories");
        }
    }
}
