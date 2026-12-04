using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Engagement.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CustomerOrders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CustomerUserId",
                schema: "engagement",
                table: "Enquiries",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "CustomerUserId",
                schema: "engagement",
                table: "DesignRequests",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Enquiries_CustomerUserId",
                schema: "engagement",
                table: "Enquiries",
                column: "CustomerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DesignRequests_CustomerUserId",
                schema: "engagement",
                table: "DesignRequests",
                column: "CustomerUserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Enquiries_CustomerUserId",
                schema: "engagement",
                table: "Enquiries");

            migrationBuilder.DropIndex(
                name: "IX_DesignRequests_CustomerUserId",
                schema: "engagement",
                table: "DesignRequests");

            migrationBuilder.DropColumn(
                name: "CustomerUserId",
                schema: "engagement",
                table: "Enquiries");

            migrationBuilder.DropColumn(
                name: "CustomerUserId",
                schema: "engagement",
                table: "DesignRequests");
        }
    }
}
