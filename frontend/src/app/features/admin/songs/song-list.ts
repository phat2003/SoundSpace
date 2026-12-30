import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SongAdminService } from '../../../core/admin/song-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import { PagedResult } from '../../../core/models/paged-result';
import {
  ContentSource,
  JAMENDO_SOURCE,
  SongFilter,
  SongInList,
  SongStats,
} from '../../../core/models/song';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { CellDef } from '../../../shared/components/data-table/cell-def';
import { DataTable, TableColumn } from '../../../shared/components/data-table/data-table';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatDuration } from '../../../shared/utils/format-duration';
import { AdminPageHeader } from '../admin-page-header';
import { JamendoImport } from './jamendo-import';

const PAGE_SIZE = 20;

const STAT_CARDS: { key: keyof SongStats; label: string; icon: string; tone: string }[] = [
  {
    key: 'total',
    label: 'Tổng số bài hát',
    icon: 'music_note',
    tone: 'bg-primary/15 text-primary',
  },
  {
    key: 'jamendo',
    label: 'Nhập từ Jamendo',
    icon: 'cloud_done',
    tone: 'bg-secondary/15 text-secondary',
  },
  {
    key: 'hidden',
    label: 'Đang ẩn',
    icon: 'visibility_off',
    tone: 'bg-error-container/40 text-error',
  },
  {
    key: 'totalPlayCount',
    label: 'Tổng lượt phát',
    icon: 'headphones',
    tone: 'bg-primary-container/20 text-primary',
  },
];

const SELECT_CLASS =
  'rounded-xl bg-surface-container-lowest px-3.5 py-2.5 font-label-md text-on-surface focus:ring-2 focus:ring-secondary focus:outline-none';

/**
 * Trang quản trị "Bài hát" theo mẫu Stitch "Quản lý bài hát & Jamendo": thẻ số liệu, khối nhập từ Jamendo,
 * bảng bài hát (tìm tên, lọc nguồn / trạng thái, ẩn / hiện, xoá), phân trang.
 * Bỏ phần ngoài MVP / chưa có dữ liệu của mẫu: chờ duyệt, tăng trưởng theo tuần / tháng, đồng bộ lại từng bài, nghe thử trong bảng.
 * Thêm / sửa ở trang riêng (SongForm).
 */
