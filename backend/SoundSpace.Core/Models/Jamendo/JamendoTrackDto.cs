namespace SoundSpace.Core.Models.Jamendo
{
    // Một bài hát lấy từ Jamendo API (đã đổi tên trường cho dễ dùng), hiện trong kết quả tìm kiếm để admin chọn nhập.
    public class JamendoTrackDto
    {
        public required string Id { get; set; }
        public required string Name { get; set; }
        public int DurationSeconds { get; set; }
        public required string ArtistId { get; set; }
        public required string ArtistName { get; set; }
        public string? AlbumName { get; set; }
        public string? ImageUrl { get; set; }
        // Link stream MP3, admin nghe thử được trước khi nhập.
        public required string AudioUrl { get; set; }
        // Trang của bài trên Jamendo và giấy phép Creative Commons.
        public string? ShareUrl { get; set; }
        public string? LicenseUrl { get; set; }
        public DateTime? ReleaseDate { get; set; }
        // Thể loại theo tag của Jamendo (ví dụ "pop", "electronic"), chỉ để tham khảo khi chọn thể loại.
        public List<string> Genres { get; set; } = [];
        // Id bài trong SoundSpace nếu đã nhập rồi; null = chưa nhập. Controller điền.
        public Guid? ImportedSongId { get; set; }
    }
}
