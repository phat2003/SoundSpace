// Khớp với các DTO bài hát trong backend/SoundSpace.Core/Models/Catalog.

/** ContentSource ở backend, gửi / nhận dạng số: 0 = tự tải lên (file trên R2), 1 = nhập từ Jamendo. */
export type ContentSource = 0 | 1;

export const JAMENDO_SOURCE: ContentSource = 1;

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
