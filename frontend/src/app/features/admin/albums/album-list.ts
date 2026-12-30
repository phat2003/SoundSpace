import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlbumAdminService } from '../../../core/admin/album-admin.service';
import { ArtistAdminService } from '../../../core/admin/artist-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import {
  ALBUM_TYPES,
  AlbumFilter,
  AlbumInList,
  AlbumStats,
  AlbumType,
  albumTypeLabel,
} from '../../../core/models/album';
import { PagedResult } from '../../../core/models/paged-result';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { CellDef } from '../../../shared/components/data-table/cell-def';
import { DataTable, TableColumn } from '../../../shared/components/data-table/data-table';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminPageHeader } from '../admin-page-header';

const PAGE_SIZE = 20;

// Thẻ số liệu và nút lọc trạng thái dùng chung một danh sách; bấm thẻ hay nút đều lọc bảng.
const STATUS_FILTERS: {
  value: AlbumFilter;
  statKey: keyof AlbumStats;
  label: string;
  cardLabel: string;
  icon: string;
  tone: string;
}[] = [
  {
    value: '',
    statKey: 'total',
    label: 'Tất cả',
    cardLabel: 'Tổng số album',
    icon: 'album',
    tone: 'bg-primary/15 text-primary',
  },
  {
    value: 'active',
    statKey: 'active',
    label: 'Đang hiển thị',
    cardLabel: 'Đang hiển thị',
    icon: 'visibility',
    tone: 'bg-secondary/15 text-secondary',
  },
  {
    value: 'hidden',
    statKey: 'hidden',
    label: 'Đang ẩn',
    cardLabel: 'Đang ẩn',
    icon: 'visibility_off',
    tone: 'bg-error-container/40 text-error',
  },
  {
    value: 'empty',
    statKey: 'empty',
    label: 'Chưa có bài',
    cardLabel: 'Chưa có bài hát',
    icon: 'playlist_remove',
    tone: 'bg-primary-container/20 text-primary',
  },
];

const SELECT_CLASS =
  'appearance-none rounded-xl bg-surface-container-lowest py-2.5 pr-9 pl-3.5 font-label-md text-on-surface focus:ring-2 focus:ring-secondary focus:outline-none';

/**
 * Trang quản trị "Album" theo mẫu Stitch "Quản lý album": thẻ số liệu, tìm kiếm + lọc nghệ sĩ / định dạng / trạng thái,
 * bảng, phân trang. Bỏ phần ngoài MVP / chưa có dữ liệu của mẫu: chờ duyệt, bản nháp, bị gỡ bỏ, lượt phát / lượt thích,
 * mã UPC/ISRC, cột thể loại, huy hiệu verified, nút xuất báo cáo, nghe thử. Thêm / sửa ở trang riêng (AlbumForm).
 */
