using AutoMapper;
using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Catalog
{
    // Một bài hát trong danh sách bài của album (hoặc danh sách single để chọn thêm vào album):
    // chỉ lấy vài cột cần hiển thị, không lấy lời bài hát hay key file nhạc.
    public class AlbumSongDto
    {
        public Guid Id { get; set; }
        public required string Title { get; set; }
        // Thứ tự trong album; null = single chưa thuộc album nào.
        public int? TrackNumber { get; set; }
        public int DurationSeconds { get; set; }
        public string? CoverImageUrl { get; set; }
        public bool IsVisible { get; set; }
        // Tên các nghệ sĩ trình bày, nghệ sĩ chính đứng đầu. Repository điền sau khi truy vấn.
        public List<string> ArtistNames { get; set; } = [];

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<Song, AlbumSongDto>()
                    .ForMember(dest => dest.ArtistNames, opt => opt.Ignore());
            }
        }
    }
}
