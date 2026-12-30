import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MediaAdminService } from '../../../core/admin/media-admin.service';
import { getApiErrors } from '../../../core/http/api-error';
import { formatDuration } from '../../../shared/utils/format-duration';
import { readAudioDuration } from '../../../shared/utils/read-audio-duration';
import {
  AUDIO_EXTENSION,
  MAX_AUDIO_SIZE_MB,
  validateAudio,
} from '../../../shared/utils/validate-audio';
import { AudioPreview } from './audio-preview';

/** File nhạc đang gắn với bài hát trong form (vừa tải lên hoặc đã lưu trước đó). */
export interface SongAudio {
  /** Key trên R2, lưu vào audioFilePath. */
  key: string;
  fileName: string;
  sizeInBytes: number;
  durationSeconds: number;
  /** Link phát từ file trên máy (blob:), chỉ có khi vừa chọn file. */
  localUrl: string | null;
}

/**
 * Ô "Tệp âm thanh" của form bài hát theo mẫu Stitch "Thêm / Sửa bài hát": bấm hoặc kéo thả file MP3
 * → đọc thời lượng ngay trên trình duyệt → upload lên R2 → phát audioChange. Có trình nghe thử.
 * Việc xoá file đã upload mà không dùng nữa do form cha quyết định (giống ImageUploadField).
 */
@Component({
  selector: 'app-audio-upload-field',
  imports: [AudioPreview],
  host: { class: 'flex flex-col gap-4' },
  template: `
    <input #fileInput type="file" class="hidden" [accept]="accept" (change)="onPick(fileInput)" />
    <button
      type="button"
      [disabled]="uploading() || disabled()"
      aria-describedby="song-audio-hint song-audio-error"
      class="flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-surface/50 p-8 transition-colors hover:border-secondary focus-visible:outline-2 focus-visible:outline-secondary disabled:cursor-wait"
      [class]="dragging() ? 'border-secondary' : 'border-outline-variant/40'"
      (click)="fileInput.click()"
      (dragover)="onDragOver($event)"
      (dragleave)="dragging.set(false)"
      (drop)="onDrop($event)"
    >
      <span
        class="material-symbols-outlined pointer-events-none flex h-14 w-14 items-center justify-center rounded-full bg-secondary/10 text-secondary"
        aria-hidden="true"
        >{{ uploading() ? 'hourglass_top' : 'cloud_upload' }}</span
      >
      <span class="pointer-events-none font-label-md text-on-surface" aria-live="polite">{{
        uploading()
          ? 'Đang tải file nhạc lên...'
          : audio()
            ? 'Kéo thả hoặc bấm để đổi file nhạc'
            : 'Kéo thả file nhạc vào đây hoặc bấm để chọn'
      }}</span>
      <span id="song-audio-hint" class="pointer-events-none text-body-sm text-on-surface-variant"
        >MP3, tối đa {{ maxSizeMb }} MB</span
      >
    </button>

    @if (error(); as message) {
      <p role="alert" class="flex items-center gap-1 text-body-sm text-error">
        <span class="material-symbols-outlined text-[16px]!" aria-hidden="true">error</span>
        {{ message }}
      </p>
    }

    @if (audio(); as file) {
      <div class="flex flex-col gap-4 rounded-xl border border-outline-variant/20 bg-surface p-4">
        <div class="flex items-center gap-3">
          <span
            class="material-symbols-outlined flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container/20 text-primary"
            aria-hidden="true"
            >music_note</span
          >
          <div class="min-w-0 flex-1">
            <p class="truncate font-label-md text-on-surface">{{ file.fileName }}</p>
            <p class="text-body-sm text-on-surface-variant">
              {{ sizeText() }} • {{ formatDuration(file.durationSeconds) }}
            </p>
          </div>
          <button
            type="button"
            [disabled]="uploading() || disabled()"
            aria-label="Bỏ file nhạc"
            title="Bỏ file nhạc"
            class="flex rounded-lg p-2 text-error transition-colors hover:bg-error-container/20 focus-visible:outline-2 focus-visible:outline-secondary disabled:opacity-50"
            (click)="remove()"
          >
            <span class="material-symbols-outlined" aria-hidden="true">delete</span>
          </button>
        </div>
        @if (previewUrl(); as url) {
          <app-audio-preview
            class="border-t border-outline-variant/10 pt-3"
            [src]="url"
            [duration]="file.durationSeconds"
          />
        }
      </div>
    }
  `,
})
export class AudioUploadField {
  private readonly mediaService = inject(MediaAdminService);
  private readonly destroyRef = inject(DestroyRef);

