using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SoundSpace.Api.Extensions;
using SoundSpace.Api.Services;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models.Jamendo;
using SoundSpace.Core.SeedWorks;
using SoundSpace.Core.SeedWorks.Constants;

namespace SoundSpace.Api.Controllers.AdminApi
{
    // Nguồn nhạc dự phòng từ Jamendo (nhạc Creative Commons): admin tìm bài trên Jamendo rồi nhập vào SoundSpace.
    // Bài nhập vào là bản ghi Song bình thường (yêu thích, playlist, đếm lượt phát được) nhưng phát bằng link stream
    // của Jamendo, không chép file lên R2, vì điều khoản Jamendo không cho lưu lại nội dung của họ.
    [Route("api/admin/jamendo")]
    [ApiController]
    [Authorize(Roles = Roles.Admin)]
    public class JamendoController : ControllerBase
    {
        private const int MaxPageSize = 50;
        // Giới hạn độ dài cột trong database (Song.Title, Artist.Name, Slug).
        private const int MaxNameLength = 250;

        private readonly IUnitOfWork _unitOfWork;
        private readonly IJamendoService _jamendoService;

        public JamendoController(IUnitOfWork unitOfWork, IJamendoService jamendoService)
        {
            _unitOfWork = unitOfWork;
            _jamendoService = jamendoService;
        }

        // Tìm bài trên Jamendo. keyword: tên bài / album / nghệ sĩ; tags: tag thể loại tiếng Anh, nhiều tag nối bằng "+"
        // (ví dụ "rock+pop" = có cả hai). Bỏ trống cả hai = bài phổ biến nhất. Bài đã nhập có ImportedSongId.
        [HttpGet("tracks")]
        public async Task<ActionResult<JamendoSearchResultDto>> SearchTracksAsync(string? keyword, string? tags, int pageIndex = 1, int pageSize = 20, CancellationToken cancellationToken = default)
        {
            pageIndex = Math.Max(pageIndex, 1);
            pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

            JamendoSearchResultDto result;
            try
            {
                result = await _jamendoService.SearchTracksAsync(keyword, tags, pageIndex, pageSize, cancellationToken);
            }
            catch (JamendoException ex)
            {
                return BadRequest(new[] { ex.Message });
            }

            var importedIds = await _unitOfWork.Songs.GetIdsByExternalIdsAsync(
                ContentSource.Jamendo, result.Results.Select(x => x.Id), cancellationToken);
            foreach (var track in result.Results)
            {
                track.ImportedSongId = importedIds.TryGetValue(track.Id, out var songId) ? songId : null;
            }

            return Ok(result);
        }

        // Nhập các bài đã chọn. Thông tin bài lấy lại từ Jamendo (không tin dữ liệu client gửi lên).
        // Nghệ sĩ chưa có thì tạo mới (đánh dấu nguồn Jamendo); bài nhập vào là single, thuộc thể loại admin chọn.
        // Bài đã nhập trước đó hoặc không tìm thấy trên Jamendo thì bỏ qua, ghi lý do trong SkippedMessages.
        [HttpPost("import")]
        public async Task<ActionResult<JamendoImportResultDto>> ImportTracksAsync([FromBody] JamendoImportRequest request, CancellationToken cancellationToken)
        {
            var trackIds = request.TrackIds.Select(x => x.Trim()).Distinct().ToList();
            // Id track của Jamendo là số.
            if (trackIds.Any(id => id.Length == 0 || !id.All(char.IsAsciiDigit)))
            {
                return BadRequest(new[] { "Id bài Jamendo không hợp lệ." });
            }
            if (await _unitOfWork.Genres.GetByIdAsync(request.GenreId, cancellationToken) == null)
            {
                return BadRequest(new[] { "Thể loại không tồn tại." });
            }

            var result = new JamendoImportResultDto();

            // Bỏ qua bài đã nhập.
            var importedIds = await _unitOfWork.Songs.GetIdsByExternalIdsAsync(ContentSource.Jamendo, trackIds, cancellationToken);
            result.SkippedMessages.AddRange(importedIds.Keys.Select(id => $"Bài Jamendo {id} đã được nhập trước đó."));
            var newTrackIds = trackIds.Where(id => !importedIds.ContainsKey(id)).ToList();
            if (newTrackIds.Count == 0)
            {
                return Ok(result);
            }

            List<JamendoTrackDto> tracks;
            try
            {
                tracks = await _jamendoService.GetTracksByIdsAsync(newTrackIds, cancellationToken);
            }
            catch (JamendoException ex)
            {
                return BadRequest(new[] { ex.Message });
            }
            var foundIds = tracks.Select(x => x.Id).ToHashSet();
            result.SkippedMessages.AddRange(newTrackIds.Where(id => !foundIds.Contains(id))
                .Select(id => $"Không tìm thấy bài Jamendo {id}."));

            var artistIdByExternalId = await GetOrCreateArtistsAsync(tracks, cancellationToken);

            // Slug bài: theo tên bài; trùng (với database hoặc bài khác trong lần nhập này) thì thêm id Jamendo vào cuối.
            var baseSlugs = tracks.ToDictionary(x => x.Id, x => ToSlug(x.Name, "jamendo"));
            var usedSlugs = await _unitOfWork.Songs.GetExistingSlugsAsync(baseSlugs.Values, cancellationToken);
            var userId = User.GetUserId();

            foreach (var track in tracks)
            {
                var song = new Song
                {
                    Id = Guid.NewGuid(),
                    Title = Truncate(track.Name.Trim()),
                    Slug = await CreateUniqueSongSlugAsync(baseSlugs[track.Id], track.Id, usedSlugs, cancellationToken),
                    GenreId = request.GenreId,
                    Source = ContentSource.Jamendo,
                    ExternalId = track.Id,
                    ExternalAudioUrl = track.AudioUrl,
                    ExternalUrl = track.ShareUrl,
                    LicenseUrl = track.LicenseUrl,
                    // Ảnh nằm trên máy chủ Jamendo (không chép về R2), xoá bài thì không có gì để dọn.
                    CoverImageUrl = track.ImageUrl,
                    DurationSeconds = track.DurationSeconds,
                    ReleaseDate = track.ReleaseDate,
                    IsVisible = request.IsVisible,
                    CreatedBy = userId
                };
                _unitOfWork.Songs.Add(song);
                _unitOfWork.Songs.AddArtists(song.Id, [artistIdByExternalId[track.ArtistId]]);
                result.ImportedSongIds.Add(song.Id);
            }

            // Lưu nghệ sĩ mới + bài hát trong một lần.
            await _unitOfWork.CompleteAsync(cancellationToken);

            return Ok(result);
        }

