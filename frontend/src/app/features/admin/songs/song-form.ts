import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  pattern,
  required,
  validate,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlbumAdminService } from '../../../core/admin/album-admin.service';
import { ArtistAdminService } from '../../../core/admin/artist-admin.service';
import { GenreAdminService } from '../../../core/admin/genre-admin.service';
import { MediaAdminService } from '../../../core/admin/media-admin.service';
import { SongAdminService } from '../../../core/admin/song-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import { CreateUpdateSongRequest, JAMENDO_SOURCE, Song } from '../../../core/models/song';
import { slugify } from '../../../shared/utils/slugify';
import { FieldError } from '../../auth/field-error';
import { FormAlert } from '../../auth/form-alert';
import { ImageUploadField } from '../image-upload-field';
import { AudioPreview } from './audio-preview';
import { AudioUploadField, SongAudio } from './audio-upload-field';
import { SongArtistPicker } from './song-artist-picker';

const LYRICS_MAX_LENGTH = 10000;

// Model của form: các ô dùng chuỗi ('' thay cho null), đổi lại đúng kiểu khi gửi API.
// Ngày phát hành API trả "2026-11-01T00:00:00Z", ô date cần "2026-11-01".
const toFormModel = (song: Song | null) => ({
  title: song?.title ?? '',
  slug: song?.slug ?? '',
  artistIds: song?.artistIds ?? [],
  albumId: song?.albumId ?? '',
  genreId: song?.genreId ?? '',
  releaseDate: song?.releaseDate?.slice(0, 10) ?? '',
  audioFilePath: song?.audioFilePath ?? '',
  coverImageUrl: song?.coverImageUrl ?? '',
  lyrics: song?.lyrics ?? '',
  isVisible: song?.isVisible ?? true,
});

const INPUT_CLASS =
  'w-full rounded-xl bg-surface-container px-4 py-3 text-on-surface transition-all placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none aria-invalid:ring-2 aria-invalid:ring-error';
const CARD_CLASS =
  'relative overflow-hidden rounded-2xl bg-surface-container-low p-space-lg shadow-xl';

/**
 * Trang Thêm / Sửa bài hát (/admin/songs/new, /admin/songs/:id/edit) theo mẫu Stitch "Thêm / Sửa bài hát":
 * cột trái là thông tin cơ bản, file nhạc, lời bài hát; cột phải là ảnh bìa; nút lưu nằm trên thanh đầu trang.
 * Bỏ phần ngoài MVP của mẫu: lưu bản nháp / xác nhận phát hành (chỉ có công tắc hiển thị), nội dung nhạy cảm,
 * lời đồng bộ thời gian / nhập LRC, kênh phân phối, bản quyền & mã ISRC. File nhạc chỉ nhận MP3 tối đa 20 MB.
 * Bài nhập từ Jamendo sửa được thông tin nhưng không đổi được file nhạc (file nằm bên Jamendo).
 */