  readonly audio = input.required<SongAudio | null>();
  /** Link nghe thử của file đang gắn; null = chưa có link nên ẩn trình nghe thử. */
  readonly previewUrl = input.required<string | null>();
  /** Form cha đang lưu: khoá các nút. */
  readonly disabled = input(false);
  /** Form cha đọc để khoá nút lưu trong lúc file chưa lên xong. */
  readonly uploading = model(false);
  readonly audioChange = output<SongAudio | null>();

  protected readonly accept = AUDIO_EXTENSION;
  protected readonly maxSizeMb = MAX_AUDIO_SIZE_MB;
  protected readonly formatDuration = formatDuration;
  protected readonly dragging = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sizeText = computed(
    () => `${((this.audio()?.sizeInBytes ?? 0) / 1024 / 1024).toFixed(1)} MB`,
  );

  // Link blob: của file đang gắn; phải tự thu hồi để trình duyệt giải phóng bộ nhớ.
  private localUrl: string | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.setLocalUrl(null));
  }

  protected readonly onPick = (fileInput: HTMLInputElement) => {
    const file = fileInput.files?.[0];
    // Xoá lựa chọn để lần sau chọn lại đúng file đó vẫn kích hoạt sự kiện change.
    fileInput.value = '';
    return this.upload(file);
  };

  // Phải chặn mặc định thì trình duyệt mới cho thả file (nếu không nó sẽ mở file đó).
  protected readonly onDragOver = (event: DragEvent) => {
    event.preventDefault();
    this.dragging.set(true);
  };

  protected readonly onDrop = (event: DragEvent) => {
    event.preventDefault();
    this.dragging.set(false);
    return this.upload(event.dataTransfer?.files[0]);
  };

  protected readonly remove = () => {
    this.error.set(null);
    this.audioChange.emit(null);
    this.setLocalUrl(null);
  };

  private readonly upload = async (file: File | undefined) => {
    if (!file || this.uploading() || this.disabled()) {
      return;
    }
    const invalid = validateAudio(file);
    this.error.set(invalid);
    if (invalid) {
      return;
    }

    this.uploading.set(true);
    const localUrl = URL.createObjectURL(file);
    try {
      const uploaded = await this.readAndUpload(file, localUrl);
      if (uploaded) {
        this.audioChange.emit(uploaded);
        this.setLocalUrl(localUrl);
        return;
      }
    } catch (uploadError) {
      this.error.set(getApiErrors(uploadError)[0]);
    } finally {
      // Component đã huỷ (rời trang) thì không được phát output nữa, model cũng là output.
      if (!this.destroyRef.destroyed) {
        this.uploading.set(false);
      }
    }
    // Tới đây là không dùng được file vừa chọn; file cũ (nếu có) giữ nguyên.
    URL.revokeObjectURL(localUrl);
  };

  /** Trả về null nếu không đọc được file, hoặc admin đã rời trang trong lúc chờ. */
  private readonly readAndUpload = async (
    file: File,
    localUrl: string,
  ): Promise<SongAudio | null> => {
    const durationSeconds = await readAudioDuration(localUrl);
    if (durationSeconds === null) {
      this.error.set('Không đọc được file này. Hãy kiểm tra lại có đúng là file MP3 không.');
      return null;
    }
    if (this.destroyRef.destroyed) {
      return null;
    }

    const { key } = await firstValueFrom(this.mediaService.uploadAudio(file));
    if (this.destroyRef.destroyed) {
      // Không còn form nào nhận file nên xoá luôn trên R2.
      this.mediaService.deleteAudio(key).subscribe({ error: () => undefined });
      return null;
    }
    return { key, fileName: file.name, sizeInBytes: file.size, durationSeconds, localUrl };
  };

  private readonly setLocalUrl = (url: string | null) => {
    if (this.localUrl) {
      URL.revokeObjectURL(this.localUrl);
    }
    this.localUrl = url;
  };
}
