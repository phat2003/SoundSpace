using SoundSpace.Core.Models.Jamendo;

namespace SoundSpace.Api.Services
{
    // Gọi Jamendo API v3.0 (https://developer.jamendo.com/v3.0) để tìm và lấy thông tin bài hát Creative Commons.
    public interface IJamendoService
    {
        // false = chưa điền JamendoSettings:ClientId.
        bool IsConfigured { get; }

        // Tìm bài theo từ khoá (tên bài, album, nghệ sĩ, tag) và / hoặc tag thể loại (ví dụ "rock+pop").
        // Không có từ khoá thì trả các bài phổ biến nhất. Ném JamendoException nếu Jamendo báo lỗi.
        Task<JamendoSearchResultDto> SearchTracksAsync(string? keyword, string? tags, int pageIndex, int pageSize, CancellationToken cancellationToken = default);

        // Lấy thông tin mới nhất của các bài theo id Jamendo (tối đa 200 id); id không tồn tại thì không có trong kết quả.
        Task<List<JamendoTrackDto>> GetTracksByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken cancellationToken = default);
    }

    // Lỗi khi gọi Jamendo (chưa cấu hình, mất mạng, Jamendo trả lỗi). Message là câu tiếng Việt trả thẳng cho client.
    public class JamendoException(string message, Exception? innerException = null) : Exception(message, innerException);
}
