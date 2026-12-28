import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { GenreAdminService } from '../../../core/admin/genre-admin.service';
import { JamendoAdminService } from '../../../core/admin/jamendo-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import { JamendoSearchResult, JamendoTrack } from '../../../core/models/jamendo';
import { formatDuration } from '../../../shared/utils/format-duration';

// Bội số của 4 để lưới 4 cột không bị lẻ hàng.
const PAGE_SIZE = 12;

// Các nút "Thể loại nhanh" của mẫu Stitch; value là tag tiếng Anh của Jamendo.
const QUICK_TAGS = [
  { value: 'synthwave', label: 'Synthwave' },
  { value: 'rock', label: 'Rock' },
  { value: 'pop', label: 'Pop' },
  { value: 'electronic', label: 'Electronic' },
  { value: 'ambient', label: 'Ambient' },
];

interface JamendoQuery {
  keyword: string;
  tag: string;
  pageIndex: number;
}

/**
 * Khối "Nhập từ Jamendo" của mẫu Stitch "Quản lý bài hát & Jamendo": tìm bài trên Jamendo, nghe thử,
 * nhập từng bài hoặc nhiều bài đã chọn vào một thể loại của SoundSpace.
 * Bỏ phần chưa có dữ liệu của mẫu: cấu hình API key trên web (client_id nằm trong appsettings của backend),
 * kiểm tra kết nối, độ trễ API, tổng số kết quả (Jamendo không trả), thêm bộ lọc.
 * Chỉ gọi Jamendo khi admin bấm tìm, không tự gọi lúc mở trang (Jamendo giới hạn số request mỗi tháng).
 */
