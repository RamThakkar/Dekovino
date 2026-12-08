using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dekovino.Notifications.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "notifications");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:citext", ",,");

            migrationBuilder.CreateTable(
                name: "Notices",
                schema: "notifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "citext", unicode: false, maxLength: 64, nullable: false),
                    Recipient = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    RecipientName = table.Column<string>(type: "citext", maxLength: 200, nullable: true),
                    Subject = table.Column<string>(type: "citext", maxLength: 200, nullable: false),
                    RelatedType = table.Column<string>(type: "citext", unicode: false, maxLength: 64, nullable: true),
                    RelatedId = table.Column<Guid>(type: "uuid", nullable: true),
                    ClientId = table.Column<Guid>(type: "uuid", nullable: true),
                    RecipientUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    AcknowledgedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    AcknowledgedBy = table.Column<string>(type: "citext", maxLength: 200, nullable: true),
                    Text = table.Column<string>(type: "citext", maxLength: 1000, nullable: false),
                    Delivery = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    ModifiedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ModifiedBy = table.Column<string>(type: "citext", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Notices", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PushDevices",
                schema: "notifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Token = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Platform = table.Column<string>(type: "citext", unicode: false, maxLength: 16, nullable: false),
                    RegisteredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastSeenAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PushDevices", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "NoticeDeliveries",
                schema: "notifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    NoticeId = table.Column<Guid>(type: "uuid", nullable: false),
                    Channel = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    Address = table.Column<string>(type: "citext", maxLength: 256, nullable: false),
                    Subject = table.Column<string>(type: "citext", maxLength: 200, nullable: true),
                    Body = table.Column<string>(type: "citext", maxLength: 4000, nullable: false),
                    TemplateName = table.Column<string>(type: "citext", unicode: false, maxLength: 128, nullable: true),
                    TemplateLanguage = table.Column<string>(type: "citext", unicode: false, maxLength: 16, nullable: true),
                    TemplateParameters = table.Column<string>(type: "citext", maxLength: 4000, nullable: true),
                    Data = table.Column<string>(type: "citext", maxLength: 4000, nullable: true),
                    State = table.Column<string>(type: "character varying(16)", unicode: false, maxLength: 16, nullable: false),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    NextAttemptAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LeaseToken = table.Column<Guid>(type: "uuid", nullable: true),
                    LeaseUntilUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Provider = table.Column<string>(type: "citext", unicode: false, maxLength: 32, nullable: true),
                    ProviderMessageId = table.Column<string>(type: "citext", maxLength: 256, nullable: true),
                    LastError = table.Column<string>(type: "citext", maxLength: 1000, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CompletedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_NoticeDeliveries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_NoticeDeliveries_Notices_NoticeId",
                        column: x => x.NoticeId,
                        principalSchema: "notifications",
                        principalTable: "Notices",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_NoticeDeliveries_Due",
                schema: "notifications",
                table: "NoticeDeliveries",
                columns: new[] { "State", "NextAttemptAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_NoticeDeliveries_Lease",
                schema: "notifications",
                table: "NoticeDeliveries",
                column: "LeaseToken");

            migrationBuilder.CreateIndex(
                name: "IX_NoticeDeliveries_Notice",
                schema: "notifications",
                table: "NoticeDeliveries",
                column: "NoticeId");

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Client",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "ClientId", "Recipient", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Created",
                schema: "notifications",
                table: "Notices",
                column: "CreatedAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Kind_Related",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "Kind", "RelatedId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Notices_RecipientUser",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "RecipientUserId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Notices_Related",
                schema: "notifications",
                table: "Notices",
                columns: new[] { "RelatedType", "RelatedId" });

            migrationBuilder.CreateIndex(
                name: "IX_PushDevices_User",
                schema: "notifications",
                table: "PushDevices",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "UX_PushDevices_Token",
                schema: "notifications",
                table: "PushDevices",
                column: "Token",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "NoticeDeliveries",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "PushDevices",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "Notices",
                schema: "notifications");
        }
    }
}
