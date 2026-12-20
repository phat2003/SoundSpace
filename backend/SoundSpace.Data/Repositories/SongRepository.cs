using AutoMapper;
using Microsoft.EntityFrameworkCore;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.IRepositories;
using SoundSpace.Core.Models.Catalog;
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

        public async Task<string?> GetVisibleAudioFilePathAsync(Guid id)
        {
            // Chỉ lấy đúng cột cần dùng, không tải cả bài hát.
            return await _context.Songs
                .Where(x => x.Id == id && x.IsVisible)
                .Select(x => x.AudioFilePath)
                .FirstOrDefaultAsync();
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

        // Entity không có navigation property nên nối SongArtists với Artists bằng một truy vấn riêng
        // cho các bài trong kết quả, rồi gom tên nghệ sĩ theo từng bài (nghệ sĩ chính SortOrder = 0 đứng đầu).
        private async Task FillArtistNamesAsync(List<AlbumSongDto> songs, CancellationToken cancellationToken)
        {
            if (songs.Count == 0)
            {
                return;
            }

            var songIds = songs.Select(x => x.Id).ToList();
            var rows = await (from songArtist in _context.SongArtists
                              join artist in _context.Artists on songArtist.ArtistId equals artist.Id
                              where songIds.Contains(songArtist.SongId)
                              orderby songArtist.SortOrder
                              select new { songArtist.SongId, artist.Name })
                .ToListAsync(cancellationToken);

            var namesBySong = rows
                .GroupBy(x => x.SongId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Name).ToList());

            foreach (var song in songs)
            {
                song.ArtistNames = namesBySong.GetValueOrDefault(song.Id) ?? [];
            }
        }
    }
}
