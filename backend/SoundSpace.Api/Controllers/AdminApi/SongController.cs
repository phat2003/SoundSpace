using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SoundSpace.Api.Extensions;
using SoundSpace.Api.Services;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.Models.Player;
using SoundSpace.Core.SeedWorks;
using SoundSpace.Core.SeedWorks.Constants;

namespace SoundSpace.Api.Controllers.AdminApi
{
    // CRUD bài hát cho trang quản trị (theo PostController của TeduBlog).
    // File MP3 upload trước qua POST api/admin/media/audio (nhận key), ảnh bìa qua POST api/admin/media/image?type=songs (nhận URL).
    // Bài nhập từ Jamendo (xem JamendoController) cũng sửa / ẩn / xoá được ở đây, nhưng không đổi được file nhạc.
    [Route("api/admin/song")]
    [ApiController]
    [Authorize(Roles = Roles.Admin)]
    public class SongController : ControllerBase
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IMapper _mapper;
        private readonly IFileStorageService _fileStorageService;

        public SongController(IUnitOfWork unitOfWork,
            IMapper mapper,
            IFileStorageService fileStorageService)
        {
            _unitOfWork = unitOfWork;
            _mapper = mapper;
            _fileStorageService = fileStorageService;
        }

        // genreId / artistId: chỉ lấy bài của thể loại / nghệ sĩ đó; source: 0 = tự upload, 1 = Jamendo;
        // status: visible (đang hiện) / hidden (đang ẩn). Bỏ trống = tất cả.
        [HttpGet("paging")]
        public async Task<ActionResult<PagedResult<SongInListDto>>> GetSongsPagingAsync(string? keyword, Guid? genreId, Guid? artistId, ContentSource? source, string? status, int pageIndex = 1, int pageSize = 20, CancellationToken cancellationToken = default)
        {
            pageIndex = Math.Max(pageIndex, 1);
            pageSize = Math.Clamp(pageSize, 1, 100);
            return Ok(await _unitOfWork.Songs.GetAllPagingAsync(keyword, genreId, artistId, source, status, pageIndex, pageSize, cancellationToken));
        }

        // Số liệu cho các thẻ đầu trang quản lý bài hát.
        [HttpGet("stats")]
        public async Task<ActionResult<SongStatsDto>> GetSongStatsAsync(CancellationToken cancellationToken)
        {
            return Ok(await _unitOfWork.Songs.GetStatsAsync(cancellationToken));
        }

        [HttpGet("{id:guid}")]
        public async Task<ActionResult<SongDto>> GetSongByIdAsync(Guid id, CancellationToken cancellationToken)
        {
            var song = await _unitOfWork.Songs.GetByIdAsync(id, cancellationToken);
            if (song == null)
            {
                return NotFound(new[] { "Không tìm thấy bài hát." });
            }

            return Ok(await ToDtoAsync(song, cancellationToken));
        }

        // Link nghe thử file nhạc của bài tự upload trong form sửa. Khác api/song/{id}/stream ở chỗ bài đang ẩn cũng nghe được.
        // Bài Jamendo không cần gọi: SongDto đã có sẵn ExternalAudioUrl.
        [HttpGet("{id:guid}/stream")]
        public async Task<ActionResult<AudioStreamDto>> GetSongStreamUrlAsync(Guid id, CancellationToken cancellationToken)
        {
            var song = await _unitOfWork.Songs.GetByIdAsync(id, cancellationToken);
            if (song?.AudioFilePath == null)
            {
                return NotFound(new[] { "Bài hát không có file nhạc trên R2." });
            }

            return Ok(await _fileStorageService.GetAudioUrlAsync(song.AudioFilePath));
        }

