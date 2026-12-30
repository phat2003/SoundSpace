import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  Album,
  AlbumFilter,
  AlbumInList,
  AlbumSong,
  AlbumStats,
  AlbumType,
  CreateUpdateAlbumRequest,
} from '../models/album';
import { PagedResult } from '../models/paged-result';

/** Bộ lọc của bảng album; chuỗi rỗng / null = không lọc. */
export interface AlbumPagingQuery {
  keyword: string;
  artistId: string;
  type: AlbumType | null;
  status: AlbumFilter;
  pageIndex: number;
  pageSize: number;
}

/** Gọi API CRUD album và gán bài hát (api/admin/album, chỉ Admin gọi được). */
@Service()
export class AlbumAdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/album`;

  /** Album mới nhất trước; trang đầu tiên là 1. Bỏ các bộ lọc trống để không gửi tham số thừa. */
  readonly getAlbumsPaging = (query: AlbumPagingQuery) => {
    const params: Record<string, string | number> = {
      pageIndex: query.pageIndex,
      pageSize: query.pageSize,
    };
    if (query.keyword) params['keyword'] = query.keyword;
    if (query.artistId) params['artistId'] = query.artistId;
    if (query.type !== null) params['type'] = query.type;
    if (query.status) params['status'] = query.status;
    return this.http.get<PagedResult<AlbumInList>>(`${this.apiUrl}/paging`, { params });
  };

  /** Toàn bộ album theo tên A–Z, cho ô chọn album (form bài hát). */
  readonly getAllAlbums = () => this.http.get<AlbumInList[]>(this.apiUrl);

  readonly getStats = () => this.http.get<AlbumStats>(`${this.apiUrl}/stats`);

  readonly getAlbum = (id: string) => this.http.get<Album>(`${this.apiUrl}/${id}`);

  readonly createAlbum = (request: CreateUpdateAlbumRequest) =>
    this.http.post<Album>(this.apiUrl, request);

  /** API tự xoá ảnh bìa cũ trên R2 nếu đổi ảnh. */
  readonly updateAlbum = (id: string, request: CreateUpdateAlbumRequest) =>
    this.http.put<Album>(`${this.apiUrl}/${id}`, request);

  /** Bài hát của album không bị xoá mà trở thành single. */
  readonly deleteAlbums = (ids: string[]) =>
    this.http.delete<void>(this.apiUrl, { params: { ids } });

  /** Các bài của album theo thứ tự bài. */
  readonly getAlbumSongs = (id: string) => this.http.get<AlbumSong[]>(`${this.apiUrl}/${id}/songs`);

  /** Gán lại toàn bộ bài của album theo đúng thứ tự songIds; trả về danh sách mới. */
  readonly updateAlbumSongs = (id: string, songIds: string[]) =>
    this.http.put<AlbumSong[]>(`${this.apiUrl}/${id}/songs`, { songIds });

  /** Bài single (chưa thuộc album nào) để chọn thêm, tìm theo tên, tối đa 50 bài. */
  readonly getSingleSongs = (keyword: string) =>
    this.http.get<AlbumSong[]>(`${this.apiUrl}/single-songs`, {
      params: keyword ? { keyword } : {},
    });
}
