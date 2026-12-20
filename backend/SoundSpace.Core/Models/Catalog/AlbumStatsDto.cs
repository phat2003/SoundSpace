namespace SoundSpace.Core.Models.Catalog
{
    // Số liệu cho các thẻ đầu trang quản lý album.
    public class AlbumStatsDto
    {
        public int Total { get; set; }
        public int Active { get; set; }
        public int Hidden { get; set; }
        // Album chưa có bài hát nào.
        public int Empty { get; set; }
    }
}