        [HttpPost]
        public async Task<ActionResult<SongDto>> CreateSongAsync([FromBody] CreateUpdateSongRequest request, CancellationToken cancellationToken)
        {
            Normalize(request);
            var error = await ValidateAsync(request, null, cancellationToken);
            if (error != null)
            {
                return BadRequest(new[] { error });
            }

            // Bài tạo ở đây luôn là bài tự upload nên bắt buộc có file nhạc đã nằm trên R2.
            if (request.AudioFilePath == null)
            {
                return BadRequest(new[] { "Vui lòng upload file nhạc." });
            }
            var audioFileSize = await _fileStorageService.GetAudioFileSizeAsync(request.AudioFilePath, cancellationToken);
            if (audioFileSize == null)
            {
                return BadRequest(new[] { "Không tìm thấy file nhạc trên R2, vui lòng upload lại." });
            }

            var song = _mapper.Map<Song>(request);
            // Tự tạo Id trước để gắn nghệ sĩ (SongArtists) trong cùng một lần lưu.
            song.Id = Guid.NewGuid();
            song.Source = ContentSource.Local;
            song.AudioFilePath = request.AudioFilePath;
            song.AudioFileSize = audioFileSize.Value;
            song.DurationSeconds = request.DurationSeconds;
            song.CreatedBy = User.GetUserId();
            if (song.AlbumId.HasValue)
            {
                // Thêm vào cuối album.
                song.TrackNumber = await _unitOfWork.Songs.GetMaxTrackNumberAsync(song.AlbumId.Value, cancellationToken) + 1;
            }

            _unitOfWork.Songs.Add(song);
            _unitOfWork.Songs.AddArtists(song.Id, request.ArtistIds);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return Ok(await ToDtoAsync(song, cancellationToken));
        }

        [HttpPut("{id:guid}")]
        public async Task<ActionResult<SongDto>> UpdateSongAsync(Guid id, [FromBody] CreateUpdateSongRequest request, CancellationToken cancellationToken)
        {
            var song = await _unitOfWork.Songs.GetByIdAsync(id, cancellationToken);
            if (song == null)
            {
                return NotFound(new[] { "Không tìm thấy bài hát." });
            }

            Normalize(request);
            var error = await ValidateAsync(request, id, cancellationToken);
            if (error != null)
            {
                return BadRequest(new[] { error });
            }

            // Ghi nhớ file cũ trước khi chép dữ liệu mới vào entity.
            var oldAudioFilePath = song.AudioFilePath;
            var oldCoverImageUrl = song.CoverImageUrl;
            var oldAlbumId = song.AlbumId;

            // Bài tự upload: đổi được file nhạc (gửi key mới). Bài Jamendo: giữ link stream và thời lượng của Jamendo.
            if (song.Source == ContentSource.Local)
            {
                if (request.AudioFilePath == null)
                {
                    return BadRequest(new[] { "Vui lòng upload file nhạc." });
                }
                if (request.AudioFilePath != oldAudioFilePath)
                {
                    var audioFileSize = await _fileStorageService.GetAudioFileSizeAsync(request.AudioFilePath, cancellationToken);
                    if (audioFileSize == null)
                    {
                        return BadRequest(new[] { "Không tìm thấy file nhạc trên R2, vui lòng upload lại." });
                    }
                    song.AudioFilePath = request.AudioFilePath;
                    song.AudioFileSize = audioFileSize.Value;
                }
                song.DurationSeconds = request.DurationSeconds;
            }

            _mapper.Map(request, song);
            // Đổi album: thêm vào cuối album mới; bỏ album: thành single.
            if (song.AlbumId != oldAlbumId)
            {
                song.TrackNumber = song.AlbumId.HasValue
                    ? await _unitOfWork.Songs.GetMaxTrackNumberAsync(song.AlbumId.Value, cancellationToken) + 1
                    : null;
            }
            await _unitOfWork.Songs.SetArtistsAsync(id, request.ArtistIds, cancellationToken);
            await _unitOfWork.CompleteAsync(cancellationToken);

            // File không còn dùng thì xoá trên R2 để không để lại file rác (ảnh Jamendo không nằm trên R2 nên tự bỏ qua).
            if (oldAudioFilePath != song.AudioFilePath)
            {
                await _fileStorageService.DeleteUnusedAudiosAsync([oldAudioFilePath]);
            }
            if (oldCoverImageUrl != song.CoverImageUrl)
            {
                await _fileStorageService.DeleteUnusedImagesAsync([oldCoverImageUrl]);
            }

            return Ok(await ToDtoAsync(song, cancellationToken));
        }

