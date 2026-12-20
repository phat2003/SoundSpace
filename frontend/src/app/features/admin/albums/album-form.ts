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
import { form, FormField, FormRoot, maxLength, pattern, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlbumAdminService } from '../../../core/admin/album-admin.service';
import { ArtistAdminService } from '../../../core/admin/artist-admin.service';
import { MediaAdminService } from '../../../core/admin/media-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import {
  Album,
  ALBUM_TYPES,
  AlbumSong,
  AlbumType,
  CreateUpdateAlbumRequest,
} from '../../../core/models/album';
import { slugify } from '../../../shared/utils/slugify';
import { FieldError } from '../../auth/field-error';
import { FormAlert } from '../../auth/form-alert';
import { ImageUploadField } from '../image-upload-field';
import { AlbumTracklist } from './album-tracklist';

const DESCRIPTION_MAX_LENGTH = 2000;

// Model của form: các ô dùng chuỗi ('' thay cho null; loại album để dạng chuỗi vì <select> luôn trả chuỗi),
// đổi lại đúng kiểu khi gửi API. Ngày phát hành API trả "2026-11-01T00:00:00Z", ô date cần "2026-11-01".
const toFormModel = (album: Album | null) => ({
  title: album?.title ?? '',
  slug: album?.slug ?? '',
  artistId: album?.artistId ?? '',
  type: String(album?.type ?? 2),
  description: album?.description ?? '',
  coverImageUrl: album?.coverImageUrl ?? '',
  releaseDate: album?.releaseDate?.slice(0, 10) ?? '',
  isActive: album?.isActive ?? true,
});

const INPUT_CLASS =
  'w-full rounded-xl bg-surface-container px-4 py-3 text-on-surface transition-all placeholder:text-outline focus:ring-2 focus:ring-secondary focus:outline-none aria-invalid:ring-2 aria-invalid:ring-error';

/**
 * Trang Thêm / Sửa album (/admin/albums/new, /admin/albums/:id/edit) theo mẫu Stitch "Thêm / Sửa album":
 * cột trái là thông tin cơ bản + danh sách bài hát, cột phải là ảnh bìa; nút lưu nằm trên thanh đầu trang.
 * Bỏ phần ngoài MVP của mẫu: lưu bản nháp / xác nhận phát hành (chỉ có công tắc hiển thị), kênh phân phối,
 * bản quyền & mã ISRC, loại "Live Album". Lưu = lưu thông tin album rồi lưu danh sách bài (nếu có thay đổi).
 */
