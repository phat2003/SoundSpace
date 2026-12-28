using AutoMapper;
using SoundSpace.Core.Domain.Catalog;
using System.ComponentModel.DataAnnotations;

namespace SoundSpace.Core.Models.Catalog
{
    // Dữ liệu gửi lên khi thêm / sửa bài hát (dùng chung cho cả hai như TeduBlog).
    // File nhạc upload trước qua POST api/admin/media/audio (nhận key), ảnh bìa qua POST api/admin/media/image?type=songs (nhận URL).
    public class CreateUpdateSongRequest
    {
        [Required(ErrorMessage = "Vui lòng nhập tên bài hát.")]
        [MaxLength(250, ErrorMessage = "Tên bài hát tối đa 250 ký tự.")]
        public required string Title { get; set; }

        // Slug dùng trên đường dẫn, ví dụ "chung-ta-cua-hien-tai": chỉ chữ thường không dấu, số và dấu "-".
        [Required(ErrorMessage = "Vui lòng nhập slug.")]
        [MaxLength(250, ErrorMessage = "Slug tối đa 250 ký tự.")]
        [RegularExpression("^[a-z0-9]+(-[a-z0-9]+)*$", ErrorMessage = "Slug chỉ gồm chữ thường không dấu, số và dấu \"-\" (ví dụ: chung-ta-cua-hien-tai).")]
        public required string Slug { get; set; }

        // Thể loại (đúng một). [Required] không chặn được Guid rỗng nên controller tự kiểm tra có tồn tại không.
        public Guid GenreId { get; set; }

        // Null = single. Bài được thêm vào cuối album; đổi thứ tự bài qua PUT api/admin/album/{id}/songs.
        public Guid? AlbumId { get; set; }

        // Nghệ sĩ trình bày theo thứ tự hiển thị, phần tử đầu là nghệ sĩ chính.
        [MinLength(1, ErrorMessage = "Vui lòng chọn ít nhất một nghệ sĩ.")]
        [MaxLength(10, ErrorMessage = "Một bài hát tối đa 10 nghệ sĩ.")]
        public List<Guid> ArtistIds { get; set; } = [];

        // Key file nhạc nhận được sau khi upload. Bắt buộc với bài tự upload; bài Jamendo bỏ qua trường này.
        [MaxLength(500, ErrorMessage = "Key file nhạc tối đa 500 ký tự.")]
        public string? AudioFilePath { get; set; }

        // Thời lượng (giây). Frontend đọc từ file MP3 trước khi gửi. Bài Jamendo giữ thời lượng lấy từ Jamendo.
        [Range(1, 86400, ErrorMessage = "Thời lượng bài hát không hợp lệ.")]
        public int DurationSeconds { get; set; }

        [MaxLength(500, ErrorMessage = "URL ảnh bìa tối đa 500 ký tự.")]
        [Url(ErrorMessage = "URL ảnh bìa không hợp lệ.")]
        public string? CoverImageUrl { get; set; }

        [MaxLength(10000, ErrorMessage = "Lời bài hát tối đa 10000 ký tự.")]
        public string? Lyrics { get; set; }

        public DateTime? ReleaseDate { get; set; }

        public bool IsVisible { get; set; } = true;

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                // File nhạc, thời lượng và số thứ tự trong album phụ thuộc nguồn bài / album nên controller tự gán.
                CreateMap<CreateUpdateSongRequest, Song>()
                    .ForMember(dest => dest.AudioFilePath, opt => opt.Ignore())
                    .ForMember(dest => dest.DurationSeconds, opt => opt.Ignore())
                    .ForMember(dest => dest.TrackNumber, opt => opt.Ignore());
            }
        }
    }
}
