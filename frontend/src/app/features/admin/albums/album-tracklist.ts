import { Component, computed, inject, input, model, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { switchMap, timer } from 'rxjs';
import { AlbumAdminService } from '../../../core/admin/album-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import { AlbumSong } from '../../../core/models/album';
import { formatDuration } from '../../../shared/utils/format-duration';

// Chờ người dùng ngừng gõ một chút rồi mới gọi API tìm bài.
const SEARCH_DEBOUNCE_MS = 300;

/** 778 giây -> "12 phút 58 giây". */
const formatTotalDuration = (totalSeconds: number) =>
  `${Math.floor(totalSeconds / 60)} phút ${totalSeconds % 60} giây`;

/**
 * Khối "Quản lý danh sách bài hát" của trang Thêm / Sửa album (mẫu Stitch "Thêm / Sửa album").
 * Chỉ sửa danh sách trên giao diện (two-way qua model tracks); form cha gửi PUT api/admin/album/{id}/songs khi lưu.
 * Thêm bài: tìm trong các bài single. Đổi thứ tự: kéo thả hoặc nút lên / xuống (cho bàn phím). Gỡ bài: nút xoá.
 * Bỏ phần ngoài MVP / chưa có của mẫu: "Thêm bài hát mới" (để dành cho trang Bài hát), "Gắn hàng loạt", cột Tác giả, nghe thử.
 */
@Component({
  selector: 'app-album-tracklist',
  template: `
    <section
      aria-labelledby="album-tracks-heading"
      class="relative overflow-hidden rounded-2xl bg-surface-container-low p-space-lg shadow-xl"
    >
      <h2
        id="album-tracks-heading"
        class="mb-space-lg flex items-center gap-2 font-headline-md text-on-surface"
      >
        <span class="material-symbols-outlined text-secondary" aria-hidden="true">queue_music</span>
        Danh sách bài hát
      </h2>

      <!-- Tìm bài single để thêm -->
      <div class="mb-5 flex flex-col gap-2">
        <label for="album-song-search" class="sr-only">Tìm bài hát để thêm vào album</label>
        <div class="relative">
          <span
            class="material-symbols-outlined pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px]! text-outline"
            aria-hidden="true"
            >search</span
          >
          <input
            id="album-song-search"
            type="search"
            autocomplete="off"
            placeholder="Tìm bài hát có sẵn để thêm vào album..."
            aria-describedby="album-song-search-hint"
            aria-controls="album-song-results"
            [attr.aria-expanded]="searchOpen()"
            [disabled]="disabled()"
            class="w-full rounded-xl bg-surface-container py-2.5 pr-4 pl-11 text-on-surface placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none disabled:opacity-50"
            (focus)="searchOpen.set(true)"
            (input)="onSearchInput($any($event.target).value)"
            (keydown.escape)="searchOpen.set(false)"
          />
        </div>
        <p id="album-song-search-hint" class="text-body-sm text-outline">
          Chỉ hiện bài single (chưa thuộc album nào). Bài đang thuộc album khác phải gỡ khỏi album
          đó trước.
        </p>

        @if (searchOpen()) {
          <div
            id="album-song-results"
            class="flex flex-col gap-1 rounded-xl border border-outline-variant/30 bg-surface p-2"
          >
            <div class="flex items-center justify-between px-2 py-1">
              <span class="font-label-sm text-outline">Bài hát có thể thêm</span>
              <button
                type="button"
                class="rounded-lg px-2 py-1 font-label-sm text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary"
                (click)="searchOpen.set(false)"
              >
                Đóng
              </button>
            </div>
            @if (singles.error()) {
              <p role="alert" class="px-2 py-3 text-body-sm text-error">{{ searchError() }}</p>
            } @else if (singles.isLoading() && !results().length) {
              <p class="px-2 py-3 text-body-sm text-outline" aria-live="polite">Đang tìm...</p>
            } @else {
              <ul class="max-h-72 overflow-y-auto" aria-label="Kết quả tìm bài hát">
                @for (song of results(); track song.id) {
                  <li
                    class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-container"
                  >
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-body-md text-on-surface">{{ song.title }}</p>
                      <p class="truncate text-body-sm text-on-surface-variant">
                        {{ artistText(song) }} • {{ duration(song.durationSeconds) }}
                      </p>
                    </div>
                    <button
                      type="button"
                      [attr.aria-label]="'Thêm bài ' + song.title + ' vào album'"
                      class="flex shrink-0 items-center gap-1 rounded-lg bg-secondary/10 px-3 py-1.5 font-label-sm text-secondary transition-all hover:bg-secondary/20 focus-visible:outline-2 focus-visible:outline-secondary"
                      (click)="add(song)"
                    >
                      <span class="material-symbols-outlined text-[16px]!" aria-hidden="true"
                        >add</span
                      >
                      Thêm
                    </button>
                  </li>
                } @empty {
                  <li class="px-2 py-3 text-body-sm text-outline">
                    Không có bài single nào khớp với tìm kiếm.
                  </li>
                }
              </ul>
            }
          </div>
        }
      </div>

      <!-- Danh sách bài của album -->
      <div class="overflow-hidden rounded-xl border border-outline-variant/20 bg-surface">
        <div
          class="grid grid-cols-[4.5rem_1fr_auto] gap-3 bg-surface-container px-4 py-2.5 font-label-sm text-on-surface-variant sm:grid-cols-[4.5rem_1fr_5rem_auto]"
          aria-hidden="true"
        >
          <span class="text-center">#</span>
          <span>Tiêu đề bài hát</span>
          <span class="max-sm:hidden">Thời lượng</span>
          <span class="text-right">Thao tác</span>
        </div>
        <ol aria-label="Bài hát trong album">
          @for (song of tracks(); track song.id; let index = $index, first = $first, last = $last) {
            <li
              [draggable]="!disabled()"
              class="group grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 border-t border-outline-variant/10 px-4 py-3 transition-all hover:bg-surface-variant/40 sm:grid-cols-[4.5rem_1fr_5rem_auto]"
              [class.opacity-40]="dragIndex() === index"
              [class.bg-secondary/10]="dropIndex() === index && dragIndex() !== index"
              (dragstart)="onDragStart($event, index)"
              (dragover)="onDragOver($event, index)"
              (drop)="onDrop($event, index)"
              (dragend)="resetDrag()"
            >
              <span class="flex items-center justify-center gap-1 text-on-surface-variant">
                <span
                  class="material-symbols-outlined cursor-grab text-base! opacity-40 group-hover:opacity-100"
                  aria-hidden="true"
                  >drag_indicator</span
                >
                <span class="text-body-sm font-medium">{{ trackNumber(index) }}</span>
              </span>
              <div class="min-w-0">
                <p class="flex items-center gap-2">
                  <span class="truncate text-body-md font-medium text-on-surface">{{
                    song.title
                  }}</span>
                  @if (!song.isVisible) {
                    <span
                      class="shrink-0 rounded-full bg-error-container/40 px-2 py-0.5 font-label-sm text-error"
                      >Đang ẩn</span
                    >
                  }
                </p>
                <p class="truncate text-body-sm text-on-surface-variant">
                  {{ artistText(song) }}
                  <span class="sm:hidden"> • {{ duration(song.durationSeconds) }}</span>
                </p>
              </div>
              <span class="text-body-sm text-on-surface-variant max-sm:hidden">{{
                duration(song.durationSeconds)
              }}</span>
              <div class="flex items-center justify-end gap-1">
                <button
                  type="button"
                  [disabled]="first || disabled()"
                  [attr.aria-label]="'Chuyển bài ' + song.title + ' lên trên'"
                  title="Lên trên"
                  [class]="iconButtonClass"
                  (click)="move(index, index - 1)"
                >
                  <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                    >arrow_upward</span
                  >
                </button>
                <button
                  type="button"
                  [disabled]="last || disabled()"
                  [attr.aria-label]="'Chuyển bài ' + song.title + ' xuống dưới'"
                  title="Xuống dưới"
                  [class]="iconButtonClass"
                  (click)="move(index, index + 1)"
                >
                  <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                    >arrow_downward</span
                  >
                </button>
                <button
                  type="button"
                  [disabled]="disabled()"
                  [attr.aria-label]="'Gỡ bài ' + song.title + ' khỏi album'"
                  title="Gỡ khỏi album"
                  [class]="iconButtonClass + ' hover:text-error'"
                  (click)="remove(index)"
                >
                  <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                    >delete</span
                  >
                </button>
              </div>
            </li>
          } @empty {
            <li class="border-t border-outline-variant/10 px-4 py-10 text-center text-outline">
              Album chưa có bài hát nào. Tìm bài ở ô phía trên để thêm.
            </li>
          }
        </ol>
      </div>

      <div
        class="mt-4 flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-variant"
      >
        <span>Tổng cộng: {{ tracks().length }} bài hát</span>
        <span>Tổng thời lượng: {{ totalDuration() }}</span>
      </div>

      <!-- Đọc cho trình đọc màn hình biết khi thêm / gỡ / đổi thứ tự bài -->
      <p class="sr-only" role="status">{{ announcement() }}</p>
    </section>
  `,
})
export class AlbumTracklist {
  private readonly albumService = inject(AlbumAdminService);

  /** Danh sách bài theo thứ tự hiện tại (form cha giữ và gửi lên API khi lưu). */
  readonly tracks = model.required<AlbumSong[]>();
  /** Form cha đang lưu: khoá mọi thao tác. */
  readonly disabled = input(false);

  protected readonly iconButtonClass =
    'rounded p-1 text-on-surface-variant transition-all hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary disabled:pointer-events-none disabled:opacity-30';
  protected readonly duration = formatDuration;

  protected readonly searchOpen = signal(false);
  private readonly keyword = signal('');
  // Bài vừa bị gỡ trên giao diện. Bài vốn thuộc album này thì trong database vẫn thuộc album
  // nên API single-songs không trả về; giữ lại ở đây để còn thêm lại được trước khi lưu.
  private readonly removedSongs = signal<AlbumSong[]>([]);

  // Chỉ gọi API khi khung kết quả đang mở; đổi từ khoá thì huỷ lần gọi cũ và chờ 300ms rồi gọi lại.
  protected readonly singles = rxResource({
    params: () => (this.searchOpen() ? { keyword: this.keyword() } : undefined),
    stream: ({ params }) =>
      timer(SEARCH_DEBOUNCE_MS).pipe(
        switchMap(() => this.albumService.getSingleSongs(params.keyword)),
      ),
  });
  protected readonly searchError = computed(() => getApiErrors(this.singles.error())[0]);

  /** Kết quả = bài vừa gỡ khớp từ khoá + bài single từ API, bỏ những bài đã có trong danh sách. */
  protected readonly results = computed(() => {
    const inAlbum = new Set(this.tracks().map((song) => song.id));
    const keyword = this.keyword().toLowerCase();
    const removed = this.removedSongs().filter((song) =>
      song.title.toLowerCase().includes(keyword),
    );
    const singles = this.singles.hasValue() ? this.singles.value() : [];
    const removedIds = new Set(removed.map((song) => song.id));
    // Bài single vừa thêm rồi gỡ có ở cả hai nguồn: bỏ bản trùng bên singles.
    return [...removed, ...singles.filter((song) => !removedIds.has(song.id))].filter(
      (song) => !inAlbum.has(song.id),
    );
  });

  protected readonly totalDuration = computed(() =>
    formatTotalDuration(this.tracks().reduce((sum, song) => sum + song.durationSeconds, 0)),
  );

  protected readonly announcement = signal('');
  protected readonly dragIndex = signal<number | null>(null);
  protected readonly dropIndex = signal<number | null>(null);

  /** 0 -> "01". */
  protected readonly trackNumber = (index: number) => String(index + 1).padStart(2, '0');

  protected readonly artistText = (song: AlbumSong) =>
    song.artistNames.length ? song.artistNames.join(', ') : 'Chưa gán nghệ sĩ';

  protected readonly onSearchInput = (value: string) => {
    this.keyword.set(value.trim());
    this.searchOpen.set(true);
  };

  protected readonly add = (song: AlbumSong) => {
    this.tracks.update((list) => [...list, song]);
    this.removedSongs.update((list) => list.filter((item) => item.id !== song.id));
    this.announcement.set(`Đã thêm bài ${song.title} vào vị trí ${this.tracks().length}.`);
  };

  protected readonly remove = (index: number) => {
    const song = this.tracks()[index];
    this.removedSongs.update((list) => [...list, song]);
    this.tracks.update((list) => list.filter((_, i) => i !== index));
    this.announcement.set(`Đã gỡ bài ${song.title} khỏi album.`);
  };

  /** Chuyển bài ở vị trí from sang vị trí to (dùng cho cả nút lên / xuống và kéo thả). */
  protected readonly move = (from: number, to: number) => {
    const list = [...this.tracks()];
    if (from === to || to < 0 || to >= list.length) {
      return;
    }
    const [song] = list.splice(from, 1);
    list.splice(to, 0, song);
    this.tracks.set(list);
    this.announcement.set(`Đã chuyển bài ${song.title} tới vị trí ${to + 1}.`);
  };

  // Kéo thả bằng HTML5 drag & drop gốc của trình duyệt (không cần thêm thư viện).
  protected readonly onDragStart = (event: DragEvent, index: number) => {
    this.dragIndex.set(index);
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  };

  // Phải chặn mặc định ở dragover thì trình duyệt mới cho thả vào dòng này.
  protected readonly onDragOver = (event: DragEvent, index: number) => {
    if (this.dragIndex() === null) {
      return;
    }
    event.preventDefault();
    this.dropIndex.set(index);
  };

  protected readonly onDrop = (event: DragEvent, index: number) => {
    event.preventDefault();
    const from = this.dragIndex();
    if (from !== null) {
      this.move(from, index);
    }
    this.resetDrag();
  };

  protected readonly resetDrag = () => {
    this.dragIndex.set(null);
    this.dropIndex.set(null);
  };
}