@Component({
  selector: 'app-album-list',
  imports: [AdminPageHeader, CellDef, ConfirmDialog, DataTable, DatePipe, Pagination, RouterLink],
  host: {
    class:
      'mx-auto flex w-full max-w-7xl flex-col gap-space-lg px-space-md py-space-xl sm:px-space-lg',
  },
  template: `
    <app-admin-page-header
      title="Album & bản phát hành"
      description="Quản lý album, EP, đĩa đơn: ảnh bìa, nghệ sĩ chính, danh sách bài và trạng thái hiển thị."
    >
      <a
        routerLink="/admin/albums/new"
        class="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-label-md text-on-primary shadow-[0_0_20px_rgba(208,188,255,0.35)] transition-all hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
      >
        <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">add_circle</span>
        Tạo album mới
      </a>
    </app-admin-page-header>

    <!-- Thẻ số liệu -->
    <div class="grid grid-cols-2 gap-gutter xl:grid-cols-4">
      @for (card of statusFilters; track card.value) {
        <button
          type="button"
          [attr.aria-pressed]="status() === card.value"
          [attr.aria-label]="card.cardLabel + ': ' + statValue(card.statKey) + '. Bấm để lọc.'"
          class="group relative overflow-hidden rounded-2xl bg-surface-container-low/80 p-5 text-left shadow-lg backdrop-blur-xl transition-all hover:bg-surface-container/90 focus-visible:outline-2 focus-visible:outline-secondary aria-pressed:ring-2 aria-pressed:ring-primary/40"
          (click)="setStatus(card.value)"
        >
          <span class="flex items-start justify-between gap-3">
            <span>
              <span class="block font-label-sm text-on-surface-variant">{{ card.cardLabel }}</span>
              <span class="mt-2 block font-headline-lg text-on-surface">{{
                statValue(card.statKey)
              }}</span>
            </span>
            <span
              class="material-symbols-outlined flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              [class]="card.tone"
              aria-hidden="true"
              >{{ card.icon }}</span
            >
          </span>
        </button>
      }
    </div>

    <!-- Tìm kiếm + bộ lọc -->
    <div
      class="flex flex-col gap-4 rounded-2xl bg-surface-container-low/80 p-4 shadow-lg backdrop-blur-xl"
    >
      <div class="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center">
        <form role="search" class="relative flex-1" (submit)="search($event, query.value)">
          <label for="admin-album-search" class="sr-only">Tìm album</label>
          <span
            class="material-symbols-outlined pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px]! text-outline"
            aria-hidden="true"
            >search</span
          >
          <input
            #query
            id="admin-album-search"
            type="search"
            placeholder="Tìm theo tên album, nhấn Enter..."
            class="w-full rounded-xl bg-surface-container-lowest py-2.5 pr-4 pl-11 text-on-surface placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none"
          />
        </form>
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="relative">
            <label for="admin-album-artist" class="sr-only">Lọc theo nghệ sĩ</label>
            <select
              id="admin-album-artist"
              [class]="selectClass"
              [value]="artistId()"
              (change)="setArtist($any($event.target).value)"
            >
              <option value="">Tất cả nghệ sĩ</option>
              @for (artist of artists.value() ?? []; track artist.id) {
                <option [value]="artist.id">{{ artist.name }}</option>
              }
            </select>
            <span
              class="material-symbols-outlined pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[18px]! text-outline"
              aria-hidden="true"
              >expand_more</span
            >
          </div>
          <div class="relative">
            <label for="admin-album-type" class="sr-only">Lọc theo định dạng</label>
            <select
              id="admin-album-type"
              [class]="selectClass"
              [value]="type() ?? ''"
              (change)="setType($any($event.target).value)"
            >
              <option value="">Tất cả định dạng</option>
              @for (item of albumTypes; track item.value) {
                <option [value]="item.value">{{ item.label }}</option>
              }
            </select>
            <span
              class="material-symbols-outlined pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[18px]! text-outline"
              aria-hidden="true"
              >expand_more</span
            >
          </div>
          <button
            type="button"
            title="Làm mới danh sách"
            aria-label="Làm mới danh sách"
            class="rounded-xl bg-surface-container-lowest p-2.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary"
            (click)="refresh()"
          >
            <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">refresh</span>
          </button>
        </div>
      </div>
      <div role="group" aria-label="Lọc theo trạng thái" class="flex flex-wrap items-center gap-2">
        @for (filter of statusFilters; track filter.value) {
          <button
            type="button"
            [attr.aria-pressed]="status() === filter.value"
            class="rounded-xl px-4 py-1.5 font-label-md transition-all focus-visible:outline-2 focus-visible:outline-secondary"
            [class]="
              status() === filter.value
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'
            "
            (click)="setStatus(filter.value)"
          >
            {{ filter.label }}
            <span class="ml-1 font-label-sm opacity-80">({{ statValue(filter.statKey) }})</span>
          </button>
        }
      </div>
    </div>

    <section
      aria-label="Danh sách album"
      class="flex flex-col gap-6 rounded-2xl bg-surface-container-low/80 p-4 shadow-xl backdrop-blur-xl sm:p-8"
    >
      @if (notice(); as message) {
        <p role="status" class="flex items-center gap-2 text-body-md text-secondary">
          <span class="material-symbols-outlined text-lg!" aria-hidden="true">check_circle</span>
          {{ message }}
        </p>
      }

      <app-data-table
        caption="Danh sách album"
        [columns]="columns"
        [rows]="page()?.results ?? []"
        [loading]="albums.isLoading()"
        [errorMessage]="errorMessage()"
        [emptyText]="emptyText()"
        (retry)="albums.reload()"
      >
        <ng-template appCell="title" let-album>
          <div class="flex items-center gap-3.5">
            @if (album.coverImageUrl) {
              <img
                [src]="album.coverImageUrl"
                alt=""
                class="h-14 w-14 shrink-0 rounded-xl bg-surface-container-high object-cover"
                [class.grayscale]="!album.isActive"
              />
            } @else {
              <span
                class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-container-high text-outline"
                aria-hidden="true"
              >
                <span class="material-symbols-outlined">album</span>
              </span>
            }
            <div class="min-w-0">
              <p
                class="max-w-64 truncate font-headline-sm"
                [class]="album.isActive ? 'text-on-surface' : 'text-on-surface-variant'"
              >
                {{ album.title }}
              </p>
              <p class="max-w-64 truncate text-body-sm text-outline">
                {{
                  album.releaseDate ? (album.releaseDate | date: 'yyyy' : 'UTC') : 'Chưa có ngày'
                }}
                • {{ album.slug }}
              </p>
            </div>
          </div>
        </ng-template>
        <ng-template appCell="artist" let-album>
          <div class="flex items-center gap-2.5">
            @if (album.artistAvatarUrl) {
              <img
                [src]="album.artistAvatarUrl"
                alt=""
                class="h-7 w-7 shrink-0 rounded-full bg-surface-bright object-cover"
              />
            } @else {
              <span
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container font-label-sm text-on-primary-container"
                aria-hidden="true"
                >{{ album.artistName.charAt(0).toUpperCase() }}</span
              >
            }
            <span class="max-w-40 truncate font-label-md text-on-surface">{{
              album.artistName
            }}</span>
          </div>
        </ng-template>
        <ng-template appCell="format" let-album>
          <span
            class="inline-flex items-center rounded-lg bg-surface-container-high px-2.5 py-1 font-label-sm whitespace-nowrap text-on-surface-variant"
          >
            {{ typeLabel(album.type) }} • {{ album.songCount }} bài
          </span>
        </ng-template>
        <ng-template appCell="releaseDate" let-album>
          <span class="text-on-surface-variant">{{
            album.releaseDate ? (album.releaseDate | date: 'dd/MM/yyyy' : 'UTC') : '—'
          }}</span>
        </ng-template>
        <ng-template appCell="isActive" let-album>
          @if (album.isActive) {
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-secondary/15 px-3 py-1 font-label-sm whitespace-nowrap text-secondary"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true"></span>
              Đang hiển thị
            </span>
          } @else {
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-error-container/40 px-3 py-1 font-label-sm whitespace-nowrap text-error"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-error" aria-hidden="true"></span>
              Đang ẩn
            </span>
          }
        </ng-template>
        <ng-template appCell="actions" let-album>
          <div class="flex items-center justify-end gap-2">
            <a
              [routerLink]="['/admin/albums', album.id, 'edit']"
              [attr.aria-label]="'Sửa album ' + album.title"
              title="Sửa"
              class="rounded-lg bg-surface-container-high p-2 text-on-surface-variant transition-all hover:text-primary focus-visible:outline-2 focus-visible:outline-secondary"
            >
              <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">edit</span>
            </a>
            <button
              type="button"
              [attr.aria-label]="'Xoá album ' + album.title"
              title="Xoá"
              class="rounded-lg bg-error-container/30 p-2 text-error transition-all hover:bg-error hover:text-on-error focus-visible:outline-2 focus-visible:outline-secondary"
              (click)="askDelete(album)"
            >
              <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">delete</span>
            </button>
          </div>
        </ng-template>
      </app-data-table>

      @if (page(); as data) {
        <app-pagination
          [currentPage]="data.currentPage"
          [pageSize]="data.pageSize"
          [rowCount]="data.rowCount"
          (pageChange)="pageIndex.set($event)"
        />
      }
    </section>

    @if (deleteTarget(); as album) {
      <app-confirm-dialog
        title="Xoá album?"
        [message]="deleteMessage(album)"
        confirmLabel="Xoá"
        [busy]="deleting()"
        [errorMessage]="deleteError()"
        (confirmed)="confirmDelete(album)"
        (cancelled)="deleteTarget.set(null)"
      />
    }
  `,
})
export class AlbumList {
  private readonly albumService = inject(AlbumAdminService);
  private readonly artistService = inject(ArtistAdminService);

  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly albumTypes = ALBUM_TYPES;
  protected readonly typeLabel = albumTypeLabel;
  protected readonly selectClass = SELECT_CLASS;
  protected readonly columns: TableColumn[] = [
    { key: 'title', label: 'Album & bìa' },
    { key: 'artist', label: 'Nghệ sĩ', hideOnMobile: true },
    { key: 'format', label: 'Định dạng & số bài', hideOnMobile: true },
    { key: 'releaseDate', label: 'Ngày phát hành', hideOnMobile: true },
    { key: 'isActive', label: 'Trạng thái' },
    { key: 'actions', label: 'Thao tác', align: 'end' },
  ];

