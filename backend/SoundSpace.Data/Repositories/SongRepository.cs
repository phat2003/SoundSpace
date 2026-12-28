using AutoMapper;
using Microsoft.EntityFrameworkCore;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.IRepositories;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.Models.Player;
using SoundSpace.Core.SeedWorks.Constants;
using SoundSpace.Data.SeedWorks;

namespace SoundSpace.Data.Repositories
{
    public class SongRepository : RepositoryBase<Song, Guid>, ISongRepository
    {
        private readonly IMapper _mapper;

        public SongRepository(ApplicationDbContext context, IMapper mapper) : base(context)
        {
            _mapper = mapper;
        }

        public async Task<PagedResult<SongInListDto>> GetAllPagingAsync(string? keyword, Guid? genreId, Guid? artistId, ContentSource? source, string? status, int pageIndex, int pageSize, CancellationToken cancellationToken = default)
        {
            var query = _context.Songs.AsQueryable();
            if (!string.IsNullOrWhiteSpace(keyword))
            {
                query = query.Where(x => EF.Functions.ILike(x.Title, $"%{keyword.Trim()}%"));
            }
            if (genreId.HasValue)
            {
                query = query.Where(x => x.GenreId == genreId.Value);
            }
            if (artistId.HasValue)
            {
                // EXISTS: bài có nghệ sĩ này trong SongArtists (chính hoặc khách mời).
                query = query.Where(x => _context.SongArtists.Any(sa => sa.SongId == x.Id && sa.ArtistId == artistId.Value));
            }
            if (source.HasValue)
            {
                query = query.Where(x => x.Source == source.Value);
            }
            query = status switch
            {
                SongFilters.Visible => query.Where(x => x.IsVisible),
                SongFilters.Hidden => query.Where(x => !x.IsVisible),
                _ => query
            };

            var totalRow = await query.CountAsync(cancellationToken);

            query = query.OrderByDescending(x => x.DateCreated)
                .Skip((pageIndex - 1) * pageSize)
                .Take(pageSize);

            var results = await _mapper.ProjectTo<SongInListDto>(query).ToListAsync(cancellationToken);
            await FillListInfoAsync(results, cancellationToken);

            return new PagedResult<SongInListDto>
            {
                Results = results,
                CurrentPage = pageIndex,
                RowCount = totalRow,
                PageSize = pageSize
            };
        }

        public async Task<SongStatsDto> GetStatsAsync(CancellationToken cancellationToken = default)
        {
            return new SongStatsDto
            {
                Total = await _context.Songs.CountAsync(cancellationToken),
                Jamendo = await _context.Songs.CountAsync(x => x.Source == ContentSource.Jamendo, cancellationToken),
                Hidden = await _context.Songs.CountAsync(x => !x.IsVisible, cancellationToken),
                TotalPlayCount = await _context.Songs.SumAsync(x => x.PlayCount, cancellationToken)
            };
        }

        public async Task<SongAudioSourceDto?> GetVisibleAudioSourceAsync(Guid id, CancellationToken cancellationToken = default)
        {
            // Chỉ lấy đúng các cột cần dùng, không tải cả bài hát (có lời bài hát khá dài).
            return await _context.Songs
                .Where(x => x.Id == id && x.IsVisible)
                .Select(x => new SongAudioSourceDto
                {
                    Source = x.Source,
                    AudioFilePath = x.AudioFilePath,
                    ExternalAudioUrl = x.ExternalAudioUrl
                })
                .FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<bool> IsSlugExistsAsync(string slug, Guid? excludeId = null, CancellationToken cancellationToken = default)
        {
            return await _context.Songs.AnyAsync(x => x.Slug == slug && x.Id != excludeId, cancellationToken);
        }

        public async Task<HashSet<string>> GetExistingSlugsAsync(IEnumerable<string> slugs, CancellationToken cancellationToken = default)
        {
            var slugList = slugs.Distinct().ToList();
            var existing = await _context.Songs
                .Where(x => slugList.Contains(x.Slug))
                .Select(x => x.Slug)
                .ToListAsync(cancellationToken);
            return existing.ToHashSet();
        }

        public async Task<List<Guid>> GetArtistIdsAsync(Guid songId, CancellationToken cancellationToken = default)
        {
            return await _context.SongArtists
                .Where(x => x.SongId == songId)
                .OrderBy(x => x.SortOrder)
                .Select(x => x.ArtistId)
                .ToListAsync(cancellationToken);
        }

        public void AddArtists(Guid songId, IReadOnlyList<Guid> artistIds)
        {
            _context.SongArtists.AddRange(artistIds.Select((artistId, index) =>
                new SongArtist { SongId = songId, ArtistId = artistId, SortOrder = index }));
        }

        public async Task SetArtistsAsync(Guid songId, IReadOnlyList<Guid> artistIds, CancellationToken cancellationToken = default)
        {
            // Không xoá hết rồi thêm lại: EF báo lỗi khi cùng lúc theo dõi một dòng bị xoá và một dòng mới trùng khoá
            // (SongId, ArtistId). Nên giữ dòng cũ còn dùng và chỉ đổi SortOrder.
            var current = await _context.SongArtists.Where(x => x.SongId == songId).ToListAsync(cancellationToken);
            _context.SongArtists.RemoveRange(current.Where(x => !artistIds.Contains(x.ArtistId)));

            for (var index = 0; index < artistIds.Count; index++)
            {
                var row = current.FirstOrDefault(x => x.ArtistId == artistIds[index]);
                if (row == null)
                {
                    _context.SongArtists.Add(new SongArtist { SongId = songId, ArtistId = artistIds[index], SortOrder = index });
                }
                else
                {
                    row.SortOrder = index;
                }
            }
        }

        public async Task<int> GetMaxTrackNumberAsync(Guid albumId, CancellationToken cancellationToken = default)
        {
            return await _context.Songs
                .Where(x => x.AlbumId == albumId)
                .MaxAsync(x => x.TrackNumber, cancellationToken) ?? 0;
        }

        public async Task<Dictionary<string, Guid>> GetIdsByExternalIdsAsync(ContentSource source, IEnumerable<string> externalIds, CancellationToken cancellationToken = default)
        {
            var idList = externalIds.Distinct().ToList();
            return await _context.Songs
                .Where(x => x.Source == source && x.ExternalId != null && idList.Contains(x.ExternalId))
                .ToDictionaryAsync(x => x.ExternalId!, x => x.Id, cancellationToken);
        }

        public async Task<List<Song>> GetByAlbumIdAsync(Guid albumId, CancellationToken cancellationToken = default)
        {
            return await _context.Songs.Where(x => x.AlbumId == albumId).ToListAsync(cancellationToken);
        }

        public async Task<List<Song>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default)
        {
            var idList = ids.ToList();
            return await _context.Songs.Where(x => idList.Contains(x.Id)).ToListAsync(cancellationToken);
        }

