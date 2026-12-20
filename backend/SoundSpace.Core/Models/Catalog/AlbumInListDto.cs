using AutoMapper;
using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Catalog
{
    // Một dòng trong bảng album ở trang quản trị: bỏ mô tả (dài tới 2000 ký tự), thêm tên nghệ sĩ và số bài hát.
    public class AlbumInListDto
    {
        public Guid Id { get; set; }
        public required string Title { get; set; }
        public required string Slug { get; set; }
        public Guid ArtistId { get; set; }
        // Tên + ảnh nghệ sĩ chính. Entity không có navigation property nên repository điền sau khi truy vấn.
        public string ArtistName { get; set; } = string.Empty;
        public string? ArtistAvatarUrl { get; set; }
        // 0 = Single, 1 = EP, 2 = Album.
        public AlbumType Type { get; set; }
        public string? CoverImageUrl { get; set; }
        public DateTime? ReleaseDate { get; set; }
        public bool IsActive { get; set; }
        // Số bài hát đang thuộc album, repository điền sau khi truy vấn.
        public int SongCount { get; set; }
        public DateTime DateCreated { get; set; }
        public DateTime? DateModified { get; set; }

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<Album, AlbumInListDto>()
                    .ForMember(dest => dest.ArtistName, opt => opt.Ignore())
                    .ForMember(dest => dest.ArtistAvatarUrl, opt => opt.Ignore())
                    .ForMember(dest => dest.SongCount, opt => opt.Ignore());
            }
        }
    }
}
