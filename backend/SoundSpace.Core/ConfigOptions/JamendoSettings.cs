namespace SoundSpace.Core.ConfigOptions
{
    // Đọc từ mục "JamendoSettings" trong appsettings. ClientId lấy ở https://devportal.jamendo.com (tạo một "application").
    public class JamendoSettings
    {
        // Địa chỉ gốc của Jamendo API v3.0 (phải có dấu "/" ở cuối).
        public string BaseUrl { get; set; } = "https://api.jamendo.com/v3.0/";

        // Bỏ trống = chưa bật Jamendo, các API Jamendo trả lỗi 400 thay vì làm hỏng lúc khởi động.
        public string? ClientId { get; set; }

        // Định dạng link stream: mp31 (96 kbps, mặc định của Jamendo) hoặc mp32 (VBR, chất lượng tốt hơn).
        public string AudioFormat { get; set; } = "mp32";
    }
}
