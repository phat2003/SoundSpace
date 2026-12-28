namespace SoundSpace.Core.Models.Jamendo
{
    // Kết quả một lần nhập: id các bài đã tạo trong SoundSpace và lý do các bài bị bỏ qua.
    public class JamendoImportResultDto
    {
        public List<Guid> ImportedSongIds { get; set; } = [];
        public List<string> SkippedMessages { get; set; } = [];
    }
}