  private readonly keyword = signal('');
  protected readonly artistId = signal('');
  protected readonly type = signal<AlbumType | null>(null);
  protected readonly status = signal<AlbumFilter>('');
  protected readonly pageIndex = signal(1);

  // Đổi từ khoá, bộ lọc hoặc trang thì rxResource tự gọi lại API.
  protected readonly albums = rxResource({
    params: () => ({
      keyword: this.keyword(),
      artistId: this.artistId(),
      type: this.type(),
      status: this.status(),
      pageIndex: this.pageIndex(),
      pageSize: PAGE_SIZE,
    }),
    stream: ({ params }) => this.albumService.getAlbumsPaging(params),
  });
  protected readonly stats = rxResource({ stream: () => this.albumService.getStats() });
  // Danh sách nghệ sĩ cho ô lọc.
  protected readonly artists = rxResource({ stream: () => this.artistService.getAllArtists() });

  // Giữ trang cũ trong lúc tải trang mới để bảng không bị nháy trống.
  protected readonly page = linkedSignal<
    PagedResult<AlbumInList> | undefined,
    PagedResult<AlbumInList> | undefined
  >({
    source: () => (this.albums.hasValue() ? this.albums.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly errorMessage = computed(() =>
    this.albums.error() ? getApiErrors(this.albums.error())[0] : null,
  );

  protected readonly emptyText = computed(() =>
    this.keyword() || this.artistId() || this.type() !== null || this.status()
      ? 'Không có album nào khớp với tìm kiếm / bộ lọc.'
      : 'Chưa có album nào. Bấm "Tạo album mới" để tạo.',
  );

  /** Thông báo thành công: lấy từ trang Thêm / Sửa (router state) hoặc sau khi xoá. */
  protected readonly notice = signal<string | null>(
    inject(Router).currentNavigation()?.extras.state?.['notice'] ?? null,
  );
  protected readonly deleteTarget = signal<AlbumInList | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** Số trên thẻ / nút lọc; chưa tải xong hoặc lỗi thì hiện "—". */
  protected readonly statValue = (key: keyof AlbumStats) =>
    this.stats.hasValue() ? this.stats.value()[key].toLocaleString('vi-VN') : '—';

  protected readonly search = (event: Event, query: string) => {
    event.preventDefault();
    this.keyword.set(query.trim());
    this.pageIndex.set(1);
  };

  protected readonly setStatus = (status: AlbumFilter) => {
    this.status.set(status);
    this.pageIndex.set(1);
  };

  protected readonly setArtist = (artistId: string) => {
    this.artistId.set(artistId);
    this.pageIndex.set(1);
  };

  // Giá trị của <select> luôn là chuỗi: '' = tất cả, còn lại đổi về số của AlbumType.
  protected readonly setType = (value: string) => {
    this.type.set(value === '' ? null : (Number(value) as AlbumType));
    this.pageIndex.set(1);
  };

  protected readonly refresh = () => {
    this.albums.reload();
    this.stats.reload();
  };

  protected readonly deleteMessage = (album: AlbumInList) =>
    `Album "${album.title}" cùng ảnh bìa sẽ bị xoá vĩnh viễn. ${album.songCount} bài hát của album không bị xoá mà trở thành single.`;

  protected readonly askDelete = (album: AlbumInList) => {
    this.notice.set(null);
    this.deleteError.set(null);
    this.deleteTarget.set(album);
  };

  protected readonly confirmDelete = async (album: AlbumInList) => {
    this.deleting.set(true);
    this.deleteError.set(null);
    try {
      await firstValueFrom(this.albumService.deleteAlbums([album.id]));
      this.deleteTarget.set(null);
      this.notice.set(`Đã xoá album "${album.title}".`);
      this.stats.reload();
      // Xoá dòng cuối cùng của một trang (không phải trang 1) thì lùi về trang trước.
      const current = this.page();
      if (current && current.results.length === 1 && this.pageIndex() > 1) {
        this.pageIndex.update((index) => index - 1);
      } else {
        this.albums.reload();
      }
    } catch (error) {
      this.deleteError.set(getApiErrors(error)[0]);
    } finally {
      this.deleting.set(false);
    }
  };
}
