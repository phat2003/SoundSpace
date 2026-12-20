using AutoMapper;
using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Catalog
{
    // Đầy đủ thông tin album, dùng khi mở form sửa (GET theo id) và trả về sau khi thêm / sửa.
    public class AlbumDto
    {
        public Guid Id { get; set; }
        public required string Title { get; set; }
        public required string Slug { get; set; }
        // Nghệ sĩ chính của album.
        public Guid ArtistId { get; set; }
        // 0 = Single, 1 = EP, 2 = Album.
        public AlbumType Type { get; set; }
        public string? Description { get; set; }
        public string? CoverImageUrl { get; set; }
        public DateTime? ReleaseDate { get; set; }
        public bool IsActive { get; set; }
        public DateTime DateCreated { get; set; }
        public DateTime? DateModified { get; set; }

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<Album, AlbumDto>();
            }
        }
    }
}
