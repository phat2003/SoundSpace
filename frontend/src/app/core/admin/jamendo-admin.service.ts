import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '../../../environments/environment';
import { JamendoImportRequest, JamendoImportResult, JamendoSearchResult } from '../models/jamendo';

/** Tìm và nhập nhạc từ Jamendo qua backend (api/admin/jamendo); client_id của Jamendo chỉ nằm ở backend. */
@Service()
export class JamendoAdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/jamendo`;

  /** Bỏ trống cả từ khoá và tag = các bài phổ biến nhất trên Jamendo. */
  readonly searchTracks = (keyword: string, tags: string, pageIndex: number, pageSize: number) =>
    this.http.get<JamendoSearchResult>(`${this.apiUrl}/tracks`, {
      params: { keyword, tags, pageIndex, pageSize },
    });

  /** Nhập tối đa 50 bài một lần; bài đã nhập trước đó được bỏ qua chứ không báo lỗi. */
  readonly importTracks = (request: JamendoImportRequest) =>
    this.http.post<JamendoImportResult>(`${this.apiUrl}/import`, request);
}
