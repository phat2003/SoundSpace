using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SoundSpace.Api.Services;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models;
using SoundSpace.Core.Models.Catalog;
using SoundSpace.Core.SeedWorks;
using SoundSpace.Core.SeedWorks.Constants;

namespace SoundSpace.Api.Controllers.AdminApi
{
    // CRUD album cho trang quản trị (theo PostCategoryController của TeduBlog), kèm gán nghệ sĩ chính và bài hát.
    // Ảnh bìa upload trước qua POST api/admin/media/image?type=albums rồi gửi URL vào đây.
    [Route("api/admin/album")]
    [ApiController]
    [Authorize(Roles = Roles.Admin)]
    public class AlbumController : ControllerBase
    {
        // Số bài single tối đa trả về mỗi lần tìm để chọn thêm vào album.
        private const int MaxSingleSongs = 50;

        private readonly IUnitOfWork _unitOfWork;
        private readonly IMapper _mapper;
        private readonly IFileStorageService _fileStorageService;

        public AlbumController(IUnitOfWork unitOfWork,
            IMapper mapper,
            IFileStorageService fileStorageService)
        {
            _unitOfWork = unitOfWork;
            _mapper = mapper;
            _fileStorageService = fileStorageService;
        }

        // artistId: chỉ lấy album của nghệ sĩ đó; type: 0 = Single, 1 = EP, 2 = Album;
        // status: active (đang hiển thị) / hidden (đang ẩn) / empty (chưa có bài). Bỏ trống = tất cả.
        [HttpGet("paging")]
        public async Task<ActionResult<PagedResult<AlbumInListDto>>> GetAlbumsPagingAsync(string? keyword, Guid? artistId, AlbumType? type, string? status, int pageIndex = 1, int pageSize = 20, CancellationToken cancellationToken = default)
        {
            pageIndex = Math.Max(pageIndex, 1);
            pageSize = Math.Clamp(pageSize, 1, 100);
            return Ok(await _unitOfWork.Albums.GetAllPagingAsync(keyword, artistId, type, status, pageIndex, pageSize, cancellationToken));
        }

        // Toàn bộ album (không phân trang), dùng cho ô chọn album ở form bài hát.
        [HttpGet]
        public async Task<ActionResult<List<AlbumInListDto>>> GetAlbumsAsync(CancellationToken cancellationToken)
        {
            return Ok(await _unitOfWork.Albums.GetAllOrderedAsync(cancellationToken));
        }

        // Số liệu cho các thẻ đầu trang quản lý album.
        [HttpGet("stats")]
        public async Task<ActionResult<AlbumStatsDto>> GetAlbumStatsAsync(CancellationToken cancellationToken)
        {
            return Ok(await _unitOfWork.Albums.GetStatsAsync(cancellationToken));
        }

        [HttpGet("{id:guid}")]
        public async Task<ActionResult<AlbumDto>> GetAlbumByIdAsync(Guid id, CancellationToken cancellationToken)
        {
            var album = await _unitOfWork.Albums.GetByIdAsync(id, cancellationToken);
            if (album == null)
            {
                return NotFound(new[] { "Không tìm thấy album." });
            }

            return Ok(_mapper.Map<AlbumDto>(album));
        }

        [HttpPost]
        public async Task<ActionResult<AlbumDto>> CreateAlbumAsync([FromBody] CreateUpdateAlbumRequest request, CancellationToken cancellationToken)
        {
            Normalize(request);
            var error = await ValidateAsync(request, null, cancellationToken);
            if (error != null)
            {
                return BadRequest(new[] { error });
            }

            var album = _mapper.Map<Album>(request);
            _unitOfWork.Albums.Add(album);
            await _unitOfWork.CompleteAsync(cancellationToken);

            return Ok(_mapper.Map<AlbumDto>(album));
        }

        [HttpPut("{id:guid}")]
        public async Task<ActionResult<AlbumDto>> UpdateAlbumAsync(Guid id, [FromBody] CreateUpdateAlbumRequest request, CancellationToken cancellationToken)
        {
            var album = await _unitOfWork.Albums.GetByIdAsync(id, cancellationToken);
            if (album == null)
            {
                return NotFound(new[] { "Không tìm thấy album." });
            }

            Normalize(request);
            var error = await ValidateAsync(request, id, cancellationToken);
            if (error != null)
            {
                return BadRequest(new[] { error });
            }

            // Ghi nhớ ảnh bìa cũ trước khi chép dữ liệu mới vào entity.
            var oldCoverImageUrl = album.CoverImageUrl;
            _mapper.Map(request, album);
            await _unitOfWork.CompleteAsync(cancellationToken);

            // Ảnh bìa đã đổi hoặc bị bỏ thì xoá trên R2 để không để lại file rác.
            if (oldCoverImageUrl != album.CoverImageUrl)
            {
                await _fileStorageService.DeleteUnusedImagesAsync([oldCoverImageUrl]);
            }

            return Ok(_mapper.Map<AlbumDto>(album));
        }

