using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace SoundSpace.Core.Domain.Catalog
{
    /// <summary>
    /// Bài hát. Nghệ sĩ trình bày nằm ở bảng nối SongArtists (một bài có thể nhiều nghệ sĩ).
    /// </summary>
    [Table("Songs")]
    [Index(nameof(Slug), IsUnique = true)]
    [Index(nameof(AlbumId))]
    [Index(nameof(GenreId))]
    [Index(nameof(PlayCount))]
    // Mỗi bài Jamendo chỉ được nhập một lần (bài tự upload có ExternalId = null, PostgreSQL cho trùng null).
    [Index(nameof(Source), nameof(ExternalId), IsUnique = true)]
    public class Song
    {
        [Key]
        public Guid Id { get; set; }

        [Required]
        [MaxLength(250)]
        public required string Title { get; set; }

        [Required]
        [Column(TypeName = "varchar(250)")]
        public required string Slug { get; set; }

        /// <summary>Null = single không thuộc album nào.</summary>
        public Guid? AlbumId { get; set; }

        /// <summary>Thứ tự bài trong album.</summary>
        public int? TrackNumber { get; set; }

        [Required]
        public Guid GenreId { get; set; }

        public ContentSource Source { get; set; } = ContentSource.Local;

        /// <summary>
        /// Key của file MP3 trong bucket nhạc (private) trên Cloudflare R2, không phải URL công khai.
        /// API cấp presigned URL có thời hạn mỗi lần phát (GET api/song/{id}/stream).
        /// Null với bài Jamendo (phát bằng ExternalAudioUrl).
        /// </summary>
        [MaxLength(500)]
        public string? AudioFilePath { get; set; }

        /// <summary>Dung lượng file (byte), dùng để kiểm tra giới hạn upload. Bài Jamendo = 0.</summary>
        public long AudioFileSize { get; set; }

        /// <summary>Id bài bên nguồn ngoài (id track của Jamendo); null = bài tự upload.</summary>
        [MaxLength(50)]
        public string? ExternalId { get; set; }

        /// <summary>Link stream MP3 của Jamendo. Điều khoản Jamendo không cho lưu lại file nên phát thẳng từ link này.</summary>
        [MaxLength(500)]
        public string? ExternalAudioUrl { get; set; }

        /// <summary>Trang của bài trên Jamendo. Phải hiển thị link này để ghi công (điều khoản Jamendo).</summary>
        [MaxLength(500)]
        public string? ExternalUrl { get; set; }

        /// <summary>Giấy phép Creative Commons của bài, ví dụ http://creativecommons.org/licenses/by-nc-nd/3.0/</summary>
        [MaxLength(500)]
        public string? LicenseUrl { get; set; }

        /// <summary>Null = dùng ảnh bìa của album.</summary>
        [MaxLength(500)]
        public string? CoverImageUrl { get; set; }

        public int DurationSeconds { get; set; }

        public string? Lyrics { get; set; }

        /// <summary>Tổng lượt nghe hợp lệ (nghe ≥ 30 giây). Dùng để xếp Top bài hát.</summary>
        public long PlayCount { get; set; }

        /// <summary>false = admin ẩn bài, người nghe không thấy.</summary>
        public bool IsVisible { get; set; } = true;

        public DateTime? ReleaseDate { get; set; }

        /// <summary>Admin đã tải bài lên.</summary>
        public Guid? CreatedBy { get; set; }

        public DateTime DateCreated { get; set; }
        public DateTime? DateModified { get; set; }
    }
}