@Component({
  selector: 'app-song-list',
  imports: [
    AdminPageHeader,
    CellDef,
    ConfirmDialog,
    DataTable,
    JamendoImport,
    Pagination,
    RouterLink,
  ],
  host: {
    class:
      'mx-auto flex w-full max-w-7xl flex-col gap-space-lg px-space-md py-space-xl sm:px-space-lg',
  },
  template: `
    <app-admin-page-header
      title="Kho bài hát"
      description="Quản lý bài hát tự tải lên và bài nhập từ Jamendo."
    >
      <a
        routerLink="/admin/songs/new"
        class="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-label-md text-on-primary shadow-[0_0_20px_rgba(208,188,255,0.35)] transition-all hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
      >
        <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">upload_file</span>
        Tải lên bài hát
      </a>
    </app-admin-page-header>

    @if (savedNotice) {
      <p
        role="status"
        class="flex items-center gap-2 rounded-xl bg-secondary/10 px-4 py-3 text-body-md text-secondary"
      >
        <span class="material-symbols-outlined text-lg!" aria-hidden="true">check_circle</span>
        {{ savedNotice }}
      </p>
    }

    <!-- Thẻ số liệu -->
    <dl class="grid grid-cols-2 gap-gutter xl:grid-cols-4">
      @for (card of statCards; track card.key) {
        <div
          class="flex items-start justify-between gap-3 rounded-2xl bg-surface-container-low/80 p-5 shadow-lg"
        >
          <div>
            <dt class="font-label-sm text-on-surface-variant">{{ card.label }}</dt>
            <dd class="mt-2 font-headline-lg text-on-surface">{{ statValue(card.key) }}</dd>
          </div>
          <span
            class="material-symbols-outlined flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            [class]="card.tone"
            aria-hidden="true"
            >{{ card.icon }}</span
          >
        </div>
      }
    </dl>

    <app-jamendo-import (imported)="onImported()" />

    <section
      aria-labelledby="song-list-heading"
      class="flex flex-col gap-6 rounded-2xl bg-surface-container-low/80 p-4 shadow-xl sm:p-8"
    >
      <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <h2 id="song-list-heading" class="font-headline-md text-on-surface">Danh sách bài hát</h2>
        <div class="flex flex-wrap items-center gap-2.5">
          <form
            role="search"
            class="relative w-full sm:w-72"
            (submit)="search($event, query.value)"
          >
            <label for="admin-song-search" class="sr-only">Tìm bài hát</label>
            <span
              class="material-symbols-outlined pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px]! text-outline"
              aria-hidden="true"
              >search</span
            >
            <input
              #query
              id="admin-song-search"
              type="search"
              placeholder="Tìm theo tên bài, nhấn Enter..."
              class="w-full rounded-xl bg-surface-container-lowest py-2.5 pr-4 pl-11 text-on-surface placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none"
            />
          </form>
          <label for="admin-song-source" class="sr-only">Lọc theo nguồn</label>
          <select
            #sourceSelect
            id="admin-song-source"
            [class]="selectClass"
            (change)="setSource(sourceSelect.value)"
          >
            <option value="">Tất cả nguồn</option>
            <option value="1">Jamendo</option>
            <option value="0">Tự tải lên</option>
          </select>
          <label for="admin-song-status" class="sr-only">Lọc theo trạng thái</label>
          <select
            #statusSelect
            id="admin-song-status"
            [class]="selectClass"
            (change)="setStatus($any(statusSelect.value))"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="visible">Đang hiển thị</option>
            <option value="hidden">Đang ẩn</option>
          </select>
          <button
            type="button"
            title="Làm mới danh sách"
            aria-label="Làm mới danh sách"
            class="flex rounded-xl bg-surface-container-lowest p-2.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary"
            (click)="refresh()"
          >
            <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">refresh</span>
          </button>
        </div>
      </div>

      @if (notice(); as message) {
        <p role="status" class="flex items-center gap-2 text-body-md text-secondary">
          <span class="material-symbols-outlined text-lg!" aria-hidden="true">check_circle</span>
          {{ message }}
        </p>
      }
      @if (actionError(); as message) {
        <p role="alert" class="flex items-center gap-2 text-body-md text-error">
          <span class="material-symbols-outlined text-lg!" aria-hidden="true">error</span>
          {{ message }}
        </p>
      }

      <app-data-table
        caption="Danh sách bài hát"
        [columns]="columns"
        [rows]="page()?.results ?? []"
        [loading]="songs.isLoading()"
        [errorMessage]="errorMessage()"
        [emptyText]="emptyText()"
        (retry)="songs.reload()"
      >
        <ng-template appCell="title" let-song>
          <div class="flex items-center gap-3.5">
            @if (song.coverImageUrl) {
              <img
                [src]="song.coverImageUrl"
                alt=""
                class="h-12 w-12 shrink-0 rounded-lg bg-surface-container-high object-cover"
                [class.grayscale]="!song.isVisible"
              />
            } @else {
              <span
                class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-outline"
                aria-hidden="true"
              >
                <span class="material-symbols-outlined">music_note</span>
              </span>
            }
            <div class="min-w-0">
              <p
                class="max-w-56 truncate font-label-md"
                [class]="song.isVisible ? 'text-on-surface' : 'text-on-surface-variant'"
              >
                {{ song.title }}
              </p>
              <p class="max-w-56 truncate text-body-sm text-outline">
                {{ song.albumTitle ?? 'Single' }} • {{ song.genreName }}
              </p>
            </div>
          </div>
        </ng-template>
        <ng-template appCell="artists" let-song>
          <span class="block max-w-44 truncate text-on-surface">{{
            song.artistNames.join(', ') || '—'
          }}</span>
        </ng-template>
        <ng-template appCell="source" let-song>
          @if (song.source === jamendoSource) {
            <span
              class="inline-flex items-center gap-1 rounded-full bg-secondary/15 px-2.5 py-1 font-label-sm whitespace-nowrap text-secondary"
            >
              <span class="material-symbols-outlined text-[14px]!" aria-hidden="true"
                >cloud_done</span
              >
              Jamendo
            </span>
          } @else {
            <span
              class="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 font-label-sm whitespace-nowrap text-primary"
            >
              <span class="material-symbols-outlined text-[14px]!" aria-hidden="true">upload</span>
              Tự tải lên
            </span>
          }
        </ng-template>
        <ng-template appCell="duration" let-song>
          <span class="text-on-surface-variant">{{ formatDuration(song.durationSeconds) }}</span>
        </ng-template>
        <ng-template appCell="playCount" let-song>
          <span class="text-on-surface">{{ formatNumber(song.playCount) }}</span>
        </ng-template>
        <ng-template appCell="isVisible" let-song>
          <span
            class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label-sm whitespace-nowrap"
            [class]="
              song.isVisible ? 'bg-secondary/15 text-secondary' : 'bg-error-container/40 text-error'
            "
          >
            <span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>
            {{ song.isVisible ? 'Đang hiển thị' : 'Đang ẩn' }}
          </span>
        </ng-template>
        <ng-template appCell="actions" let-song>
          <div class="flex items-center justify-end gap-2">
            <a
              [routerLink]="['/admin/songs', song.id, 'edit']"
              [attr.aria-label]="'Sửa bài ' + song.title"
              title="Sửa"
              class="flex rounded-lg bg-surface-container-high p-2 text-on-surface-variant transition-all hover:text-primary focus-visible:outline-2 focus-visible:outline-secondary"
            >
              <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">edit</span>
            </a>
            <button
              type="button"
              [disabled]="updatingId() !== null"
              [attr.aria-label]="(song.isVisible ? 'Ẩn bài ' : 'Hiện bài ') + song.title"
              [title]="song.isVisible ? 'Ẩn' : 'Hiện'"
              class="flex rounded-lg bg-surface-container-high p-2 text-on-surface-variant transition-all hover:text-primary focus-visible:outline-2 focus-visible:outline-secondary disabled:opacity-50"
              (click)="toggleVisibility(song)"
            >
              <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">{{
                song.isVisible ? 'visibility_off' : 'visibility'
              }}</span>
            </button>
            <button
              type="button"
              [attr.aria-label]="'Xoá bài ' + song.title"
              title="Xoá"
              class="flex rounded-lg bg-error-container/30 p-2 text-error transition-all hover:bg-error hover:text-on-error focus-visible:outline-2 focus-visible:outline-secondary"
              (click)="askDelete(song)"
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

    @if (deleteTarget(); as song) {
      <app-confirm-dialog
        title="Xoá bài hát?"
        [message]="deleteMessage(song)"
        confirmLabel="Xoá"
        [busy]="deleting()"
        [errorMessage]="deleteError()"
        (confirmed)="confirmDelete(song)"
        (cancelled)="deleteTarget.set(null)"
      />
    }
  `,
})
export class SongList {
  private readonly songService = inject(SongAdminService);

