using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.SeedWorks;

namespace SoundSpace.Core.IRepositories
{
    public interface IAlbumRepository : IRepository<Album, Guid>
    {
        // Tìm theo tên album (không phân biệt hoa thường), lọc theo nghệ sĩ chính, loại album và status
        // (xem AlbumFilters; null = tất cả), album mới thêm hiện trước. Mỗi dòng kèm tên + ảnh nghệ sĩ và số bài hát.
        Task<PagedResult<AlbumInListDto>> GetAllPagingAsync(string? keyword, Guid? artistId, AlbumType? type, string? status, int pageIndex, int pageSize, CancellationToken cancellationToken = default);

        // Toàn bộ album theo tên A–Z, cho ô chọn album ở form bài hát.
        Task<List<AlbumInListDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default);

        // Đếm tổng / đang hiển thị / đang ẩn / chưa có bài cho các thẻ số liệu.
        Task<AlbumStatsDto> GetStatsAsync(CancellationToken cancellationToken = default);

        // Slug đã được album khác dùng chưa (excludeId = album đang sửa, bỏ qua chính nó).
        Task<bool> IsSlugExistsAsync(string slug, Guid? excludeId = null, CancellationToken cancellationToken = default);
    }
}