        // Ẩn / hiện nhiều bài một lần. Bài bị ẩn không phát được và người nghe không thấy.
        [HttpPut("visibility")]
        public async Task<IActionResult> UpdateSongsVisibilityAsync([FromBody] UpdateSongVisibilityRequest request, CancellationToken cancellationToken)
        {
            var ids = request.Ids.Distinct().ToList();
            var songs = await _unitOfWork.Songs.GetByIdsAsync(ids, cancellationToken);
            if (songs.Count != ids.Count)
            {
                return NotFound(new[] { "Có bài hát không tồn tại." });
            }

            foreach (var song in songs)
            {
                song.IsVisible = request.IsVisible;
            }
            await _unitOfWork.CompleteAsync(cancellationToken);

            return NoContent();
        }

        // Xoá nhiều bài một lần (?ids=...&ids=...). Nghệ sĩ của bài, bài trong playlist, yêu thích và lịch sử nghe
        // tự xoá theo (Cascade). Muốn giữ số liệu thì nên ẩn bài thay vì xoá.
        [HttpDelete]
        public async Task<IActionResult> DeleteSongsAsync([FromQuery] Guid[] ids, CancellationToken cancellationToken)
        {
            if (ids.Length == 0)
            {
                return BadRequest(new[] { "Chưa chọn bài hát cần xoá." });
            }

            var songs = await _unitOfWork.Songs.GetByIdsAsync(ids.Distinct(), cancellationToken);
            if (songs.Count != ids.Distinct().Count())
            {
                return NotFound(new[] { "Không tìm thấy bài hát." });
            }

            _unitOfWork.Songs.RemoveRange(songs);
            await _unitOfWork.CompleteAsync(cancellationToken);

            await _fileStorageService.DeleteUnusedAudiosAsync(songs.Select(x => x.AudioFilePath));
            await _fileStorageService.DeleteUnusedImagesAsync(songs.Select(x => x.CoverImageUrl));

            return NoContent();
        }

        // Kiểm tra dữ liệu cần tra database. Trả về câu báo lỗi hoặc null nếu hợp lệ.
        private async Task<string?> ValidateAsync(CreateUpdateSongRequest request, Guid? songId, CancellationToken cancellationToken)
        {
            if (await _unitOfWork.Songs.IsSlugExistsAsync(request.Slug, songId, cancellationToken))
            {
                return "Slug đã được bài hát khác dùng.";
            }
            if (await _unitOfWork.Genres.GetByIdAsync(request.GenreId, cancellationToken) == null)
            {
                return "Thể loại không tồn tại.";
            }
            if (request.AlbumId.HasValue && await _unitOfWork.Albums.GetByIdAsync(request.AlbumId.Value, cancellationToken) == null)
            {
                return "Album không tồn tại.";
            }
            if (request.ArtistIds.Distinct().Count() != request.ArtistIds.Count)
            {
                return "Danh sách nghệ sĩ bị trùng.";
            }
            if (await _unitOfWork.Artists.CountByIdsAsync(request.ArtistIds, cancellationToken) != request.ArtistIds.Count)
            {
                return "Có nghệ sĩ không tồn tại.";
            }
            return null;
        }

        // Bỏ khoảng trắng thừa; trường chữ để trống thì lưu null.
        private static void Normalize(CreateUpdateSongRequest request)
        {
            request.Title = request.Title.Trim();
            request.AudioFilePath = string.IsNullOrWhiteSpace(request.AudioFilePath) ? null : request.AudioFilePath.Trim();
            request.Lyrics = string.IsNullOrWhiteSpace(request.Lyrics) ? null : request.Lyrics.Trim();
        }

        private async Task<SongDto> ToDtoAsync(Song song, CancellationToken cancellationToken)
        {
            var dto = _mapper.Map<SongDto>(song);
            dto.ArtistIds = await _unitOfWork.Songs.GetArtistIdsAsync(song.Id, cancellationToken);
            return dto;
        }
    }
}
