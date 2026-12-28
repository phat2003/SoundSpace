using System.ComponentModel.DataAnnotations;

namespace SoundSpace.Core.Models.Catalog
{
    // Ẩn / hiện nhiều bài hát một lần (nút ẩn / hiện nhanh trên bảng bài hát).
    public class UpdateSongVisibilityRequest
    {
        [MinLength(1, ErrorMessage = "Chưa chọn bài hát.")]
        public List<Guid> Ids { get; set; } = [];

        public bool IsVisible { get; set; }
    }
}
