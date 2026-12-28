using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SoundSpace.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddContentSourceForJamendo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "AudioFilePath",
                table: "Songs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500);

            migrationBuilder.AddColumn<string>(
                name: "ExternalAudioUrl",
                table: "Songs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExternalId",
                table: "Songs",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExternalUrl",
                table: "Songs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LicenseUrl",
                table: "Songs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Source",
                table: "Songs",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ExternalId",
                table: "Artists",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Source",
                table: "Artists",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_Songs_Source_ExternalId",
                table: "Songs",
                columns: new[] { "Source", "ExternalId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Artists_Source_ExternalId",
                table: "Artists",
                columns: new[] { "Source", "ExternalId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Songs_Source_ExternalId",
                table: "Songs");

            migrationBuilder.DropIndex(
                name: "IX_Artists_Source_ExternalId",
                table: "Artists");

            migrationBuilder.DropColumn(
                name: "ExternalAudioUrl",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "ExternalId",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "ExternalUrl",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "LicenseUrl",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "ExternalId",
                table: "Artists");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "Artists");

            migrationBuilder.AlterColumn<string>(
                name: "AudioFilePath",
                table: "Songs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500,
                oldNullable: true);
        }
    }
}