@Component({
  selector: 'app-song-form',
  imports: [
    AudioPreview,
    AudioUploadField,
    FieldError,
    FormAlert,
    FormField,
    FormRoot,
    ImageUploadField,
    RouterLink,
    SongArtistPicker,
  ],
  host: { class: 'flex w-full flex-col' },
  template: `
    <!-- Thanh đầu trang dính dưới header (cao 64px) để nút lưu luôn trong tầm tay -->
    <div
      class="sticky top-16 z-30 border-b border-outline-variant/20 bg-surface/90 backdrop-blur-md"
    >
      <div
        class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-space-md py-4 sm:px-space-lg"
      >
        <div>
          <nav aria-label="Đường dẫn" class="flex items-center gap-2 text-body-sm text-outline">
            <a routerLink="/admin" class="hover:text-on-surface">Quản trị</a>
            <span class="material-symbols-outlined text-[14px]!" aria-hidden="true"
              >chevron_right</span
            >
            <a routerLink="/admin/songs" class="hover:text-on-surface">Bài hát</a>
            <span class="material-symbols-outlined text-[14px]!" aria-hidden="true"
              >chevron_right</span
            >
            <span class="text-secondary" aria-current="page">{{ pageTitle() }}</span>
          </nav>
          <h1 class="mt-1 font-headline-lg text-on-surface">{{ pageTitle() }}</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:gap-3">
          <a
            routerLink="/admin/songs"
            class="flex items-center gap-1.5 rounded-xl bg-surface-container px-4 py-2.5 font-label-md text-on-surface transition-all hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
              >arrow_back</span
            >
            Quay lại
          </a>
          <!-- Nằm ngoài thẻ form nên dùng thuộc tính form="song-form" để vẫn gửi được form -->
          <button
            type="submit"
            form="song-form"
            [disabled]="!formReady() || audioUploading() || songForm().submitting()"
            class="flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 font-label-md text-on-primary shadow-[0_0_16px_rgba(208,188,255,0.35)] transition-all hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">save</span>
            {{ submitLabel() }}
          </button>
        </div>
      </div>
    </div>

    @if (loadError(); as message) {
      <div
        role="alert"
        class="mx-auto mt-space-lg flex w-[calc(100%-2rem)] max-w-7xl flex-col items-center gap-3 rounded-2xl bg-surface-container-low px-6 py-12 text-center"
      >
        <span class="material-symbols-outlined text-5xl! text-error" aria-hidden="true">error</span>
        <p class="text-body-lg text-on-surface-variant">{{ message }}</p>
        <button
          type="button"
          class="rounded-xl bg-surface-container-high px-4 py-2 font-label-md text-on-surface hover:bg-surface-bright focus-visible:outline-2 focus-visible:outline-secondary"
          (click)="song.reload()"
        >
          Thử lại
        </button>
      </div>
    } @else if (!formReady()) {
      <div
        class="mx-auto mt-space-lg grid w-full max-w-7xl animate-pulse grid-cols-1 gap-space-lg px-space-md sm:px-space-lg lg:grid-cols-12"
        aria-busy="true"
      >
        <span class="sr-only">Đang tải thông tin bài hát...</span>
        <div class="h-96 rounded-2xl bg-surface-container-low lg:col-span-8"></div>
        <div class="h-96 rounded-2xl bg-surface-container-low lg:col-span-4"></div>
      </div>
    } @else {
      <form
        id="song-form"
        [formRoot]="songForm"
        class="mx-auto grid w-full max-w-7xl grid-cols-1 gap-space-lg px-space-md py-space-lg sm:px-space-lg lg:grid-cols-12"
      >
        @if (serverErrors().length) {
          <div class="lg:col-span-12">
            <app-form-alert [messages]="serverErrors()" />
          </div>
        }

        <!-- Cột trái: thông tin cơ bản, file nhạc, lời bài hát -->
        <div class="flex flex-col gap-space-lg lg:col-span-8">
          <section aria-labelledby="song-basic-heading" [class]="cardClass">
            <div class="mb-space-lg flex flex-wrap items-center justify-between gap-3">
              <h2
                id="song-basic-heading"
                class="flex items-center gap-2 font-headline-md text-on-surface"
              >
                <span class="material-symbols-outlined text-primary" aria-hidden="true">info</span>
                Thông tin cơ bản bài hát
              </h2>
              <label class="flex cursor-pointer items-center gap-3">
                <span class="text-body-sm text-on-surface-variant">Hiển thị cho người nghe</span>
                <input
                  type="checkbox"
                  role="switch"
                  class="peer sr-only"
                  [formField]="songForm.isVisible"
                />
                <span
                  class="relative h-6 w-11 shrink-0 rounded-full bg-surface-container-high transition-colors peer-checked:bg-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
                  aria-hidden="true"
                ></span>
              </label>
            </div>

            <div class="grid grid-cols-1 gap-space-md md:grid-cols-2">
              <div class="flex flex-col gap-2 md:col-span-2">
                <label for="song-title" class="font-label-md text-on-surface-variant"
                  >Tên bài hát <span class="text-error" aria-hidden="true">*</span></label
                >
                <input
                  #titleInput
                  id="song-title"
                  type="text"
                  placeholder="Ví dụ: Chúng ta của hiện tại"
                  [formField]="songForm.title"
                  [attr.aria-invalid]="songForm.title().touched() && songForm.title().invalid()"
                  aria-describedby="song-title-error"
                  [class]="inputClass"
                  (input)="onTitleInput(titleInput.value)"
                />
                <app-field-error [field]="songForm.title" id="song-title-error" />
              </div>

              <div class="flex flex-col gap-2 md:col-span-2">
                <label for="song-slug" class="font-label-md text-on-surface-variant"
                  >Đường dẫn (slug) <span class="text-error" aria-hidden="true">*</span></label
                >
                <div class="flex">
                  <span
                    class="inline-flex items-center rounded-l-xl bg-surface-variant px-3 text-body-sm text-on-surface-variant"
                    aria-hidden="true"
                    >/song/</span
                  >
                  <input
                    #slugInput
                    id="song-slug"
                    type="text"
                    placeholder="chung-ta-cua-hien-tai"
                    [formField]="songForm.slug"
                    [attr.aria-invalid]="songForm.slug().touched() && songForm.slug().invalid()"
                    aria-describedby="song-slug-hint song-slug-error"
                    [class]="inputClass + ' rounded-l-none'"
                    (input)="onSlugInput(slugInput.value)"
                  />
                </div>
                <p id="song-slug-hint" class="text-body-sm text-outline">
                  Tự tạo theo tên bài. Chỉ chữ thường không dấu, số và "-".
                </p>
                <app-field-error [field]="songForm.slug" id="song-slug-error" />
              </div>

              <div class="md:col-span-2">
                <app-song-artist-picker
                  [artistIds]="model().artistIds"
                  [artists]="artists.hasValue() ? artists.value() : []"
                  [loading]="artists.isLoading()"
                  [disabled]="songForm().submitting()"
                  [errorMessage]="artistError()"
                  (artistIdsChange)="songForm.artistIds().value.set($event)"
                />
              </div>

              <div class="flex flex-col gap-2">
                <label for="song-genre" class="font-label-md text-on-surface-variant"
                  >Thể loại <span class="text-error" aria-hidden="true">*</span></label
                >
                <select
                  id="song-genre"
                  [formField]="songForm.genreId"
                  [attr.aria-invalid]="songForm.genreId().touched() && songForm.genreId().invalid()"
                  aria-describedby="song-genre-error"
                  [class]="inputClass"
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
                <app-field-error [field]="songForm.genreId" id="song-genre-error" />
              </div>

              <div class="flex flex-col gap-2">
                <label for="song-release-date" class="font-label-md text-on-surface-variant"
                  >Ngày phát hành</label
                >
                <input
                  id="song-release-date"
                  type="date"
                  [formField]="songForm.releaseDate"
                  [class]="inputClass + ' scheme-dark'"
                />
              </div>

              <div class="flex flex-col gap-2 md:col-span-2">
                <label for="song-album" class="font-label-md text-on-surface-variant"
                  >Thuộc album</label
                >
                <select
                  id="song-album"
                  [formField]="songForm.albumId"
                  aria-describedby="song-album-hint"
                  [class]="inputClass"
                >
                  <option value="">
                    {{ albums.isLoading() ? 'Đang tải album...' : 'Single (không thuộc album)' }}
                  </option>
                  @for (album of albums.hasValue() ? albums.value() : []; track album.id) {
                    <option [value]="album.id">{{ album.title }} — {{ album.artistName }}</option>
                  }
                </select>
                <p id="song-album-hint" class="text-body-sm text-outline">
                  Chọn album khác thì bài được xếp cuối album đó. Đổi thứ tự bài ở trang Sửa album.
                </p>
              </div>

              @if (artists.error() || genres.error() || albums.error()) {
                <p role="alert" class="text-body-sm text-error md:col-span-2">
                  Không tải được danh sách nghệ sĩ, thể loại hoặc album.
                  <button type="button" class="underline" (click)="reloadOptions()">Thử lại</button>
                </p>
              }
            </div>
          </section>

          <section aria-labelledby="song-audio-heading" [class]="cardClass">
            <h2
              id="song-audio-heading"
              class="mb-space-lg flex items-center gap-2 font-headline-md text-on-surface"
            >
              <span class="material-symbols-outlined text-secondary" aria-hidden="true"
                >audio_file</span
              >
              File nhạc
              @if (!isJamendo()) {
                <span class="text-error" aria-hidden="true">*</span>
              }
            </h2>
            @if (jamendoSong(); as track) {
              <div class="flex flex-col gap-4">
                <p class="text-body-md text-on-surface-variant">
                  Bài này nhập từ Jamendo và phát trực tiếp từ Jamendo nên không đổi được file nhạc.
                </p>
                <p class="flex flex-wrap gap-x-4 text-body-md">
                  @if (track.externalUrl) {
                    <a
                      [href]="track.externalUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-secondary underline-offset-2 hover:underline"
                      >Xem trên Jamendo<span class="sr-only"> (mở tab mới)</span></a
                    >
                  }
                  @if (track.licenseUrl) {
                    <a
                      [href]="track.licenseUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-secondary underline-offset-2 hover:underline"
                      >Giấy phép<span class="sr-only"> (mở tab mới)</span></a
                    >
                  }
                </p>
                @if (track.externalAudioUrl) {
                  <app-audio-preview
                    [src]="track.externalAudioUrl"
                    [duration]="track.durationSeconds"
                  />
                }
              </div>
            } @else {
              <app-audio-upload-field
                [audio]="audio()"
                [previewUrl]="previewUrl()"
                [disabled]="songForm().submitting()"
                [(uploading)]="audioUploading"
                (audioChange)="onAudioChange($event)"
              />
              <app-field-error [field]="songForm.audioFilePath" id="song-audio-error" />
            }
          </section>

          <section aria-labelledby="song-lyrics-heading" [class]="cardClass">
            <h2
              id="song-lyrics-heading"
              class="mb-space-lg flex items-center gap-2 font-headline-md text-on-surface"
            >
              <span class="material-symbols-outlined text-primary" aria-hidden="true">lyrics</span>
              Lời bài hát
            </h2>
            <div class="flex flex-col gap-2">
              <label for="song-lyrics" class="font-label-md text-on-surface-variant"
                >Nội dung lời bài hát</label
              >
              <textarea
                id="song-lyrics"
                rows="10"
                placeholder="Nhập lời bài hát, mỗi câu một dòng..."
                [formField]="songForm.lyrics"
                [attr.aria-invalid]="songForm.lyrics().touched() && songForm.lyrics().invalid()"
                aria-describedby="song-lyrics-count song-lyrics-error"
                [class]="inputClass + ' resize-y'"
              ></textarea>
              <p
                id="song-lyrics-count"
                class="text-right text-body-sm"
                [class]="model().lyrics.length > lyricsMaxLength ? 'text-error' : 'text-outline'"
              >
                {{ model().lyrics.length }}/{{ lyricsMaxLength }} ký tự
              </p>
              <app-field-error [field]="songForm.lyrics" id="song-lyrics-error" />
            </div>
          </section>
        </div>

        <!-- Cột phải: ảnh bìa -->
        <div class="flex flex-col gap-space-lg lg:col-span-4">
          <section aria-labelledby="song-cover-heading" [class]="cardClass">
            <h2
              id="song-cover-heading"
              class="mb-4 flex items-center gap-2 font-headline-md text-on-surface"
            >
              <span class="material-symbols-outlined text-secondary" aria-hidden="true">image</span>
              Ảnh bìa bài hát
            </h2>
            <app-image-upload-field
              label="Ảnh bìa"
              folder="songs"
              heightClass="aspect-square"
              hintId="song-cover-hint"
              [url]="model().coverImageUrl"
              [disabled]="songForm().submitting()"
              (urlChange)="onCoverChange($event)"
            />
          </section>
        </div>
      </form>
    }
  `,
})
export class SongForm {
  private readonly songService = inject(SongAdminService);
  private readonly albumService = inject(AlbumAdminService);
  private readonly artistService = inject(ArtistAdminService);
  private readonly genreService = inject(GenreAdminService);
  private readonly mediaService = inject(MediaAdminService);
  private readonly router = inject(Router);

