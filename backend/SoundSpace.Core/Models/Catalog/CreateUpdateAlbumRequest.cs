using AutoMapper;
using SoundSpace.Core.Domain.Catalog;
using System.ComponentModel.DataAnnotations;

namespace SoundSpace.Core.Models.Catalog
{
    // Dữ liệu gửi lên khi thêm / sửa album (dùng chung cho cả hai như TeduBlog).
    // Danh sách bài hát của album gán riêng qua PUT api/admin/album/{id}/songs.
    public class CreateUpdateAlbumRequest
    {
        [Required(ErrorMessage = "Vui lòng nhập tên album.")]
        [MaxLength(250, ErrorMessage = "Tên album tối đa 250 ký tự.")]
        public required string Title { get; set; }

        // Slug dùng trên đường dẫn, ví dụ "m-tp-m-tp": chỉ chữ thường không dấu, số và dấu "-".
        [Required(ErrorMessage = "Vui lòng nhập slug.")]
        [MaxLength(250, ErrorMessage = "Slug tối đa 250 ký tự.")]
        [RegularExpression("^[a-z0-9]+(-[a-z0-9]+)*$", ErrorMessage = "Slug chỉ gồm chữ thường không dấu, số và dấu \"-\" (ví dụ: m-tp-m-tp).")]
        public required string Slug { get; set; }

        // Nghệ sĩ chính (lấy id từ GET api/admin/artist). [Required] không chặn được Guid rỗng
        // nên controller tự kiểm tra nghệ sĩ có tồn tại hay không.
        public Guid ArtistId { get; set; }

        // 0 = Single, 1 = EP, 2 = Album; số khác bị từ chối.
        [EnumDataType(typeof(AlbumType), ErrorMessage = "Loại album không hợp lệ.")]
        public AlbumType Type { get; set; } = AlbumType.Album;

        [MaxLength(2000, ErrorMessage = "Mô tả tối đa 2000 ký tự.")]
        public string? Description { get; set; }

        // URL ảnh nhận được sau khi upload qua POST api/admin/media/image?type=albums.
        [MaxLength(500, ErrorMessage = "URL ảnh bìa tối đa 500 ký tự.")]
        [Url(ErrorMessage = "URL ảnh bìa không hợp lệ.")]
        public string? CoverImageUrl { get; set; }

        public DateTime? ReleaseDate { get; set; }

        public bool IsActive { get; set; } = true;

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<CreateUpdateAlbumRequest, Album>();
            }
        }
    }
}
