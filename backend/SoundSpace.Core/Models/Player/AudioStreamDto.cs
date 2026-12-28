namespace SoundSpace.Core.Models.Player
{
    // Link phát nhạc: presigned URL của R2 (có hạn, hết hạn thì player gọi API lấy link mới)
    // hoặc link stream của Jamendo (không hết hạn, ExpiresAt = null).
    public class AudioStreamDto
    {
        public required string Url { get; set; }
        public DateTime? ExpiresAt { get; set; }
    }
}
