/**
 * Đọc thời lượng (giây, làm tròn, ít nhất là 1) của file nhạc bằng trình duyệt, không cần tải lên máy chủ.
 * Trả về null nếu trình duyệt không đọc được (file hỏng, đổi đuôi thành .mp3...).
 */
export const readAudioDuration = (url: string): Promise<number | null> =>
  new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () =>
      resolve(Number.isFinite(audio.duration) ? Math.max(1, Math.round(audio.duration)) : null);
    audio.onerror = () => resolve(null);
    audio.src = url;
  });
