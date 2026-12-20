using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.SeedWorks;

namespace SoundSpace.Core.IRepositories
{
    public interface ISongRepository : IRepository<Song, Guid>
    {
        // Key file nhạc trên R2 của bài đang hiện (IsVisible); null nếu không có bài hoặc bài đã bị ẩn.
        Task<string?> GetVisibleAudioFilePathAsync(Guid id);

        // Các bài (entity, có theo dõi thay đổi) đang thuộc album, dùng khi gán lại bài hoặc xoá album.
        Task<List<Song>> GetByAlbumIdAsync(Guid albumId, CancellationToken cancellationToken = default);

        // Các bài theo danh sách id (entity, có theo dõi thay đổi); id không tồn tại thì không có trong kết quả.
        Task<List<Song>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default);

        // Danh sách bài của album để hiển thị, theo thứ tự TrackNumber.
        Task<List<AlbumSongDto>> GetAlbumSongsAsync(Guid albumId, CancellationToken cancellationToken = default);

        // Các bài single (chưa thuộc album nào) để chọn thêm vào album, tìm theo tên bài, tối đa take bài.
        Task<List<AlbumSongDto>> GetSingleSongsAsync(string? keyword, int take, CancellationToken cancellationToken = default);
    }
}
