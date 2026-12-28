using AutoMapper;
using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Catalog
{
    // Một dòng trong bảng bài hát ở trang quản trị: bỏ lời bài hát và thông tin file, thêm tên album / thể loại / nghệ sĩ.
    public class SongInListDto
    {
        public Guid Id { get; set; }
        public required string Title { get; set; }
        public required string Slug { get; set; }
        // 0 = tự upload, 1 = nhập từ Jamendo.
        public ContentSource Source { get; set; }
        public string? CoverImageUrl { get; set; }
        public int DurationSeconds { get; set; }
        public long PlayCount { get; set; }
        public bool IsVisible { get; set; }
        public DateTime? ReleaseDate { get; set; }
        public Guid? AlbumId { get; set; }
        public Guid GenreId { get; set; }
        // Entity không có navigation property nên repository điền 3 trường dưới sau khi truy vấn.
        public string? AlbumTitle { get; set; }
        public string GenreName { get; set; } = string.Empty;
        // Tên các nghệ sĩ trình bày, nghệ sĩ chính đứng đầu.
        public List<string> ArtistNames { get; set; } = [];
        public DateTime DateCreated { get; set; }
        public DateTime? DateModified { get; set; }

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<Song, SongInListDto>()
                    .ForMember(dest => dest.AlbumTitle, opt => opt.Ignore())
                    .ForMember(dest => dest.GenreName, opt => opt.Ignore())
                    .ForMember(dest => dest.ArtistNames, opt => opt.Ignore());
            }
        }
    }
}
