using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.Models.Player;
using SoundSpace.Core.SeedWorks;

namespace SoundSpace.Core.IRepositories
{
    public interface ISongRepository : IRepository<Song, Guid>
    {
        // Tìm theo tên bài (không phân biệt hoa thường), lọc theo thể loại / nghệ sĩ / nguồn / status (xem SongFilters),
        // bài mới thêm hiện trước. Mỗi dòng kèm tên album, thể loại, nghệ sĩ.
        Task<PagedResult<SongInListDto>> GetAllPagingAsync(string? keyword, Guid? genreId, Guid? artistId, ContentSource? source, string? status, int pageIndex, int pageSize, CancellationToken cancellationToken = default);

        // Đếm tổng / từ Jamendo / đang ẩn và cộng lượt phát cho các thẻ số liệu.
        Task<SongStatsDto> GetStatsAsync(CancellationToken cancellationToken = default);

        // Nguồn phát của bài đang hiện (IsVisible); null nếu không có bài hoặc bài đã bị ẩn.
        Task<SongAudioSourceDto?> GetVisibleAudioSourceAsync(Guid id, CancellationToken cancellationToken = default);

        // Slug đã được bài khác dùng chưa (excludeId = bài đang sửa, bỏ qua chính nó).
        Task<bool> IsSlugExistsAsync(string slug, Guid? excludeId = null, CancellationToken cancellationToken = default);

        // Các slug trong danh sách đã có bài dùng, dùng khi nhập nhiều bài Jamendo một lần.
        Task<HashSet<string>> GetExistingSlugsAsync(IEnumerable<string> slugs, CancellationToken cancellationToken = default);

        // Id nghệ sĩ của bài theo thứ tự hiển thị (nghệ sĩ chính đứng đầu).
        Task<List<Guid>> GetArtistIdsAsync(Guid songId, CancellationToken cancellationToken = default);

        // Gắn nghệ sĩ cho bài vừa tạo (chưa có dòng SongArtists nào), SortOrder theo vị trí trong danh sách.
        void AddArtists(Guid songId, IReadOnlyList<Guid> artistIds);

        // Gán lại nghệ sĩ cho bài đã có: xoá nghệ sĩ bị bỏ, thêm nghệ sĩ mới, cập nhật thứ tự.
        Task SetArtistsAsync(Guid songId, IReadOnlyList<Guid> artistIds, CancellationToken cancellationToken = default);

        // Số thứ tự lớn nhất trong album (0 nếu album chưa có bài), để thêm bài mới vào cuối album.
        Task<int> GetMaxTrackNumberAsync(Guid albumId, CancellationToken cancellationToken = default);

        // Các bài đã nhập từ nguồn ngoài theo id bên đó: externalId → id bài trong SoundSpace.
        Task<Dictionary<string, Guid>> GetIdsByExternalIdsAsync(ContentSource source, IEnumerable<string> externalIds, CancellationToken cancellationToken = default);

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