        public async Task<List<AlbumSongDto>> GetAlbumSongsAsync(Guid albumId, CancellationToken cancellationToken = default)
        {
            var query = _context.Songs
                .Where(x => x.AlbumId == albumId)
                .OrderBy(x => x.TrackNumber)
                .ThenBy(x => x.Title);
            var results = await _mapper.ProjectTo<AlbumSongDto>(query).ToListAsync(cancellationToken);
            await FillArtistNamesAsync(results, cancellationToken);
            return results;
        }

        public async Task<List<AlbumSongDto>> GetSingleSongsAsync(string? keyword, int take, CancellationToken cancellationToken = default)
        {
            var query = _context.Songs.Where(x => x.AlbumId == null);
            if (!string.IsNullOrWhiteSpace(keyword))
            {
                query = query.Where(x => EF.Functions.ILike(x.Title, $"%{keyword.Trim()}%"));
            }

            query = query.OrderByDescending(x => x.DateCreated).Take(take);
            var results = await _mapper.ProjectTo<AlbumSongDto>(query).ToListAsync(cancellationToken);
            await FillArtistNamesAsync(results, cancellationToken);
            return results;
        }

        private async Task FillArtistNamesAsync(List<AlbumSongDto> songs, CancellationToken cancellationToken)
        {
            var namesBySong = await GetArtistNamesBySongAsync(songs.Select(x => x.Id).ToList(), cancellationToken);
            foreach (var song in songs)
            {
                song.ArtistNames = namesBySong.GetValueOrDefault(song.Id) ?? [];
            }
        }

        // Điền tên nghệ sĩ, thể loại, album cho các bài trong trang hiện tại bằng vài truy vấn phụ
        // (giống FillArtistNamesAndSongCountsAsync của AlbumRepository).
        private async Task FillListInfoAsync(List<SongInListDto> songs, CancellationToken cancellationToken)
        {
            if (songs.Count == 0)
            {
                return;
            }

            var namesBySong = await GetArtistNamesBySongAsync(songs.Select(x => x.Id).ToList(), cancellationToken);

            var genreIds = songs.Select(x => x.GenreId).Distinct().ToList();
            var genreNames = await _context.Genres
                .Where(x => genreIds.Contains(x.Id))
                .ToDictionaryAsync(x => x.Id, x => x.Name, cancellationToken);

            var albumIds = songs.Where(x => x.AlbumId != null).Select(x => x.AlbumId!.Value).Distinct().ToList();
            var albumTitles = await _context.Albums
                .Where(x => albumIds.Contains(x.Id))
                .ToDictionaryAsync(x => x.Id, x => x.Title, cancellationToken);

            foreach (var song in songs)
            {
                song.ArtistNames = namesBySong.GetValueOrDefault(song.Id) ?? [];
                song.GenreName = genreNames.GetValueOrDefault(song.GenreId) ?? string.Empty;
                song.AlbumTitle = song.AlbumId.HasValue ? albumTitles.GetValueOrDefault(song.AlbumId.Value) : null;
            }
        }

        // Entity không có navigation property nên nối SongArtists với Artists bằng một truy vấn riêng,
        // rồi gom tên nghệ sĩ theo từng bài (nghệ sĩ chính SortOrder = 0 đứng đầu).
        private async Task<Dictionary<Guid, List<string>>> GetArtistNamesBySongAsync(List<Guid> songIds, CancellationToken cancellationToken)
        {
            if (songIds.Count == 0)
            {
                return [];
            }

            var rows = await (from songArtist in _context.SongArtists
                              join artist in _context.Artists on songArtist.ArtistId equals artist.Id
                              where songIds.Contains(songArtist.SongId)
                              orderby songArtist.SortOrder
                              select new { songArtist.SongId, artist.Name })
                .ToListAsync(cancellationToken);

            return rows
                .GroupBy(x => x.SongId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Name).ToList());
        }
    }
}
