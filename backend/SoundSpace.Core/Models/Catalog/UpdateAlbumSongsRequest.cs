namespace SoundSpace.Core.Models.Catalog
{
    // Danh sách bài hát mới của album. Thứ tự trong mảng = thứ tự bài (TrackNumber 1, 2, 3...).
    // Bài đang thuộc album mà không có trong mảng sẽ trở thành single; mảng rỗng = bỏ hết bài khỏi album.
    public class UpdateAlbumSongsRequest
    {
        public List<Guid> SongIds { get; set; } = [];
    }
}
