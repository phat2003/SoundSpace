// Khớp với các DTO bài hát trong backend/SoundSpace.Core/Models/Catalog.

/** ContentSource ở backend, gửi / nhận dạng số: 0 = tự tải lên (file trên R2), 1 = nhập từ Jamendo. */
export type ContentSource = 0 | 1;

export const JAMENDO_SOURCE: ContentSource = 1;

/** SongDto: đầy đủ thông tin, dùng cho form sửa. */
export interface Song {
  id: string;
  title: string;
  slug: string;
  albumId: string | null;
  trackNumber: number | null;
  genreId: string;
  /** Nghệ sĩ chính đứng đầu. */
  artistIds: string[];
  source: ContentSource;
  /** Key file trên R2; bài Jamendo là null. */
  audioFilePath: string | null;
  audioFileSize: number;
  externalId: string | null;
  externalAudioUrl: string | null;
  externalUrl: string | null;
  licenseUrl: string | null;
  coverImageUrl: string | null;
  durationSeconds: number;
  lyrics: string | null;
  playCount: number;
  isVisible: boolean;
  releaseDate: string | null;
  dateCreated: string;
  dateModified: string | null;
}

export interface CreateUpdateSongRequest {
  title: string;
  slug: string;
  genreId: string;
  albumId: string | null;
  artistIds: string[];
  /** Bài Jamendo: API bỏ qua file nhạc và thời lượng. */
  audioFilePath: string | null;
  durationSeconds: number;
  coverImageUrl: string | null;
  lyrics: string | null;
  releaseDate: string | null;
  isVisible: boolean;
}

/** SongInListDto: một dòng trong bảng bài hát. */
export interface SongInList {
  id: string;
  title: string;
  slug: string;
  source: ContentSource;
  coverImageUrl: string | null;
  durationSeconds: number;
  playCount: number;
  isVisible: boolean;
  releaseDate: string | null;
  albumId: string | null;
  genreId: string;
  /** null = single, không thuộc album nào. */
  albumTitle: string | null;
  genreName: string;
  /** Nghệ sĩ chính đứng đầu. */
  artistNames: string[];
  dateCreated: string;
  dateModified: string | null;
}

export interface SongStats {
  total: number;
  jamendo: number;
  hidden: number;
  totalPlayCount: number;
}

/** Giá trị tham số status khi lọc (SongFilters ở backend); '' = tất cả. */
export type SongFilter = '' | 'visible' | 'hidden';