        // Trả về id nghệ sĩ trong SoundSpace cho từng artist_id của Jamendo; nghệ sĩ chưa nhập thì tạo mới (chưa lưu).
        private async Task<Dictionary<string, Guid>> GetOrCreateArtistsAsync(List<JamendoTrackDto> tracks, CancellationToken cancellationToken)
        {
            var jamendoArtists = tracks
                .GroupBy(x => x.ArtistId)
                .Select(g => new { ExternalId = g.Key, Name = g.First().ArtistName.Trim() })
                .ToList();
            var artistIdByExternalId = await _unitOfWork.Artists.GetIdsByExternalIdsAsync(
                ContentSource.Jamendo, jamendoArtists.Select(x => x.ExternalId), cancellationToken);

            var newArtists = jamendoArtists.Where(x => !artistIdByExternalId.ContainsKey(x.ExternalId)).ToList();
            var baseSlugs = newArtists.ToDictionary(x => x.ExternalId, x => ToSlug(x.Name, "jamendo-artist"));
            var usedSlugs = await _unitOfWork.Artists.GetExistingSlugsAsync(baseSlugs.Values, cancellationToken);

            foreach (var jamendoArtist in newArtists)
            {
                var slug = baseSlugs[jamendoArtist.ExternalId];
                if (!usedSlugs.Add(slug))
                {
                    // Trùng tên với nghệ sĩ khác: thêm id Jamendo để phân biệt, không gộp nhầm vào nghệ sĩ đã có.
                    slug = WithSuffix(slug, jamendoArtist.ExternalId);
                    usedSlugs.Add(slug);
                }

                var artist = new Artist
                {
                    Id = Guid.NewGuid(),
                    Name = Truncate(jamendoArtist.Name),
                    Slug = slug,
                    Source = ContentSource.Jamendo,
                    ExternalId = jamendoArtist.ExternalId
                };
                _unitOfWork.Artists.Add(artist);
                artistIdByExternalId[jamendoArtist.ExternalId] = artist.Id;
            }

            return artistIdByExternalId;
        }

        // Slug của bài chưa ai dùng: thử slug gốc, trùng thì thêm id Jamendo (id là duy nhất nên gần như chắc chắn không trùng nữa).
        private async Task<string> CreateUniqueSongSlugAsync(string baseSlug, string externalId, HashSet<string> usedSlugs, CancellationToken cancellationToken)
        {
            if (usedSlugs.Add(baseSlug))
            {
                return baseSlug;
            }

            var slug = WithSuffix(baseSlug, externalId);
            if (!usedSlugs.Add(slug) || await _unitOfWork.Songs.IsSlugExistsAsync(slug, cancellationToken: cancellationToken))
            {
                // Trường hợp rất hiếm: admin đã tự đặt đúng slug này cho bài khác.
                slug = WithSuffix(baseSlug, Guid.NewGuid().ToString("N")[..8]);
                usedSlugs.Add(slug);
            }
            return slug;
        }

        // Tên toàn ký tự không phải Latin (tiếng Nhật, Hàn...) thì slug rỗng, dùng tiền tố thay thế.
        private static string ToSlug(string name, string fallback)
        {
            var slug = TextHelper.ToSlug(name);
            return slug.Length == 0 ? fallback : Truncate(slug).TrimEnd('-');
        }

        // Thêm "-<suffix>" vào cuối slug mà vẫn giữ trong giới hạn 250 ký tự.
        private static string WithSuffix(string slug, string suffix)
        {
            var maxBaseLength = MaxNameLength - suffix.Length - 1;
            return $"{(slug.Length > maxBaseLength ? slug[..maxBaseLength].TrimEnd('-') : slug)}-{suffix}";
        }

        private static string Truncate(string value) => value.Length > MaxNameLength ? value[..MaxNameLength] : value;
    }
}
