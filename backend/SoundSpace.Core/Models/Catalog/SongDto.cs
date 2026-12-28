using AutoMapper;
using SoundSpace.Core.Domain.Catalog;

namespace SoundSpace.Core.Models.Catalog
{
    // Thông tin bài hát đầy đủ cho form sửa ở trang quản trị. Trả về khi lấy theo id, thêm, sửa.
    public class SongDto
    {
        public Guid Id { get; set; }
        public required string Title { get; set; }
        public required string Slug { get; set; }
        public Guid? AlbumId { get; set; }
        public int? TrackNumber { get; set; }
        public Guid GenreId { get; set; }
        // Id các nghệ sĩ theo thứ tự hiển thị (phần tử đầu là nghệ sĩ chính). Controller điền sau khi map.
        public List<Guid> ArtistIds { get; set; } = [];
        public ContentSource Source { get; set; }
        // Bài tự upload: key file trên R2 và dung lượng. Bài Jamendo: null / 0.
        public string? AudioFilePath { get; set; }
        public long AudioFileSize { get; set; }
        // Bài Jamendo: id bên Jamendo, link stream, trang của bài (để ghi công) và giấy phép.
        public string? ExternalId { get; set; }
        public string? ExternalAudioUrl { get; set; }
        public string? ExternalUrl { get; set; }
        public string? LicenseUrl { get; set; }
        public string? CoverImageUrl { get; set; }
        public int DurationSeconds { get; set; }
        public string? Lyrics { get; set; }
        public long PlayCount { get; set; }
        public bool IsVisible { get; set; }
        public DateTime? ReleaseDate { get; set; }
        public DateTime DateCreated { get; set; }
        public DateTime? DateModified { get; set; }

        public class AutoMapperProfiles : Profile
        {
            public AutoMapperProfiles()
            {
                CreateMap<Song, SongDto>()
                    .ForMember(dest => dest.ArtistIds, opt => opt.Ignore());
            }
        }
    }
}
