using Microsoft.Extensions.Options;
using SoundSpace.Core.ConfigOptions;
using SoundSpace.Core.Models.Jamendo;
using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace SoundSpace.Api.Services
{
    // Gọi Jamendo API bằng HttpClient (đăng ký AddHttpClient trong Program.cs, BaseAddress = JamendoSettings:BaseUrl).
    public class JamendoService : IJamendoService
    {
        // Jamendo cho tối đa 200 bài mỗi request.
        private const int MaxIdsPerRequest = 200;
        // Cỡ ảnh bìa (px) Jamendo trả về.
        private const int ImageSize = 300;

        private readonly HttpClient _httpClient;
        private readonly JamendoSettings _settings;
        private readonly ILogger<JamendoService> _logger;

        public JamendoService(HttpClient httpClient, IOptions<JamendoSettings> settings, ILogger<JamendoService> logger)
        {
            _httpClient = httpClient;
            _settings = settings.Value;
            _logger = logger;
        }

        public bool IsConfigured => !string.IsNullOrWhiteSpace(_settings.ClientId);

        public async Task<JamendoSearchResultDto> SearchTracksAsync(string? keyword, string? tags, int pageIndex, int pageSize, CancellationToken cancellationToken = default)
        {
            var parameters = new Dictionary<string, string>
            {
                ["limit"] = pageSize.ToString(CultureInfo.InvariantCulture),
                ["offset"] = ((pageIndex - 1) * pageSize).ToString(CultureInfo.InvariantCulture)
            };
            if (!string.IsNullOrWhiteSpace(keyword))
            {
                // search tìm trên tên bài, album, nghệ sĩ và tag; mặc định xếp theo độ liên quan.
                parameters["search"] = keyword.Trim();
            }
            else
            {
                parameters["order"] = "popularity_total";
            }
            if (!string.IsNullOrWhiteSpace(tags))
            {
                parameters["tags"] = tags.Trim();
            }

            var tracks = await GetTracksAsync(parameters, cancellationToken);
            return new JamendoSearchResultDto
            {
                Results = tracks,
                PageIndex = pageIndex,
                PageSize = pageSize,
                // Jamendo không trả tổng số bài; trang đủ pageSize bài thì coi như còn trang sau.
                HasMore = tracks.Count == pageSize
            };
        }

        public async Task<List<JamendoTrackDto>> GetTracksByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken cancellationToken = default)
        {
            if (ids.Count == 0)
            {
                return [];
            }
            if (ids.Count > MaxIdsPerRequest)
            {
                throw new ArgumentException($"Tối đa {MaxIdsPerRequest} id mỗi lần.", nameof(ids));
            }

            return await GetTracksAsync(new Dictionary<string, string>
            {
                // Nhiều id cách nhau bằng dấu cách.
                ["id"] = string.Join(' ', ids),
                ["limit"] = ids.Count.ToString(CultureInfo.InvariantCulture)
            }, cancellationToken);
        }

        // Gọi GET tracks/ với các tham số chung + tham số riêng, đổi kết quả sang JamendoTrackDto.
        private async Task<List<JamendoTrackDto>> GetTracksAsync(Dictionary<string, string> parameters, CancellationToken cancellationToken)
        {
            if (!IsConfigured)
            {
                throw new JamendoException("Chưa cấu hình Jamendo (JamendoSettings:ClientId trong appsettings).");
            }

            parameters["client_id"] = _settings.ClientId!;
            parameters["format"] = "json";
            parameters["audioformat"] = _settings.AudioFormat;
            parameters["imagesize"] = ImageSize.ToString(CultureInfo.InvariantCulture);
            // Lấy thêm tag thể loại.
            parameters["include"] = "musicinfo";
            // Mặc định Jamendo chỉ trả bài thuộc album; thêm "single" để có cả bài lẻ.
            parameters["type"] = "single albumtrack";

            var url = "tracks/?" + string.Join('&', parameters.Select(p => $"{p.Key}={Uri.EscapeDataString(p.Value)}"));

            JamendoResponse? response;
            try
            {
                response = await _httpClient.GetFromJsonAsync<JamendoResponse>(url, cancellationToken);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException
                                       && !cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning(ex, "Gọi Jamendo API thất bại");
                throw new JamendoException("Không kết nối được Jamendo, vui lòng thử lại sau.", ex);
            }

            if (response == null || response.Headers.Status != "success")
            {
                // Lỗi thường gặp: client_id sai (code 5), vượt giới hạn request.
                _logger.LogWarning("Jamendo trả lỗi {Code}: {Message}", response?.Headers.Code, response?.Headers.ErrorMessage);
                throw new JamendoException($"Jamendo báo lỗi: {response?.Headers.ErrorMessage ?? "không rõ nguyên nhân"}.");
            }

            return response.Results.Select(ToDto).ToList();
        }

        private static JamendoTrackDto ToDto(JamendoTrack track) => new()
        {
            Id = track.Id,
            Name = track.Name,
            DurationSeconds = track.Duration,
            ArtistId = track.ArtistId,
            ArtistName = track.ArtistName,
            AlbumName = string.IsNullOrEmpty(track.AlbumName) ? null : track.AlbumName,
            // Bài lẻ không có ảnh album nên dùng ảnh của bài.
            ImageUrl = NullIfEmpty(track.Image) ?? NullIfEmpty(track.AlbumImage),
            AudioUrl = track.Audio,
            ShareUrl = NullIfEmpty(track.ShareUrl),
            LicenseUrl = NullIfEmpty(track.LicenseCcUrl),
            // releasedate dạng "2021-05-12"; đọc theo UTC để lưu vào PostgreSQL không bị lệch ngày.
            ReleaseDate = DateTime.TryParseExact(track.ReleaseDate, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var releaseDate)
                ? releaseDate
                : null,
            Genres = track.MusicInfo?.Tags?.Genres ?? []
        };

        private static string? NullIfEmpty(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

        // Cấu trúc JSON Jamendo trả về (chỉ khai báo các trường dùng tới).
        private class JamendoResponse
        {
            [JsonPropertyName("headers")]
            public JamendoHeaders Headers { get; set; } = new();

            [JsonPropertyName("results")]
            public List<JamendoTrack> Results { get; set; } = [];
        }

        private class JamendoHeaders
        {
            [JsonPropertyName("status")]
            public string? Status { get; set; }

            [JsonPropertyName("code")]
            public int Code { get; set; }

            [JsonPropertyName("error_message")]
            public string? ErrorMessage { get; set; }
        }

        private class JamendoTrack
        {
            [JsonPropertyName("id")]
            public string Id { get; set; } = string.Empty;

            [JsonPropertyName("name")]
            public string Name { get; set; } = string.Empty;

            [JsonPropertyName("duration")]
            public int Duration { get; set; }

            [JsonPropertyName("artist_id")]
            public string ArtistId { get; set; } = string.Empty;

            [JsonPropertyName("artist_name")]
            public string ArtistName { get; set; } = string.Empty;

            [JsonPropertyName("album_name")]
            public string? AlbumName { get; set; }

            [JsonPropertyName("album_image")]
            public string? AlbumImage { get; set; }

            [JsonPropertyName("image")]
            public string? Image { get; set; }

            [JsonPropertyName("audio")]
            public string Audio { get; set; } = string.Empty;

            [JsonPropertyName("shareurl")]
            public string? ShareUrl { get; set; }

            [JsonPropertyName("license_ccurl")]
            public string? LicenseCcUrl { get; set; }

            [JsonPropertyName("releasedate")]
            public string? ReleaseDate { get; set; }

            [JsonPropertyName("musicinfo")]
            public JamendoMusicInfo? MusicInfo { get; set; }
        }

        private class JamendoMusicInfo
        {
            [JsonPropertyName("tags")]
            public JamendoTags? Tags { get; set; }
        }

        private class JamendoTags
        {
            [JsonPropertyName("genres")]
            public List<string>? Genres { get; set; }
        }
    }
}
