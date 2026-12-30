namespace SoundSpace.Core.Models.Catalog
{
    // Số liệu cho 4 thẻ đầu trang "Bài hát" ở trang quản trị.
    public class SongStatsDto
    {
        public int Total { get; set; }
        // Số bài nhập từ Jamendo (Total - Jamendo = số bài tự upload).
        public int Jamendo { get; set; }
        public int Hidden { get; set; }
        // Tổng lượt phát của tất cả bài hát.
        public long TotalPlayCount { get; set; }
    }
}
