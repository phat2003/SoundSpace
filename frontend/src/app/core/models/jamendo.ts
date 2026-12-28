// Khớp với các DTO trong backend/SoundSpace.Core/Models/Jamendo.

/** Một bài trong kết quả tìm trên Jamendo. */
export interface JamendoTrack {
  id: string;
  name: string;
  durationSeconds: number;
  artistId: string;
  artistName: string;
  albumName: string | null;
  imageUrl: string | null;
  /** Link stream MP3, dùng để nghe thử. */
  audioUrl: string;
  /** Trang của bài trên Jamendo (ghi công). */
  shareUrl: string | null;
  licenseUrl: string | null;
  releaseDate: string | null;
  genres: string[];
  /** Id bài trong SoundSpace nếu đã nhập; null = chưa nhập. */
  importedSongId: string | null;
}

/** Jamendo không trả tổng số bài, chỉ biết còn trang sau hay không. */
export interface JamendoSearchResult {
  results: JamendoTrack[];
  pageIndex: number;
  pageSize: number;
  hasMore: boolean;
}

export interface JamendoImportRequest {
  trackIds: string[];
  genreId: string;
  isVisible: boolean;
}

export interface JamendoImportResult {
  importedSongIds: string[];
  /** Lý do các bài bị bỏ qua (đã nhập trước đó, không tìm thấy trên Jamendo). */
  skippedMessages: string[];
}