@Component({
  selector: 'app-album-form',
  imports: [
    AlbumTracklist,
    FieldError,
    FormAlert,
    FormField,
    FormRoot,
    ImageUploadField,
    RouterLink,
  ],
  host: { class: 'flex w-full flex-col' },
  template: `
    <!-- Thanh đầu trang dính dưới header (cao 64px) để nút lưu luôn trong tầm tay khi danh sách bài dài -->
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
            <a routerLink="/admin/albums" class="hover:text-on-surface">Album</a>
            <span class="material-symbols-outlined text-[14px]!" aria-hidden="true"
              >chevron_right</span
            >
            <span class="text-secondary" aria-current="page">{{ pageTitle() }}</span>
          </nav>
          <h1 class="mt-1 font-headline-lg text-on-surface">{{ pageTitle() }}</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:gap-3">
          <a
            routerLink="/admin/albums"
            class="flex items-center gap-1.5 rounded-xl bg-surface-container px-4 py-2.5 font-label-md text-on-surface transition-all hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <span class="material-symbols-outlined text-[18px]!" aria-hidden="true"
              >arrow_back</span
            >
            Quay lại
          </a>
          <a
            routerLink="/admin/albums"
            class="rounded-xl bg-surface-container px-4 py-2.5 font-label-md text-on-surface-variant transition-all hover:bg-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary max-sm:hidden"
          >
            Huỷ bỏ
          </a>
          <!-- Nằm ngoài thẻ form nên dùng thuộc tính form="album-form" để vẫn gửi được form -->
          <button
            type="submit"
            form="album-form"
            [disabled]="!formReady() || albumForm().submitting()"
            class="flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 font-label-md text-on-primary shadow-[0_0_16px_rgba(208,188,255,0.35)] transition-all hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">save</span>
            {{
              albumForm().submitting() ? 'Đang lưu...' : isEdit() ? 'Lưu thay đổi' : 'Thêm album'
            }}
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
          (click)="reload()"
        >
          Thử lại
        </button>
      </div>
    } @else if (!formReady()) {
      <div
        class="mx-auto mt-space-lg grid w-full max-w-7xl animate-pulse grid-cols-1 gap-space-lg px-space-md sm:px-space-lg lg:grid-cols-12"
        aria-busy="true"
      >
        <span class="sr-only">Đang tải thông tin album...</span>
        <div class="h-96 rounded-2xl bg-surface-container-low lg:col-span-8"></div>
        <div class="h-96 rounded-2xl bg-surface-container-low lg:col-span-4"></div>
      </div>
    } @else {
      <form
        id="album-form"
        [formRoot]="albumForm"
        class="mx-auto grid w-full max-w-7xl grid-cols-1 gap-space-lg px-space-md py-space-lg sm:px-space-lg lg:grid-cols-12"
      >
        @if (serverErrors().length) {
          <div class="lg:col-span-12">
            <app-form-alert [messages]="serverErrors()" />
          </div>
        }

        <!-- Cột trái: thông tin cơ bản + danh sách bài -->
        <div class="flex flex-col gap-space-lg lg:col-span-8">
          <section
            aria-labelledby="album-basic-heading"
            class="relative overflow-hidden rounded-2xl bg-surface-container-low p-space-lg shadow-xl"
          >
            <div
              class="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-primary/5 blur-3xl"
            ></div>
            <div class="relative mb-space-lg flex flex-wrap items-center justify-between gap-3">
              <h2
                id="album-basic-heading"
                class="flex items-center gap-2 font-headline-md text-on-surface"
              >
                <span class="material-symbols-outlined text-primary" aria-hidden="true">info</span>
                Thông tin cơ bản album
              </h2>
              <label class="flex cursor-pointer items-center gap-3">
                <span class="text-body-sm text-on-surface-variant">Hiển thị công khai</span>
                <input
                  type="checkbox"
                  role="switch"
                  class="peer sr-only"
                  [formField]="albumForm.isActive"
                />
                <span
                  class="relative h-6 w-11 shrink-0 rounded-full bg-surface-container-high transition-colors peer-checked:bg-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
                  aria-hidden="true"
                ></span>
              </label>
            </div>

            <div class="relative grid grid-cols-1 gap-space-md md:grid-cols-2">
              <div class="flex flex-col gap-2 md:col-span-2">
                <label for="album-title" class="font-label-md text-on-surface-variant"
                  >Tiêu đề album <span class="text-error" aria-hidden="true">*</span></label
                >
                <input
                  id="album-title"
                  type="text"
                  placeholder="Ví dụ: m-tp M-TP"
                  [formField]="albumForm.title"
                  [attr.aria-invalid]="albumForm.title().touched() && albumForm.title().invalid()"
                  aria-describedby="album-title-error"
                  [class]="inputClass"
                  (input)="onTitleInput($any($event.target).value)"
                />
                <app-field-error [field]="albumForm.title" id="album-title-error" />
              </div>

              <div class="flex flex-col gap-2">
                <label for="album-slug" class="font-label-md text-on-surface-variant"
                  >Đường dẫn (slug) <span class="text-error" aria-hidden="true">*</span></label
                >
                <div class="flex">
                  <span
                    class="inline-flex items-center rounded-l-xl bg-surface-variant px-3 text-body-sm text-on-surface-variant"
                    aria-hidden="true"
                    >/album/</span
                  >
                  <input
                    id="album-slug"
                    type="text"
                    placeholder="m-tp-m-tp"
                    [formField]="albumForm.slug"
                    [attr.aria-invalid]="albumForm.slug().touched() && albumForm.slug().invalid()"
                    aria-describedby="album-slug-hint album-slug-error"
                    [class]="inputClass + ' rounded-l-none'"
                    (input)="onSlugInput($any($event.target).value)"
                  />
                </div>
                <p id="album-slug-hint" class="text-body-sm text-outline">
                  Tự tạo theo tiêu đề. Chỉ chữ thường không dấu, số và "-".
                </p>
                <app-field-error [field]="albumForm.slug" id="album-slug-error" />
              </div>

              <div class="flex flex-col gap-2">
                <label for="album-type" class="font-label-md text-on-surface-variant"
                  >Phân loại phát hành</label
                >
                <select id="album-type" [formField]="albumForm.type" [class]="inputClass">
                  @for (item of albumTypes; track item.value) {
                    <option [value]="item.value.toString()">{{ item.label }}</option>
                  }
                </select>
              </div>

              <div class="flex flex-col gap-2">
                <label for="album-artist" class="font-label-md text-on-surface-variant"
                  >Nghệ sĩ chính <span class="text-error" aria-hidden="true">*</span></label
                >
                <div class="relative">
                  @if (selectedArtist()?.avatarUrl; as avatarUrl) {
                    <img
                      [src]="avatarUrl"
                      alt=""
                      class="pointer-events-none absolute top-1/2 left-3 h-6 w-6 -translate-y-1/2 rounded-full object-cover"
                    />
                  }
                  <select
                    id="album-artist"
                    [formField]="albumForm.artistId"
                    [attr.aria-invalid]="
                      albumForm.artistId().touched() && albumForm.artistId().invalid()
                    "
                    aria-describedby="album-artist-error"
                    [class]="inputClass"
                    [class.pl-11]="!!selectedArtist()?.avatarUrl"
                  >
                    <option value="">
                      {{ artists.isLoading() ? 'Đang tải nghệ sĩ...' : '-- Chọn nghệ sĩ --' }}
                    </option>
                    @for (artist of artists.value() ?? []; track artist.id) {
                      <option [value]="artist.id">
                        {{ artist.name }}{{ artist.isActive ? '' : ' (đang ẩn)' }}
                      </option>
                    }
                  </select>
                </div>
                @if (artists.error()) {
                  <p role="alert" class="text-body-sm text-error">
                    Không tải được danh sách nghệ sĩ.
                    <button type="button" class="underline" (click)="artists.reload()">
                      Thử lại
                    </button>
                  </p>
                }
                <app-field-error [field]="albumForm.artistId" id="album-artist-error" />
              </div>

              <div class="flex flex-col gap-2">
                <label for="album-release-date" class="font-label-md text-on-surface-variant"
                  >Ngày phát hành</label
                >
                <input
                  id="album-release-date"
                  type="date"
                  [formField]="albumForm.releaseDate"
                  [class]="inputClass + ' scheme-dark'"
                />
              </div>

              <div class="flex flex-col gap-2 md:col-span-2">
                <label for="album-description" class="font-label-md text-on-surface-variant"
                  >Mô tả / Ghi chú phát hành</label
                >
                <textarea
                  id="album-description"
                  rows="3"
                  placeholder="Giới thiệu ngắn về album: chủ đề, phong cách, câu chuyện phía sau..."
                  [formField]="albumForm.description"
                  [attr.aria-invalid]="
                    albumForm.description().touched() && albumForm.description().invalid()
                  "
                  aria-describedby="album-description-count album-description-error"
                  [class]="inputClass + ' resize-y'"
                ></textarea>
                <p
                  id="album-description-count"
                  class="text-right text-body-sm"
                  [class]="
                    model().description.length > descriptionMaxLength
                      ? 'text-error'
                      : 'text-outline'
                  "
                >
                  {{ model().description.length }}/{{ descriptionMaxLength }} ký tự
                </p>
                <app-field-error [field]="albumForm.description" id="album-description-error" />
              </div>
            </div>
          </section>

          <app-album-tracklist [(tracks)]="tracks" [disabled]="albumForm().submitting()" />
        </div>

        <!-- Cột phải: ảnh bìa -->
        <div class="flex flex-col gap-space-lg lg:col-span-4">
          <section
            aria-labelledby="album-cover-heading"
            class="relative overflow-hidden rounded-2xl bg-surface-container-low p-space-lg shadow-xl"
          >
            <div
              class="pointer-events-none absolute -bottom-12 -left-12 h-48 w-48 rounded-full bg-secondary/5 blur-2xl"
            ></div>
            <h2
              id="album-cover-heading"
              class="relative mb-4 flex items-center gap-2 font-headline-md text-on-surface"
            >
              <span class="material-symbols-outlined text-secondary" aria-hidden="true">image</span>
              Ảnh bìa album
            </h2>
            <app-image-upload-field
              label="Ảnh bìa"
              folder="albums"
              heightClass="aspect-square"
              hintId="album-cover-hint"
              [url]="model().coverImageUrl"
              [disabled]="albumForm().submitting()"
              (urlChange)="onCoverChange($event)"
            />
          </section>
        </div>
      </form>
    }
  `,
})
export class AlbumForm {
  private readonly albumService = inject(AlbumAdminService);
  private readonly artistService = inject(ArtistAdminService);
  private readonly mediaService = inject(MediaAdminService);
  private readonly router = inject(Router);

