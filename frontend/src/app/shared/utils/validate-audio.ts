// Giống MediaSettings của backend (AllowAudioFileTypes, MaxAudioSizeInMB) để báo lỗi ngay, đỡ upload thừa.
export const AUDIO_EXTENSION = '.mp3';
export const MAX_AUDIO_SIZE_MB = 20;

/** Trả về thông báo lỗi, hoặc null nếu file hợp lệ. */
export const validateAudio = (file: File): string | null => {
  if (!file.name.toLowerCase().endsWith(AUDIO_EXTENSION)) {
    return 'Chỉ nhận file MP3.';
  }
  if (file.size > MAX_AUDIO_SIZE_MB * 1024 * 1024) {
    return `File nhạc tối đa ${MAX_AUDIO_SIZE_MB} MB.`;
  }
  return null;
};