        // Xoá nhiều album một lần (?ids=...&ids=...). Bài hát của album không bị xoá mà trở thành single;
        // danh sách "album đã lưu" của người nghe tự xoá theo (Cascade).
        [HttpDelete]
        public async Task<IActionResult> DeleteAlbumsAsync([FromQuery] Guid[] ids, CancellationToken cancellationToken)
        {
            if (ids.Length == 0)
            {
                return BadRequest(new[] { "Chưa chọn album cần xoá." });
            }

            var albums = new List<Album>();
            foreach (var id in ids.Distinct())
            {
                var album = await _unitOfWork.Albums.GetByIdAsync(id, cancellationToken);
                if (album == null)
                {
                    return NotFound(new[] { "Không tìm thấy album." });
                }

                // Database tự đặt AlbumId = null khi xoá album (SetNull) nhưng không xoá TrackNumber,
                // nên tự gỡ bài khỏi album ở đây để bài single không còn số thứ tự cũ.
                var songs = await _unitOfWork.Songs.GetByAlbumIdAsync(id, cancellationToken);
                foreach (var song in songs)
                {
                    song.AlbumId = null;
                    song.TrackNumber = null;
                }
                albums.Add(album);
            }

            _unitOfWork.Albums.RemoveRange(albums);
            await _unitOfWork.CompleteAsync(cancellationToken);

            await _fileStorageService.DeleteUnusedImagesAsync(albums.Select(x => x.CoverImageUrl));

            return NoContent();
        }

        // Danh sách bài hát của album theo thứ tự bài.
        [HttpGet("{id:guid}/songs")]
        public async Task<ActionResult<List<AlbumSongDto>>> GetAlbumSongsAsync(Guid id, CancellationToken cancellationToken)
        {
            var album = await _unitOfWork.Albums.GetByIdAsync(id, cancellationToken);
            if (album == null)
            {
                return NotFound(new[] { "Không tìm thấy album." });
            }

            return Ok(await _unitOfWork.Songs.GetAlbumSongsAsync(id, cancellationToken));
        }

        // Gán lại toàn bộ bài hát của album theo đúng thứ tự trong songIds (TrackNumber = vị trí + 1).
        // Chỉ nhận bài single hoặc bài đang thuộc chính album này; bài đang thuộc album khác phải gỡ khỏi album đó trước.
        [HttpPut("{id:guid}/songs")]
        public async Task<ActionResult<List<AlbumSongDto>>> UpdateAlbumSongsAsync(Guid id, [FromBody] UpdateAlbumSongsRequest request, CancellationToken cancellationToken)
        {
            var album = await _unitOfWork.Albums.GetByIdAsync(id, cancellationToken);
            if (album == null)
            {
                return NotFound(new[] { "Không tìm thấy album." });
            }
            if (request.SongIds.Distinct().Count() != request.SongIds.Count)
            {
                return BadRequest(new[] { "Danh sách bài hát bị trùng." });
            }

            var newSongs = await _unitOfWork.Songs.GetByIdsAsync(request.SongIds, cancellationToken);
            if (newSongs.Count != request.SongIds.Count)
            {
                return BadRequest(new[] { "Có bài hát không tồn tại." });
            }
            var songInOtherAlbum = newSongs.FirstOrDefault(x => x.AlbumId != null && x.AlbumId != id);
            if (songInOtherAlbum != null)
            {
                return BadRequest(new[] { $"Bài hát \"{songInOtherAlbum.Title}\" đang thuộc album khác, hãy gỡ bài khỏi album đó trước." });
            }

            // Bài đang thuộc album nhưng không còn trong danh sách mới → trở thành single.
            var currentSongs = await _unitOfWork.Songs.GetByAlbumIdAsync(id, cancellationToken);
            foreach (var song in currentSongs.Where(x => !request.SongIds.Contains(x.Id)))
            {
                song.AlbumId = null;
                song.TrackNumber = null;
            }

            // Đánh lại số thứ tự theo vị trí trong danh sách gửi lên.
            var songsById = newSongs.ToDictionary(x => x.Id);
            for (var index = 0; index < request.SongIds.Count; index++)
            {
                var song = songsById[request.SongIds[index]];
                song.AlbumId = id;
                song.TrackNumber = index + 1;
            }

            await _unitOfWork.CompleteAsync(cancellationToken);

            return Ok(await _unitOfWork.Songs.GetAlbumSongsAsync(id, cancellationToken));
        }

        // Bài single (chưa thuộc album nào) để chọn thêm vào album, tìm theo tên bài, bài mới thêm hiện trước.
        [HttpGet("single-songs")]
        public async Task<ActionResult<List<AlbumSongDto>>> GetSingleSongsAsync(string? keyword, CancellationToken cancellationToken)
        {
            return Ok(await _unitOfWork.Songs.GetSingleSongsAsync(keyword, MaxSingleSongs, cancellationToken));
        }

        // Kiểm tra dữ liệu cần tra database: slug trùng, nghệ sĩ không tồn tại. Trả về câu báo lỗi hoặc null nếu hợp lệ.
        private async Task<string?> ValidateAsync(CreateUpdateAlbumRequest request, Guid? albumId, CancellationToken cancellationToken)
        {
            if (await _unitOfWork.Albums.IsSlugExistsAsync(request.Slug, albumId, cancellationToken))
            {
                return "Slug đã được album khác dùng.";
            }
            if (await _unitOfWork.Artists.GetByIdAsync(request.ArtistId, cancellationToken) == null)
            {
                return "Nghệ sĩ không tồn tại.";
            }
            return null;
        }

        // Bỏ khoảng trắng thừa; mô tả để trống thì lưu null.
        private static void Normalize(CreateUpdateAlbumRequest request)
        {
            request.Title = request.Title.Trim();
            request.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        }
    }
}
