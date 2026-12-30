using System.ComponentModel.DataAnnotations;

namespace SoundSpace.Core.Models.Jamendo
{
    // Nhập các bài Jamendo đã chọn vào SoundSpace. Tag của Jamendo không khớp với bảng Genres
    // nên admin chọn một thể loại cho cả lần nhập (sửa riêng từng bài sau nếu cần).
    public class JamendoImportRequest
    {
        [MinLength(1, ErrorMessage = "Chưa chọn bài hát cần nhập.")]
        [MaxLength(50, ErrorMessage = "Mỗi lần nhập tối đa 50 bài.")]
        public List<string> TrackIds { get; set; } = [];

        public Guid GenreId { get; set; }

        public bool IsVisible { get; set; } = true;
    }
}