@Component({
  selector: 'app-jamendo-import',
  template: `
    <section
      aria-labelledby="jamendo-heading"
      class="relative overflow-hidden rounded-2xl border border-secondary/30 bg-linear-to-br from-surface-container-low via-surface-container to-surface-container-high p-6 shadow-2xl sm:p-8"
    >
      <div
        class="pointer-events-none absolute top-0 right-0 h-96 w-96 rounded-full bg-secondary/10 blur-3xl"
      ></div>

      <div class="relative flex flex-col gap-6">
        <div class="flex items-center gap-3">
          <span
            class="material-symbols-outlined flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container"
            aria-hidden="true"
            >cloud_download</span
          >
          <div>
            <h2 id="jamendo-heading" class="font-headline-md text-on-surface">Nhập từ Jamendo</h2>
            <p class="mt-0.5 text-body-md text-on-surface-variant">
              Nhạc Creative Commons do Jamendo cung cấp, chỉ dùng cho mục đích phi thương mại. Bài
              nhập vào được phát trực tiếp từ Jamendo.
            </p>
          </div>
        </div>

        <!-- Tìm kiếm + thể loại nhanh -->
        <div class="flex flex-col gap-4 rounded-xl bg-surface/60 p-4">
          <form
            role="search"
            class="flex flex-col gap-3 md:flex-row"
            (submit)="search($event, keywordInput.value)"
          >
            <div class="relative flex-1">
              <label for="jamendo-search" class="sr-only">Tìm bài hát trên Jamendo</label>
              <span
                class="material-symbols-outlined pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px]! text-outline"
                aria-hidden="true"
                >search</span
              >
              <input
                #keywordInput
                id="jamendo-search"
                type="search"
                placeholder="Tên bài hát, nghệ sĩ hoặc từ khoá (để trống = bài phổ biến nhất)..."
                class="w-full rounded-xl bg-surface-container py-2.5 pr-4 pl-11 text-on-surface placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              class="flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-2.5 font-label-md text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
            >
              <span class="material-symbols-outlined text-[20px]!" aria-hidden="true"
                >travel_explore</span
              >
              Tìm trên Jamendo
            </button>
          </form>
          <div role="group" aria-label="Thể loại nhanh" class="flex flex-wrap items-center gap-2">
            <span class="mr-2 text-body-sm text-on-surface-variant">Thể loại nhanh:</span>
            @for (item of quickTags; track item.value) {
              <button
                type="button"
                [attr.aria-pressed]="query()?.tag === item.value"
                class="rounded-full px-3 py-1.5 font-label-sm transition-colors focus-visible:outline-2 focus-visible:outline-secondary"
                [class]="
                  query()?.tag === item.value
                    ? 'bg-secondary text-on-secondary'
                    : 'bg-surface-variant text-on-surface-variant hover:bg-surface-bright hover:text-on-surface'
                "
                (click)="toggleTag(item.value, keywordInput.value)"
              >
                {{ item.label }}
              </button>
            }
          </div>
        </div>

        <!-- Tuỳ chọn áp dụng cho mọi bài được nhập -->
        <div class="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div class="flex flex-col gap-2">
            <label for="jamendo-genre" class="font-label-md text-on-surface-variant"
              >Nhập vào thể loại <span class="text-error" aria-hidden="true">*</span></label
            >
            <select
              #genreSelect
              id="jamendo-genre"
              [value]="genreId()"
              [attr.aria-invalid]="genreMissing()"
              aria-describedby="jamendo-genre-error"
              class="min-w-60 rounded-xl bg-surface-container px-4 py-2.5 font-label-md text-on-surface focus:ring-2 focus:ring-secondary focus:outline-none aria-invalid:ring-2 aria-invalid:ring-error"
              (change)="setGenre(genreSelect.value)"
            >
              <option value="">
                {{ genres.isLoading() ? 'Đang tải thể loại...' : '-- Chọn thể loại --' }}
              </option>
              @for (genre of genres.hasValue() ? genres.value() : []; track genre.id) {
                <option [value]="genre.id">
                  {{ genre.name }}{{ genre.isActive ? '' : ' (đang ẩn)' }}
                </option>
              }
            </select>
          </div>
          <label class="flex cursor-pointer items-center gap-2.5 py-2.5 text-body-md">
            <input
              #visibleInput
              type="checkbox"
              class="h-4 w-4 accent-secondary"
              [checked]="isVisible()"
              (change)="isVisible.set(visibleInput.checked)"
            />
            Hiển thị cho người nghe ngay sau khi nhập
          </label>
          <div id="jamendo-genre-error" class="w-full empty:hidden">
            @if (genreMissing()) {
              <p role="alert" class="text-body-sm text-error">
                Vui lòng chọn thể loại trước khi nhập bài.
              </p>
            }
            @if (genres.error()) {
              <p role="alert" class="text-body-sm text-error">
                Không tải được danh sách thể loại.
                <button type="button" class="underline" (click)="genres.reload()">Thử lại</button>
              </p>
            }
          </div>
        </div>

        @if (notice(); as message) {
          <p role="status" class="flex items-center gap-2 text-body-md text-secondary">
            <span class="material-symbols-outlined text-lg!" aria-hidden="true">check_circle</span>
            {{ message }}
          </p>
        }
        @if (problems().length) {
          <ul
            role="alert"
            class="space-y-1 rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-body-md text-on-error-container"
          >
            @for (message of problems(); track $index) {
              <li>{{ message }}</li>
            }
          </ul>
        }

        <!-- Kết quả -->
        @if (tracks.error()) {
          <div role="alert" class="flex flex-col items-center gap-3 py-8 text-center">
            <span class="material-symbols-outlined text-4xl! text-error" aria-hidden="true"
              >error</span
            >
            <p class="text-body-md text-on-surface-variant">{{ searchError() }}</p>
            <button
              type="button"
              class="rounded-xl bg-surface-container-high px-4 py-2 font-label-md text-on-surface hover:bg-surface-bright focus-visible:outline-2 focus-visible:outline-secondary"
              (click)="tracks.reload()"
            >
              Thử lại
            </button>
          </div>
        } @else if (page(); as data) {
          <div class="flex flex-col gap-4" [attr.aria-busy]="tracks.isLoading()">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="font-headline-sm text-on-surface" aria-live="polite">
                {{
                  tracks.isLoading()
                    ? 'Đang tìm trên Jamendo...'
                    : 'Kết quả từ Jamendo (trang ' + data.pageIndex + ')'
                }}
              </h3>
              @if (selectableIds().length) {
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    [disabled]="importing()"
                    class="rounded-xl bg-surface-variant px-4 py-2 font-label-md text-on-surface transition-colors hover:bg-surface-bright focus-visible:outline-2 focus-visible:outline-secondary disabled:opacity-50"
                    (click)="toggleAll()"
                  >
                    {{ allSelected() ? 'Bỏ chọn tất cả' : 'Chọn tất cả trang này' }}
                  </button>
                  <button
                    type="button"
                    [disabled]="importing() || !selectedInPage().length"
                    class="flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 font-label-md text-on-secondary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    (click)="importTracks(selectedInPage())"
                  >
                    <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                      >library_add</span
                    >
                    {{
                      importing()
                        ? 'Đang nhập...'
                        : 'Nhập ' + selectedInPage().length + ' bài đã chọn'
                    }}
                  </button>
                </div>
              }
            </div>

            <ul
              class="grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-4"
              [class.opacity-60]="tracks.isLoading()"
            >
              @for (track of data.results; track track.id) {
                <li
                  class="group flex flex-col justify-between gap-3 rounded-xl border border-outline-variant/20 bg-surface-container-low p-3.5 transition-colors hover:border-secondary/50"
                >
                  <div class="relative aspect-square overflow-hidden rounded-lg">
                    @if (track.imageUrl) {
                      <img
                        [src]="track.imageUrl"
                        alt=""
                        loading="lazy"
                        class="h-full w-full object-cover"
                      />
                    } @else {
                      <span
                        class="flex h-full w-full items-center justify-center bg-surface-container-high text-outline"
                        aria-hidden="true"
                      >
                        <span class="material-symbols-outlined text-5xl!">music_note</span>
                      </span>
                    }
                    @if (!track.importedSongId) {
                      <label
                        class="absolute top-2 right-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-black/60"
                      >
                        <span class="sr-only">Chọn bài {{ track.name }}</span>
                        <input
                          type="checkbox"
                          class="h-4 w-4 accent-secondary"
                          [checked]="selectedIds().has(track.id)"
                          [disabled]="importing()"
                          (change)="toggleSelected(track.id)"
                        />
                      </label>
                    }
                    <button
                      type="button"
                      [attr.aria-label]="
                        (playingId() === track.id ? 'Dừng nghe thử ' : 'Nghe thử ') + track.name
                      "
                      class="absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-on-secondary shadow-lg transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                      (click)="togglePreview(track)"
                    >
                      <span class="material-symbols-outlined" aria-hidden="true">{{
                        playingId() === track.id ? 'pause' : 'play_arrow'
                      }}</span>
                    </button>
                  </div>
                  <div class="min-w-0">
                    <h4 class="truncate font-label-md text-on-surface" [title]="track.name">
                      {{ track.name }}
                    </h4>
                    <p class="truncate text-body-sm text-on-surface-variant">
                      {{ track.artistName }} • {{ formatDuration(track.durationSeconds) }}
                    </p>
                    @if (track.genres.length) {
                      <p class="mt-1 truncate text-body-sm text-outline">
                        {{ track.genres.join(', ') }}
                      </p>
                    }
                    <p class="mt-1 flex flex-wrap gap-x-3 text-body-sm">
                      @if (track.shareUrl) {
                        <a
                          [href]="track.shareUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          [attr.aria-label]="'Xem ' + track.name + ' trên Jamendo (mở tab mới)'"
                          class="text-secondary underline-offset-2 hover:underline"
                          >Xem trên Jamendo</a
                        >
                      }
                      @if (track.licenseUrl) {
                        <a
                          [href]="track.licenseUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          [attr.aria-label]="'Giấy phép của ' + track.name + ' (mở tab mới)'"
                          class="text-secondary underline-offset-2 hover:underline"
                          >Giấy phép</a
                        >
                      }
                    </p>
                  </div>
                  @if (track.importedSongId) {
                    <p
                      class="flex items-center justify-center gap-1.5 rounded-lg bg-secondary/15 py-2 font-label-sm text-secondary"
                    >
                      <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                        >check_circle</span
                      >
                      Đã nhập
                    </p>
                  } @else {
                    <button
                      type="button"
                      [disabled]="importing()"
                      [attr.aria-label]="'Nhập ' + track.name + ' vào SoundSpace'"
                      class="flex w-full items-center justify-center gap-1.5 rounded-lg bg-surface-variant py-2 font-label-sm text-on-surface transition-colors hover:bg-secondary hover:text-on-secondary focus-visible:outline-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-50"
                      (click)="importTracks([track.id])"
                    >
                      <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
                        >library_add</span
                      >
                      Nhập vào SoundSpace
                    </button>
                  }
                </li>
              } @empty {
                <li class="py-8 text-center text-body-md text-on-surface-variant sm:col-span-full">
                  Không tìm thấy bài nào trên Jamendo.
                </li>
              }
            </ul>

            @if (data.pageIndex > 1 || data.hasMore) {
              <nav aria-label="Phân trang Jamendo" class="flex items-center justify-end gap-2">
                <button
                  type="button"
                  [disabled]="data.pageIndex <= 1 || tracks.isLoading() || importing()"
                  class="rounded-lg bg-surface-variant px-3 py-1.5 font-label-md text-on-surface transition-colors hover:bg-surface-bright focus-visible:outline-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  (click)="goToPage(data.pageIndex - 1)"
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  [disabled]="!data.hasMore || tracks.isLoading() || importing()"
                  class="rounded-lg bg-surface-variant px-3 py-1.5 font-label-md text-on-surface transition-colors hover:bg-surface-bright focus-visible:outline-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  (click)="goToPage(data.pageIndex + 1)"
                >
                  Trang sau
                </button>
              </nav>
            }
          </div>
        } @else {
          <p role="status" class="py-4 text-center text-body-md text-on-surface-variant">
            {{
              tracks.isLoading()
                ? 'Đang tìm trên Jamendo...'
                : 'Nhập từ khoá hoặc bấm một thể loại nhanh để tìm nhạc trên Jamendo.'
            }}
          </p>
        }
      </div>

      <!-- Một thẻ audio dùng chung nên mỗi lúc chỉ nghe thử được một bài -->
      <audio #player (ended)="playingId.set(null)"></audio>
    </section>
  `,
})
export class JamendoImport {
  private readonly jamendoService = inject(JamendoAdminService);
  private readonly genreService = inject(GenreAdminService);

