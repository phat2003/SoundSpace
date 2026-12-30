using Microsoft.AspNetCore.Mvc;
using SoundSpace.Api.Services;
using SoundSpace.Core.Domain.Catalog;
using SoundSpace.Core.Models.Player;
using SoundSpace.Core.SeedWorks;

namespace SoundSpace.Api.Controllers
{
    // API bài hát cho người nghe. Không gắn [Authorize] vì khách chưa đăng nhập vẫn được nghe (link chia sẻ /song/:id).
    [Route("api/song")]
    [ApiController]
    public class SongController : ControllerBase
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IFileStorageService _fileStorageService;

        public SongController(IUnitOfWork unitOfWork, IFileStorageService fileStorageService)
        {
            _unitOfWork = unitOfWork;
            _fileStorageService = fileStorageService;
        }

        // Cấp link phát nhạc cho bài đang hiện.
        // Bài tự upload: file nằm trong bucket private nên cấp presigned URL có hạn. Bài Jamendo: trả link stream của Jamendo.
        [HttpGet("{id:guid}/stream")]
        public async Task<ActionResult<AudioStreamDto>> GetStreamUrlAsync(Guid id, CancellationToken cancellationToken)
        {
            var audio = await _unitOfWork.Songs.GetVisibleAudioSourceAsync(id, cancellationToken);
            if (audio == null)
            {
                return NotFound(new[] { "Không tìm thấy bài hát." });
            }

            if (audio.Source == ContentSource.Jamendo)
            {
                return audio.ExternalAudioUrl == null
                    ? NotFound(new[] { "Bài hát chưa có link phát." })
                    : Ok(new AudioStreamDto { Url = audio.ExternalAudioUrl });
            }

            return audio.AudioFilePath == null
                ? NotFound(new[] { "Bài hát chưa có file nhạc." })
                : Ok(await _fileStorageService.GetAudioUrlAsync(audio.AudioFilePath));
        }
    }
}
