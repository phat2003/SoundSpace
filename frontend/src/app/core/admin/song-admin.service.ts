import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../models/paged-result';
import { ContentSource, SongFilter, SongInList, SongStats } from '../models/song';

/** Bộ lọc của bảng bài hát; chuỗi rỗng / null = không lọc. */
export interface SongPagingQuery {
  keyword: string;
  source: ContentSource | null;
  status: SongFilter;
  pageIndex: number;
  pageSize: number;
}

/** Gọi API quản lý bài hát (api/admin/song, chỉ Admin gọi được). */
@Service()
export class SongAdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/song`;

  /** Bài mới thêm nhất trước; trang đầu tiên là 1. Bỏ các bộ lọc trống để không gửi tham số thừa. */
  readonly getSongsPaging = (query: SongPagingQuery) => {
    const params: Record<string, string | number> = {
      pageIndex: query.pageIndex,
      pageSize: query.pageSize,
    };
    if (query.keyword) params['keyword'] = query.keyword;
    if (query.source !== null) params['source'] = query.source;
    if (query.status) params['status'] = query.status;
    return this.http.get<PagedResult<SongInList>>(`${this.apiUrl}/paging`, { params });
  };

  readonly getStats = () => this.http.get<SongStats>(`${this.apiUrl}/stats`);

  /** Ẩn / hiện nhiều bài một lần; bài bị ẩn thì người nghe không thấy và không phát được. */
  readonly updateVisibility = (ids: string[], isVisible: boolean) =>
    this.http.put<void>(`${this.apiUrl}/visibility`, { ids, isVisible });

  /** API tự xoá file nhạc + ảnh bìa trên R2 (bài Jamendo không có file trên R2). */
  readonly deleteSongs = (ids: string[]) =>
    this.http.delete<void>(this.apiUrl, { params: { ids } });
}
