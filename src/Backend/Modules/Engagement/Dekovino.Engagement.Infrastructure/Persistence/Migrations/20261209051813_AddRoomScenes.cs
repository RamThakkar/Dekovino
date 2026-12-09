using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Engagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRoomScenes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateSequence(
                name: "Code_room_scene",
                schema: "engagement");

            migrationBuilder.CreateTable(
                name: "RoomScenes",
                schema: "engagement",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Code = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "citext", maxLength: 100, nullable: false),
                    RoomType = table.Column<string>(type: "citext", maxLength: 50, nullable: false),
                    ImageKey = table.Column<string>(type: "citext", maxLength: 512, nullable: false),
                    HotspotsJson = table.Column<string>(type: "text", nullable: true),
                    IsPublished = table.Column<bool>(type: "boolean", nullable: false),
                    PublishedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RoomScenes", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RoomScenes_Published_Type",
                schema: "engagement",
                table: "RoomScenes",
                columns: new[] { "IsPublished", "RoomType" });

            migrationBuilder.CreateIndex(
                name: "UX_RoomScenes_Code",
                schema: "engagement",
                table: "RoomScenes",
                column: "Code",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "RoomScenes",
                schema: "engagement");

            migrationBuilder.DropSequence(
                name: "Code_room_scene",
                schema: "engagement");
        }
    }
}
