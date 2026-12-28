namespace SoundSpace.Core.Models.Jamendo
{
    // Một trang kết quả tìm bài trên Jamendo. Jamendo không trả tổng số bài (tính tổng làm chậm API của họ)
    // nên chỉ báo còn trang sau hay không.
    public class JamendoSearchResultDto
    {
        public List<JamendoTrackDto> Results { get; set; } = [];
        public int PageIndex { get; set; }
        public int PageSize { get; set; }
        public bool HasMore { get; set; }
    }
}
