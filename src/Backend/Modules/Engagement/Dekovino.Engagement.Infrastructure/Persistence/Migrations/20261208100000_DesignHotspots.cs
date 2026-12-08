using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Engagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DesignHotspots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "HotspotsJson",
                schema: "engagement",
                table: "DesignRequests",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LooksJson",
                schema: "engagement",
                table: "DesignRequests",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HotspotsJson",
                schema: "engagement",
                table: "DesignRequests");

            migrationBuilder.DropColumn(
                name: "LooksJson",
                schema: "engagement",
                table: "DesignRequests");
        }
    }
}