  /** Lấy từ tham số :id của route (withComponentInputBinding); không có = thêm mới. */
  readonly id = input<string>();

  protected readonly inputClass = INPUT_CLASS;
  protected readonly cardClass = CARD_CLASS;
  protected readonly lyricsMaxLength = LYRICS_MAX_LENGTH;
  protected readonly pageTitle = computed(() => (this.id() ? 'Sửa bài hát' : 'Thêm bài hát mới'));

  // Chỉ gọi API khi có id trên route (params trả undefined thì rxResource không tải).
  protected readonly song = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.songService.getSong(id),
  });
  protected readonly artists = rxResource({ stream: () => this.artistService.getAllArtists() });
  protected readonly genres = rxResource({ stream: () => this.genreService.getAllGenres() });
  protected readonly albums = rxResource({ stream: () => this.albumService.getAllAlbums() });

  private readonly savedSong = computed(() => (this.song.hasValue() ? this.song.value() : null));
  /** Bài đang sửa nếu là bài Jamendo, ngược lại null. */
  protected readonly jamendoSong = computed(() => {
    const song = this.savedSong();
    return song?.source === JAMENDO_SOURCE ? song : null;
  });
  protected readonly isJamendo = computed(() => this.jamendoSong() !== null);

  /** Thêm mới thì sẵn sàng ngay; sửa thì chờ tải xong bài hát. */
  protected readonly formReady = computed(() => !this.id() || this.song.hasValue());
  protected readonly loadError = computed(() =>
    this.song.error() ? getApiErrors(this.song.error())[0] : null,
  );

  // Tải xong bài hát thì form lấy lại dữ liệu từ bài hát.
  protected readonly model = linkedSignal(() => toFormModel(this.savedSong()));
  // Thông tin file nhạc đang gắn (tên, dung lượng, thời lượng); key của nó cũng nằm trong model để validate.
  protected readonly audio = linkedSignal<SongAudio | null>(() => {
    const song = this.savedSong();
    return song?.audioFilePath
      ? {
          key: song.audioFilePath,
          fileName: 'File nhạc hiện tại',
          sizeInBytes: song.audioFileSize,
          durationSeconds: song.durationSeconds,
          localUrl: null,
        }
      : null;
  });
  protected readonly audioUploading = signal(false);

  // Link nghe thử của file đã lưu: bucket nhạc là riêng tư nên phải xin API cấp link có hạn.
  private readonly savedStream = rxResource({
    params: () => (this.savedSong()?.audioFilePath ? this.id() : undefined),
    stream: ({ params: id }) => this.songService.getStreamUrl(id),
  });
  /** File vừa chọn thì nghe từ máy, file đã lưu thì nghe từ R2. */
  protected readonly previewUrl = computed(() => {
    const audio = this.audio();
    if (!audio) {
      return null;
    }
    return audio.localUrl ?? (this.savedStream.hasValue() ? this.savedStream.value().url : null);
  });

  protected readonly serverErrors = signal<string[]>([]);
  // Đang sửa thì giữ nguyên slug cũ; thêm mới thì slug chạy theo tên bài cho tới khi admin tự gõ slug.
  private readonly slugEdited = linkedSignal(() => !!this.id());
  // File đã upload trong lần mở trang này nhưng chưa lưu vào bài hát.
  private readonly pendingImages = new Set<string>();
  private readonly pendingAudios = new Set<string>();

  // Quy tắc giống CreateUpdateSongRequest ở backend.
  protected readonly songForm = form(
    this.model,
    (path) => {
      required(path.title, { message: 'Vui lòng nhập tên bài hát.' });
      maxLength(path.title, 250, { message: 'Tên bài hát tối đa 250 ký tự.' });

      required(path.slug, { message: 'Vui lòng nhập slug.' });
      maxLength(path.slug, 250, { message: 'Slug tối đa 250 ký tự.' });
      pattern(path.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, {
        message: 'Slug chỉ gồm chữ thường không dấu, số và dấu "-" (ví dụ: chung-ta-cua-hien-tai).',
      });

      validate(path.artistIds, ({ value }) =>
        value().length
          ? undefined
          : { kind: 'required', message: 'Vui lòng chọn ít nhất một nghệ sĩ.' },
      );
      required(path.genreId, { message: 'Vui lòng chọn thể loại.' });
      required(path.audioFilePath, {
        when: () => !this.isJamendo(),
        message: 'Vui lòng tải file nhạc lên.',
      });
      maxLength(path.lyrics, LYRICS_MAX_LENGTH, { message: 'Lời bài hát tối đa 10000 ký tự.' });
    },
    {
      submission: {
        action: async () => {
          this.serverErrors.set([]);
          const value = this.model();
          const request: CreateUpdateSongRequest = {
            title: value.title.trim(),
            slug: value.slug,
            genreId: value.genreId,
            albumId: value.albumId || null,
            artistIds: value.artistIds,
            audioFilePath: value.audioFilePath || null,
            // Bài Jamendo không có file trên R2: gửi lại thời lượng cũ cho hợp lệ, API không dùng tới.
            durationSeconds:
              this.audio()?.durationSeconds ?? Math.max(1, this.savedSong()?.durationSeconds ?? 0),
            coverImageUrl: value.coverImageUrl || null,
            lyrics: value.lyrics.trim() || null,
            releaseDate: value.releaseDate || null,
            isVisible: value.isVisible,
          };
          const id = this.id();

          let saved: Song;
          try {
            saved = await firstValueFrom(
              id ? this.songService.updateSong(id, request) : this.songService.createSong(request),
            );
          } catch (error) {
            this.serverErrors.set(getApiErrors(error));
            // Mất mạng / lỗi 5xx: không chắc database đã lưu hay chưa, nên không dọn file nữa
            // (thà thừa một file trên R2 còn hơn xoá nhầm file của bài đã lưu).
            if (
              !(error instanceof HttpErrorResponse) ||
              error.status === 0 ||
              error.status >= 500
            ) {
              this.clearPending();
            }
            return undefined;
          }

          // File mới đã thuộc về bài hát; file cũ (nếu đổi) do API tự xoá.
          this.clearPending();
          await this.router.navigateByUrl('/admin/songs', {
            state: {
              notice: id ? `Đã lưu bài "${saved.title}".` : `Đã thêm bài "${saved.title}".`,
            },
          });
          return undefined;
        },
      },
    },
  );

  protected readonly artistError = computed(() => {
    const field = this.songForm.artistIds();
    return field.touched() ? field.errors()[0]?.message : undefined;
  });

  protected readonly submitLabel = computed(() => {
    if (this.songForm().submitting()) {
      return 'Đang lưu...';
    }
    if (this.audioUploading()) {
      return 'Đang tải file...';
    }
    return this.id() ? 'Lưu thay đổi' : 'Thêm bài hát';
  });

  constructor() {
    // Rời trang (Quay lại, bấm menu...) mà chưa lưu thì xoá file vừa upload để không thành file rác.
    inject(DestroyRef).onDestroy(() => {
      this.pendingImages.forEach(this.deleteImage);
      this.pendingAudios.forEach(this.deleteAudio);
    });
  }

  protected readonly reloadOptions = () => {
    this.artists.reload();
    this.genres.reload();
    this.albums.reload();
  };

  protected readonly onTitleInput = (title: string) => {
    if (!this.slugEdited()) {
      this.songForm.slug().value.set(slugify(title));
    }
  };

  // Xoá trắng slug thì quay lại chế độ tự sinh theo tên bài.
  protected readonly onSlugInput = (slug: string) => this.slugEdited.set(slug.trim() !== '');

  /** Đổi / bỏ file nhạc: file cũ nếu vừa upload (chưa lưu) thì xoá luôn trên R2. */
  protected readonly onAudioChange = (audio: SongAudio | null) => {
    const oldKey = this.model().audioFilePath;
    if (this.pendingAudios.has(oldKey)) {
      this.deleteAudio(oldKey);
    }
    if (audio) {
      this.pendingAudios.add(audio.key);
    }
    this.audio.set(audio);
    this.songForm.audioFilePath().value.set(audio?.key ?? '');
  };

  /** Đổi / bỏ ảnh bìa: ảnh cũ nếu là ảnh vừa upload (chưa lưu) thì xoá luôn trên R2. */
  protected readonly onCoverChange = (url: string) => {
    const oldUrl = this.model().coverImageUrl;
    if (this.pendingImages.has(oldUrl)) {
      this.deleteImage(oldUrl);
    }
    if (url) {
      this.pendingImages.add(url);
    }
    this.songForm.coverImageUrl().value.set(url);
  };

  private readonly clearPending = () => {
    this.pendingImages.clear();
    this.pendingAudios.clear();
  };

  // Lỗi khi xoá thì bỏ qua (chỉ còn một file thừa trên R2).
  private readonly deleteImage = (url: string) => {
    this.pendingImages.delete(url);
    this.mediaService.deleteImage(url).subscribe({ error: () => undefined });
  };

  private readonly deleteAudio = (key: string) => {
    this.pendingAudios.delete(key);
    this.mediaService.deleteAudio(key).subscribe({ error: () => undefined });
  };
}