  /** Lấy từ tham số :id của route (withComponentInputBinding); không có = thêm mới. */
  readonly id = input<string>();

  protected readonly inputClass = INPUT_CLASS;
  protected readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;
  protected readonly albumTypes = ALBUM_TYPES;

  // Id album đang sửa. Thêm mới mà lưu thông tin được nhưng lỗi khi lưu danh sách bài thì gán id vừa tạo,
  // để lần bấm lưu tiếp theo là "sửa" album đó chứ không tạo thêm album trùng.
  private readonly albumId = linkedSignal(() => this.id());
  protected readonly isEdit = computed(() => !!this.albumId());
  protected readonly pageTitle = computed(() => (this.isEdit() ? 'Sửa album' : 'Thêm album mới'));

  // Chỉ gọi API khi có id trên route (params trả undefined thì rxResource không tải).
  protected readonly album = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.albumService.getAlbum(id),
  });
  protected readonly albumSongs = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.albumService.getAlbumSongs(id),
  });
  protected readonly artists = rxResource({ stream: () => this.artistService.getAllArtists() });

  /** Thêm mới thì sẵn sàng ngay; sửa thì chờ tải xong album + danh sách bài. */
  protected readonly formReady = computed(
    () => !this.id() || (this.album.hasValue() && this.albumSongs.hasValue()),
  );
  protected readonly loadError = computed(() => {
    const error = this.album.error() ?? this.albumSongs.error();
    return error ? getApiErrors(error)[0] : null;
  });

  // Tải xong album thì form lấy lại dữ liệu từ album.
  protected readonly model = linkedSignal(() =>
    toFormModel(this.album.hasValue() ? this.album.value() : null),
  );
  // Danh sách bài đang sửa trên giao diện, và danh sách id đã lưu trong database để biết có thay đổi không.
  protected readonly tracks = linkedSignal<AlbumSong[]>(() =>
    this.albumSongs.hasValue() ? this.albumSongs.value() : [],
  );
  private readonly savedTrackIds = linkedSignal<string[]>(() =>
    this.albumSongs.hasValue() ? this.albumSongs.value().map((song) => song.id) : [],
  );

  protected readonly selectedArtist = computed(() =>
    (this.artists.value() ?? []).find((artist) => artist.id === this.model().artistId),
  );

  protected readonly serverErrors = signal<string[]>([]);
  // Đang sửa thì giữ nguyên slug cũ; thêm mới thì slug chạy theo tiêu đề cho tới khi admin tự gõ slug.
  private readonly slugEdited = linkedSignal(() => this.isEdit());
  // Ảnh đã upload trong lần mở trang này nhưng chưa lưu vào album.
  private readonly pendingUploads = new Set<string>();

  // Quy tắc giống CreateUpdateAlbumRequest ở backend.
  protected readonly albumForm = form(
    this.model,
    (path) => {
      required(path.title, { message: 'Vui lòng nhập tên album.' });
      maxLength(path.title, 250, { message: 'Tên album tối đa 250 ký tự.' });

      required(path.slug, { message: 'Vui lòng nhập slug.' });
      maxLength(path.slug, 250, { message: 'Slug tối đa 250 ký tự.' });
      pattern(path.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, {
        message: 'Slug chỉ gồm chữ thường không dấu, số và dấu "-" (ví dụ: m-tp-m-tp).',
      });

      required(path.artistId, { message: 'Vui lòng chọn nghệ sĩ chính.' });

      maxLength(path.description, DESCRIPTION_MAX_LENGTH, { message: 'Mô tả tối đa 2000 ký tự.' });
    },
    {
      submission: {
        action: async () => {
          this.serverErrors.set([]);
          const value = this.model();
          const request: CreateUpdateAlbumRequest = {
            title: value.title.trim(),
            slug: value.slug,
            artistId: value.artistId,
            type: Number(value.type) as AlbumType,
            description: value.description.trim() || null,
            coverImageUrl: value.coverImageUrl || null,
            releaseDate: value.releaseDate || null,
            isActive: value.isActive,
          };
          const id = this.albumId();

          // Bước 1: lưu thông tin album.
          let saved: Album;
          try {
            saved = await firstValueFrom(
              id
                ? this.albumService.updateAlbum(id, request)
                : this.albumService.createAlbum(request),
            );
          } catch (error) {
            this.serverErrors.set(getApiErrors(error));
            return undefined;
          }
          // Ảnh bìa mới đã thuộc về album; ảnh cũ (nếu đổi) do API tự xoá.
          this.pendingUploads.clear();
          this.albumId.set(saved.id);

          // Bước 2: lưu danh sách bài, chỉ khi khác với danh sách đang có trong database.
          const trackIds = this.tracks().map((song) => song.id);
          if (trackIds.join() !== this.savedTrackIds().join()) {
            try {
              await firstValueFrom(this.albumService.updateAlbumSongs(saved.id, trackIds));
              this.savedTrackIds.set(trackIds);
            } catch (error) {
              this.serverErrors.set([
                `Đã lưu thông tin album nhưng chưa lưu được danh sách bài hát: ${getApiErrors(error)[0]}`,
              ]);
              return undefined;
            }
          }

          await this.router.navigateByUrl('/admin/albums', {
            state: {
              notice: id ? `Đã lưu album "${saved.title}".` : `Đã thêm album "${saved.title}".`,
            },
          });
          return undefined;
        },
      },
    },
  );

  constructor() {
    // Rời trang (Huỷ, Quay lại, bấm menu...) mà chưa lưu thì xoá ảnh vừa upload để không thành file rác.
    inject(DestroyRef).onDestroy(() => this.pendingUploads.forEach(this.deleteUpload));
  }

  protected readonly reload = () => {
    this.album.reload();
    this.albumSongs.reload();
  };

  protected readonly onTitleInput = (title: string) => {
    if (!this.slugEdited()) {
      this.albumForm.slug().value.set(slugify(title));
    }
  };

  // Xoá trắng slug thì quay lại chế độ tự sinh theo tiêu đề.
  protected readonly onSlugInput = (slug: string) => this.slugEdited.set(slug.trim() !== '');

  /** Đổi / bỏ ảnh bìa: ảnh cũ nếu là ảnh vừa upload (chưa lưu) thì xoá luôn trên R2. */
  protected readonly onCoverChange = (url: string) => {
    const oldUrl = this.model().coverImageUrl;
    if (oldUrl && this.pendingUploads.has(oldUrl)) {
      this.deleteUpload(oldUrl);
    }
    if (url) {
      this.pendingUploads.add(url);
    }
    this.albumForm.coverImageUrl().value.set(url);
  };

  // Lỗi thì bỏ qua (chỉ còn một file thừa trên R2).
  private readonly deleteUpload = (url: string) => {
    this.pendingUploads.delete(url);
    this.mediaService.deleteImage(url).subscribe({ error: () => undefined });
  };
}
