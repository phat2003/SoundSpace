using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Player
{
    // Vài cột cần để cấp link phát nhạc của một bài: bài tự upload dùng AudioFilePath (key trên R2),
    // bài Jamendo dùng ExternalAudioUrl.
    public class SongAudioSourceDto
    {
        public ContentSource Source { get; set; }
        public string? AudioFilePath { get; set; }
        public string? ExternalAudioUrl { get; set; }
    }
}
