import { Component, computed, input, model } from '@angular/core';
import { ArtistInList } from '../../../core/models/artist';

// Giống giới hạn ArtistIds của CreateUpdateSongRequest ở backend.
const MAX_ARTISTS = 10;

/**
 * Ô chọn nghệ sĩ của form bài hát: chọn trong danh sách để thêm, người đầu tiên là nghệ sĩ chính.
 * Mẫu Stitch chỉ cho chọn một nghệ sĩ; ở đây cho nhiều vì một bài hát có thể có nhiều nghệ sĩ (SongArtist).
 */
@Component({
  selector: 'app-song-artist-picker',
  host: { class: 'flex flex-col gap-2' },
  template: `
    <label for="song-artist" class="font-label-md text-on-surface-variant"
      >Nghệ sĩ thể hiện <span class="text-error" aria-hidden="true">*</span></label
    >
    <select
      #select
      id="song-artist"
      [disabled]="disabled() || full()"
      [attr.aria-invalid]="!!errorMessage()"
      aria-describedby="song-artist-hint song-artist-error"
      class="w-full rounded-xl bg-surface-container px-4 py-3 text-on-surface transition-all focus:ring-2 focus:ring-secondary focus:outline-none disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-error"
      (change)="add(select)"
    >
      <option value="">
        {{ loading() ? 'Đang tải nghệ sĩ...' : '-- Chọn để thêm nghệ sĩ --' }}
      </option>
      @for (artist of available(); track artist.id) {
        <option [value]="artist.id">
          {{ artist.name }}{{ artist.isActive ? '' : ' (đang ẩn)' }}
        </option>
      }
    </select>
    <p id="song-artist-hint" class="text-body-sm text-outline">
      Người đầu tiên là nghệ sĩ chính. Tối đa {{ maxArtists }} người.
    </p>
    @if (errorMessage(); as message) {
      <p
        id="song-artist-error"
        role="alert"
        class="flex items-center gap-1 text-body-sm text-error"
      >
        <span class="material-symbols-outlined text-[16px]!" aria-hidden="true">error</span>
        {{ message }}
      </p>
    }

    @if (artistIds().length) {
      <ol aria-label="Nghệ sĩ đã chọn" class="flex flex-wrap gap-2">
        @for (id of artistIds(); track id; let first = $first) {
          <li
            class="flex items-center gap-1 rounded-full bg-surface-container-high py-1 pr-1 pl-3 text-body-md text-on-surface"
          >
            {{ nameOf(id) }}
            @if (first) {
              <span class="rounded-full bg-primary/15 px-2 py-0.5 font-label-sm text-primary"
                >Chính</span
              >
            } @else {
              <button
                type="button"
                [disabled]="disabled()"
                [attr.aria-label]="'Đặt ' + nameOf(id) + ' làm nghệ sĩ chính'"
                title="Đặt làm nghệ sĩ chính"
                [class]="iconButtonClass"
                (click)="makeMain(id)"
              >
                <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">star</span>
              </button>
            }
            <button
              type="button"
              [disabled]="disabled()"
              [attr.aria-label]="'Bỏ nghệ sĩ ' + nameOf(id)"
              title="Bỏ"
              [class]="iconButtonClass"
              (click)="remove(id)"
            >
              <span class="material-symbols-outlined text-[18px]!" aria-hidden="true">close</span>
            </button>
          </li>
        }
      </ol>
    }
  `,
})
export class SongArtistPicker {
  /** Id các nghệ sĩ theo thứ tự hiển thị, phần tử đầu là nghệ sĩ chính. */
  readonly artistIds = model.required<string[]>();
  readonly artists = input.required<ArtistInList[]>();
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly errorMessage = input<string | undefined>();

  protected readonly maxArtists = MAX_ARTISTS;
  protected readonly iconButtonClass =
    'flex rounded-full p-1 text-on-surface-variant transition-colors hover:bg-surface-bright hover:text-on-surface focus-visible:outline-2 focus-visible:outline-secondary disabled:opacity-50';

  protected readonly full = computed(() => this.artistIds().length >= MAX_ARTISTS);
  protected readonly available = computed(() =>
    this.artists().filter((artist) => !this.artistIds().includes(artist.id)),
  );

  protected readonly nameOf = (id: string) =>
    this.artists().find((artist) => artist.id === id)?.name ?? '...';

  protected readonly add = (select: HTMLSelectElement) => {
    const id = select.value;
    // Trả ô chọn về dòng gợi ý để chọn tiếp người khác.
    select.value = '';
    if (id) {
      this.artistIds.update((ids) => [...ids, id]);
    }
  };

  protected readonly makeMain = (id: string) =>
    this.artistIds.update((ids) => [id, ...ids.filter((item) => item !== id)]);

  protected readonly remove = (id: string) =>
    this.artistIds.update((ids) => ids.filter((item) => item !== id));
}