  /** Vừa nhập được ít nhất một bài: trang cha tải lại bảng và số liệu. */
  readonly imported = output<void>();

  protected readonly quickTags = QUICK_TAGS;
  protected readonly formatDuration = formatDuration;

  // undefined = chưa tìm lần nào (rxResource không gọi API).
  protected readonly query = signal<JamendoQuery | undefined>(undefined);
  protected readonly tracks = rxResource({
    params: () => this.query(),
    stream: ({ params }) =>
      this.jamendoService.searchTracks(params.keyword, params.tag, params.pageIndex, PAGE_SIZE),
  });
  protected readonly genres = rxResource({ stream: () => this.genreService.getAllGenres() });

  // Giữ kết quả cũ trong lúc tải kết quả mới để lưới không bị nháy trống.
  protected readonly page = linkedSignal<
    JamendoSearchResult | undefined,
    JamendoSearchResult | undefined
  >({
    source: () => (this.tracks.hasValue() ? this.tracks.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly searchError = computed(() => getApiErrors(this.tracks.error())[0]);

  protected readonly genreId = signal('');
  protected readonly genreMissing = signal(false);
  protected readonly isVisible = signal(true);

  // Các bài đang chọn; tìm lại hoặc sang trang khác thì bỏ chọn hết.
  protected readonly selectedIds = linkedSignal<JamendoQuery | undefined, ReadonlySet<string>>({
    source: this.query,
    computation: () => new Set(),
  });
  // Các bài trong trang chưa nhập (chọn được), và những bài trong đó đang được chọn.
  protected readonly selectableIds = computed(() =>
    (this.page()?.results ?? []).filter((track) => !track.importedSongId).map((track) => track.id),
  );
  protected readonly selectedInPage = computed(() =>
    this.selectableIds().filter((id) => this.selectedIds().has(id)),
  );
  protected readonly allSelected = computed(
    () => this.selectedInPage().length === this.selectableIds().length,
  );

  protected readonly importing = signal(false);
  protected readonly notice = signal<string | null>(null);
  /** Lỗi nhập / nghe thử và lý do các bài bị bỏ qua. */
  protected readonly problems = signal<string[]>([]);

  protected readonly playingId = signal<string | null>(null);
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');

  constructor() {
    // Thẻ audio bị gỡ khỏi trang vẫn phát tiếp, nên phải tự dừng khi rời trang.
    inject(DestroyRef).onDestroy(() => this.stopPreview());
  }

  protected readonly search = (event: Event, keyword: string) => {
    event.preventDefault();
    this.runQuery({ keyword: keyword.trim(), tag: this.query()?.tag ?? '', pageIndex: 1 });
  };

  /** Bấm lại thể loại đang chọn thì bỏ lọc theo thể loại. */
  protected readonly toggleTag = (tag: string, keyword: string) =>
    this.runQuery({
      keyword: keyword.trim(),
      tag: this.query()?.tag === tag ? '' : tag,
      pageIndex: 1,
    });

  protected readonly goToPage = (pageIndex: number) => {
    const query = this.query();
    if (query) {
      this.runQuery({ ...query, pageIndex });
    }
  };

  protected readonly setGenre = (genreId: string) => {
    this.genreId.set(genreId);
    this.genreMissing.set(false);
  };

  protected readonly toggleSelected = (id: string) =>
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  protected readonly toggleAll = () =>
    this.selectedIds.set(new Set(this.allSelected() ? [] : this.selectableIds()));

  protected readonly importTracks = async (trackIds: string[]) => {
    this.notice.set(null);
    this.problems.set([]);
    if (!this.genreId()) {
      this.genreMissing.set(true);
      return;
    }

    this.importing.set(true);
    try {
      const result = await firstValueFrom(
        this.jamendoService.importTracks({
          trackIds,
          genreId: this.genreId(),
          isVisible: this.isVisible(),
        }),
      );
      this.problems.set(result.skippedMessages);
      if (result.importedSongIds.length) {
        this.notice.set(`Đã nhập ${result.importedSongIds.length} bài vào SoundSpace.`);
        this.imported.emit();
      }
      // Tải lại để các bài vừa nhập chuyển sang "Đã nhập".
      this.tracks.reload();
    } catch (error) {
      this.problems.set(getApiErrors(error));
    } finally {
      this.importing.set(false);
    }
  };

  protected readonly togglePreview = async (track: JamendoTrack) => {
    if (this.playingId() === track.id) {
      this.stopPreview();
      return;
    }

    const player = this.player()?.nativeElement;
    if (!player) {
      return;
    }
    player.src = track.audioUrl;
    this.playingId.set(track.id);
    try {
      await player.play();
    } catch {
      // Bấm dừng / chuyển bài khi chưa tải xong cũng vào đây: chỉ báo lỗi nếu vẫn đang chờ đúng bài này.
      if (this.playingId() === track.id) {
        this.playingId.set(null);
        this.problems.set([`Không nghe thử được "${track.name}".`]);
      }
    }
  };

  private readonly runQuery = (query: JamendoQuery) => {
    this.stopPreview();
    this.notice.set(null);
    this.problems.set([]);
    this.query.set(query);
  };

  private readonly stopPreview = () => {
    this.playingId.set(null);
    this.player()?.nativeElement.pause();
  };
}
