using AutoMapper;
using Microsoft.EntityFrameworkCore;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.IRepositories;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.SeedWorks.Constants;
using SoundSpace.Data.SeedWorks;

namespace SoundSpace.Data.Repositories
{
    public class AlbumRepository : RepositoryBase<Album, Guid>, IAlbumRepository
    {
        private readonly IMapper _mapper;

        public AlbumRepository(ApplicationDbContext context, IMapper mapper) : base(context)
        {
            _mapper = mapper;
        }

        public async Task<PagedResult<AlbumInListDto>> GetAllPagingAsync(string? keyword, Guid? artistId, AlbumType? type, string? status, int pageIndex, int pageSize, CancellationToken cancellationToken = default)
        {
            var query = _context.Albums.AsQueryable();
            if (!string.IsNullOrWhiteSpace(keyword))
            {
                query = query.Where(x => EF.Functions.ILike(x.Title, $"%{keyword.Trim()}%"));
            }
            if (artistId.HasValue)
            {
                query = query.Where(x => x.ArtistId == artistId.Value);
            }
            if (type.HasValue)
            {
                query = query.Where(x => x.Type == type.Value);
            }
            query = status switch
            {
                AlbumFilters.Active => query.Where(x => x.IsActive),
                AlbumFilters.Hidden => query.Where(x => !x.IsActive),
                // NOT EXISTS: album không có bài hát nào trỏ tới.
                AlbumFilters.Empty => query.Where(x => !_context.Songs.Any(song => song.AlbumId == x.Id)),
                _ => query
            };

            var totalRow = await query.CountAsync(cancellationToken);

            query = query.OrderByDescending(x => x.DateCreated)
                .Skip((pageIndex - 1) * pageSize)
                .Take(pageSize);

            var results = await _mapper.ProjectTo<AlbumInListDto>(query).ToListAsync(cancellationToken);
            await FillArtistNamesAndSongCountsAsync(results, cancellationToken);

            return new PagedResult<AlbumInListDto>
            {
                Results = results,
                CurrentPage = pageIndex,
                RowCount = totalRow,
                PageSize = pageSize
            };
        }

        public async Task<List<AlbumInListDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default)
        {
            var query = _context.Albums.OrderBy(x => x.Title);
            var results = await _mapper.ProjectTo<AlbumInListDto>(query).ToListAsync(cancellationToken);
            await FillArtistNamesAndSongCountsAsync(results, cancellationToken);
            return results;
        }

        public async Task<AlbumStatsDto> GetStatsAsync(CancellationToken cancellationToken = default)
        {
            var total = await _context.Albums.CountAsync(cancellationToken);
            var active = await _context.Albums.CountAsync(x => x.IsActive, cancellationToken);
            var empty = await _context.Albums.CountAsync(x => !_context.Songs.Any(song => song.AlbumId == x.Id), cancellationToken);
            return new AlbumStatsDto { Total = total, Active = active, Hidden = total - active, Empty = empty };
        }

        public async Task<bool> IsSlugExistsAsync(string slug, Guid? excludeId = null, CancellationToken cancellationToken = default)
        {
            return await _context.Albums.AnyAsync(x => x.Slug == slug && x.Id != excludeId, cancellationToken);
        }

        // Entity không có navigation property nên lấy tên + ảnh nghệ sĩ và đếm bài hát bằng 2 truy vấn phụ
        // cho các album trong trang hiện tại (giống FillCountsAsync của ArtistRepository).
        private async Task FillArtistNamesAndSongCountsAsync(List<AlbumInListDto> albums, CancellationToken cancellationToken)
        {
            if (albums.Count == 0)
            {
                return;
            }

            var artistIds = albums.Select(x => x.ArtistId).Distinct().ToList();
            var artists = await _context.Artists
                .Where(x => artistIds.Contains(x.Id))
                .Select(x => new { x.Id, x.Name, x.AvatarUrl })
                .ToDictionaryAsync(x => x.Id, cancellationToken);

            var albumIds = albums.Select(x => x.Id).ToList();
            var songCounts = await _context.Songs
                .Where(x => x.AlbumId != null && albumIds.Contains(x.AlbumId.Value))
                .GroupBy(x => x.AlbumId!.Value)
                .Select(g => new { AlbumId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.AlbumId, x => x.Count, cancellationToken);

            foreach (var album in albums)
            {
                if (artists.TryGetValue(album.ArtistId, out var artist))
                {
                    album.ArtistName = artist.Name;
                    album.ArtistAvatarUrl = artist.AvatarUrl;
                }
                album.SongCount = songCounts.GetValueOrDefault(album.Id);
            }
        }
    }
}