  protected readonly statCards = STAT_CARDS;
  protected readonly selectClass = SELECT_CLASS;
  protected readonly jamendoSource = JAMENDO_SOURCE;
  protected readonly formatDuration = formatDuration;
  protected readonly columns: TableColumn[] = [
    { key: 'title', label: 'Bài hát' },
    { key: 'artists', label: 'Nghệ sĩ', hideOnMobile: true },
    { key: 'source', label: 'Nguồn', hideOnMobile: true },
    { key: 'duration', label: 'Thời lượng', hideOnMobile: true },
    { key: 'playCount', label: 'Lượt phát', hideOnMobile: true },
    { key: 'isVisible', label: 'Trạng thái' },
    { key: 'actions', label: 'Thao tác', align: 'end' },
  ];

  private readonly keyword = signal('');
  private readonly source = signal<ContentSource | null>(null);
  private readonly status = signal<SongFilter>('');
  protected readonly pageIndex = signal(1);

  // Đổi từ khoá, bộ lọc hoặc trang thì rxResource tự gọi lại API.
  protected readonly songs = rxResource({
    params: () => ({
      keyword: this.keyword(),
      source: this.source(),
      status: this.status(),
      pageIndex: this.pageIndex(),
      pageSize: PAGE_SIZE,
    }),
    stream: ({ params }) => this.songService.getSongsPaging(params),
  });
  private readonly stats = rxResource({ stream: () => this.songService.getStats() });

