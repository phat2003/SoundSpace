// Khớp với các DTO album trong backend/SoundSpace.Core/Models/Catalog.

/** AlbumType ở backend, gửi / nhận dạng số: 0 = Single, 1 = EP, 2 = Album. */
export type AlbumType = 0 | 1 | 2;

export const ALBUM_TYPES: { value: AlbumType; label: string }[] = [
  { value: 2, label: 'Album' },
  { value: 1, label: 'EP' },
  { value: 0, label: 'Single' },
];

export const albumTypeLabel = (type: AlbumType) =>
  ALBUM_TYPES.find((item) => item.value === type)?.label ?? '';

/** AlbumDto: đầy đủ thông tin, dùng cho form sửa. */
export interface Album {
  id: string;
  title: string;
  slug: string;
  artistId: string;
  type: AlbumType;
  description: string | null;
  coverImageUrl: string | null;
  releaseDate: string | null;
  isActive: boolean;
  dateCreated: string;
  dateModified: string | null;
}

/** AlbumInListDto: một dòng trong bảng (không có mô tả, có tên + ảnh nghệ sĩ và số bài). */
export interface AlbumInList {
  id: string;
  title: string;
  slug: string;
  artistId: string;
  artistName: string;
  artistAvatarUrl: string | null;
  type: AlbumType;
  coverImageUrl: string | null;
  releaseDate: string | null;
  isActive: boolean;
  songCount: number;
  dateCreated: string;
  dateModified: string | null;
}

export interface AlbumStats {
  total: number;
  active: number;
  hidden: number;
  empty: number;
}

/** Giá trị tham số status khi lọc (AlbumFilters ở backend); '' = tất cả. */
export type AlbumFilter = '' | 'active' | 'hidden' | 'empty';

/** AlbumSongDto: một bài trong album hoặc trong danh sách single để chọn thêm. */
export interface AlbumSong {
  id: string;
  title: string;
  /** null = single chưa thuộc album nào. */
  trackNumber: number | null;
  durationSeconds: number;
  coverImageUrl: string | null;
  isVisible: boolean;
  artistNames: string[];
}

export interface CreateUpdateAlbumRequest {
  title: string;
  slug: string;
  artistId: string;
  type: AlbumType;
  description: string | null;
  coverImageUrl: string | null;
  /** 'yyyy-MM-dd' hoặc null. */
  releaseDate: string | null;
  isActive: boolean;
}
