using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.SeedWorks;

namespace SoundSpace.Core.IRepositories
{
    public interface IArtistRepository : IRepository<Artist, Guid>
    {
        // Tìm theo tên (không phân biệt hoa thường), lọc theo status (xem ArtistFilters), nghệ sĩ mới thêm hiện trước.
        // Mỗi dòng kèm số bài hát / album của nghệ sĩ.
        Task<PagedResult<ArtistInListDto>> GetAllPagingAsync(string? keyword, string? status, int pageIndex, int pageSize, CancellationToken cancellationToken = default);

        // Đếm tổng / đang hiển thị / đang ẩn / nổi bật cho các thẻ số liệu.
        Task<ArtistStatsDto> GetStatsAsync(CancellationToken cancellationToken = default);

        // Toàn bộ nghệ sĩ theo tên A–Z, dùng cho ô chọn nghệ sĩ khi thêm / sửa album, bài hát.
        Task<List<ArtistInListDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default);

        // Slug đã được nghệ sĩ khác dùng chưa (excludeId = nghệ sĩ đang sửa, bỏ qua chính nó).
        Task<bool> IsSlugExistsAsync(string slug, Guid? excludeId = null, CancellationToken cancellationToken = default);

        // Các slug trong danh sách đã có nghệ sĩ dùng, dùng khi nhập nhiều nghệ sĩ Jamendo một lần.
        Task<HashSet<string>> GetExistingSlugsAsync(IEnumerable<string> slugs, CancellationToken cancellationToken = default);

        // Đếm số nghệ sĩ có thật trong danh sách id, để kiểm tra nghệ sĩ gửi lên khi thêm / sửa bài hát.
        Task<int> CountByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default);

        // Các nghệ sĩ đã nhập từ nguồn ngoài theo id bên đó: externalId → id nghệ sĩ trong SoundSpace.
        Task<Dictionary<string, Guid>> GetIdsByExternalIdsAsync(ContentSource source, IEnumerable<string> externalIds, CancellationToken cancellationToken = default);

        // Còn album / bài hát của nghệ sĩ này không (còn thì không được xoá).
        Task<bool> HasAlbumsAsync(Guid artistId, CancellationToken cancellationToken = default);
        Task<bool> HasSongsAsync(Guid artistId, CancellationToken cancellationToken = default);
    }
}