  // Giữ trang cũ trong lúc tải trang mới để bảng không bị nháy trống.
  protected readonly page = linkedSignal<
    PagedResult<SongInList> | undefined,
    PagedResult<SongInList> | undefined
  >({
    source: () => (this.songs.hasValue() ? this.songs.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly errorMessage = computed(() =>
    this.songs.error() ? getApiErrors(this.songs.error())[0] : null,
  );
  protected readonly emptyText = computed(() =>
    this.keyword() || this.source() !== null || this.status()
      ? 'Không có bài hát nào khớp với tìm kiếm / bộ lọc.'
      : 'Chưa có bài hát nào. Bấm "Tải lên bài hát" hoặc nhập bài từ Jamendo ở phía trên.',
  );

  /** Thông báo từ trang Thêm / Sửa (router state), hiện ở đầu trang vì bảng nằm khuất bên dưới. */
  protected readonly savedNotice: string | null =
    inject(Router).currentNavigation()?.extras.state?.['notice'] ?? null;
  protected readonly notice = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Id bài đang gọi API ẩn / hiện. */
  protected readonly updatingId = signal<string | null>(null);
  protected readonly deleteTarget = signal<SongInList | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected readonly formatNumber = (value: number) => value.toLocaleString('vi-VN');

  /** Số trên thẻ; chưa tải xong hoặc lỗi thì hiện "—". */
  protected readonly statValue = (key: keyof SongStats) =>
    this.stats.hasValue() ? this.formatNumber(this.stats.value()[key]) : '—';

  protected readonly search = (event: Event, query: string) => {
    event.preventDefault();
    this.keyword.set(query.trim());
    this.pageIndex.set(1);
  };

  // Giá trị của <select> luôn là chuỗi: '' = tất cả, còn lại đổi về số của ContentSource.
  protected readonly setSource = (value: string) => {
    this.source.set(value === '' ? null : (Number(value) as ContentSource));
    this.pageIndex.set(1);
  };

  protected readonly setStatus = (status: SongFilter) => {
    this.status.set(status);
    this.pageIndex.set(1);
  };

  protected readonly refresh = () => {
    this.songs.reload();
    this.stats.reload();
  };

  /** Bài vừa nhập nằm đầu danh sách nên quay về trang 1. */
  protected readonly onImported = () => {
    this.pageIndex.set(1);
    this.refresh();
  };

  protected readonly toggleVisibility = async (song: SongInList) => {
    this.clearMessages();
    this.updatingId.set(song.id);
    try {
      await firstValueFrom(this.songService.updateVisibility([song.id], !song.isVisible));
      this.notice.set(`Đã ${song.isVisible ? 'ẩn' : 'hiện'} bài "${song.title}".`);
      this.stats.reload();
      // Đang lọc theo trạng thái thì bài vừa đổi rời khỏi danh sách, giống như xoá.
      this.reloadAfterRowChange(this.status() !== '');
    } catch (error) {
      this.actionError.set(getApiErrors(error)[0]);
    } finally {
      this.updatingId.set(null);
    }
  };

  protected readonly deleteMessage = (song: SongInList) =>
    `Bài "${song.title}" sẽ bị xoá vĩnh viễn, kể cả trong playlist, danh sách yêu thích và lịch sử nghe của người dùng. ` +
    (song.source === JAMENDO_SOURCE
      ? 'Bạn có thể nhập lại bài này từ Jamendo sau.'
      : 'File nhạc và ảnh bìa cũng bị xoá.') +
    ' Nếu chỉ muốn người nghe không thấy bài, hãy dùng nút Ẩn.';

  protected readonly askDelete = (song: SongInList) => {
    this.clearMessages();
    this.deleteError.set(null);
    this.deleteTarget.set(song);
  };

  protected readonly confirmDelete = async (song: SongInList) => {
    this.deleting.set(true);
    this.deleteError.set(null);
    try {
      await firstValueFrom(this.songService.deleteSongs([song.id]));
      this.deleteTarget.set(null);
      this.notice.set(`Đã xoá bài "${song.title}".`);
      this.stats.reload();
      this.reloadAfterRowChange(true);
    } catch (error) {
      this.deleteError.set(getApiErrors(error)[0]);
    } finally {
      this.deleting.set(false);
    }
  };

  // Dòng cuối cùng của một trang (không phải trang 1) biến mất thì lùi về trang trước, còn lại tải lại trang này.
  private readonly reloadAfterRowChange = (rowRemoved: boolean) => {
    if (rowRemoved && this.page()?.results.length === 1 && this.pageIndex() > 1) {
      this.pageIndex.update((index) => index - 1);
    } else {
      this.songs.reload();
    }
  };

  private readonly clearMessages = () => {
    this.notice.set(null);
    this.actionError.set(null);
  };
}
