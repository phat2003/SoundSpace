using SoundSpace.Core.Models.Player;

namespace SoundSpace.Api.Services
{
    public interface IFileStorageService
    {
        // Upload file nhạc vào bucket private, trả về key để lưu vào Song.AudioFilePath.
        Task<string> UploadAudioAsync(Stream content, string fileName, CancellationToken cancellationToken = default);

        // Upload ảnh vào thư mục folder (xem ImageFolders) của bucket ảnh, trả về URL công khai để lưu vào các cột ...Url.
        Task<string> UploadImageAsync(Stream content, string fileName, string folder, CancellationToken cancellationToken = default);

        // Cấp presigned URL (link tạm thời, hết hạn sau AudioUrlExpireInMinutes) để nghe file nhạc trong bucket private.
        Task<AudioStreamDto> GetAudioUrlAsync(string key);

        // Dung lượng (byte) của file nhạc trên R2; null nếu key không tồn tại (chưa upload hoặc đã bị xoá).
        Task<long?> GetAudioFileSizeAsync(string key, CancellationToken cancellationToken = default);

        Task DeleteAudioAsync(string key, CancellationToken cancellationToken = default);

        // Dọn các file nhạc không còn dùng sau khi database đã lưu xong (đổi file, xoá bài). Giống DeleteUnusedImagesAsync.
        Task DeleteUnusedAudiosAsync(IEnumerable<string?> keys);

        // Trả về false nếu URL không thuộc bucket ảnh (ví dụ link ảnh bên ngoài) nên không có gì để xoá.
        Task<bool> DeleteImageAsync(string imageUrl, CancellationToken cancellationToken = default);

        // Dọn các ảnh không còn dùng sau khi database đã lưu xong (đổi ảnh, xoá bản ghi).
        // Bỏ qua null; lỗi chỉ ghi log, không ném ra ngoài vì dữ liệu chính đã lưu thành công.
        Task DeleteUnusedImagesAsync(IEnumerable<string?> imageUrls);
    }
}
