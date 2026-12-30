import { Component, effect, ElementRef, input, linkedSignal, viewChild } from '@angular/core';
import { formatDuration } from '../../../shared/utils/format-duration';

// Số giây nhảy khi bấm nút tua lùi / tua tới.
const SKIP_SECONDS = 5;

/**
 * Trình nghe thử nhỏ trong form bài hát: thanh thời gian, tua ±5 giây, phát / dừng.
 * Mẫu Stitch vẽ sóng âm giả; ở đây dùng thanh trượt thật để tua được bằng cả chuột lẫn bàn phím.
 */
@Component({
  selector: 'app-audio-preview',
  host: { class: 'flex flex-col gap-2' },
  template: `
    <audio
      #player
      preload="none"
      [src]="src()"
      (play)="playing.set(true)"
      (pause)="playing.set(false)"
      (timeupdate)="currentTime.set(player.currentTime)"
      (error)="onError()"
    ></audio>
    <div class="flex items-center justify-between text-body-sm text-on-surface-variant">
      <span>{{ formatDuration(currentTime()) }}</span>
      <span>{{ formatDuration(duration()) }}</span>
    </div>
    <input
      #slider
      type="range"
      min="0"
      step="1"
      [max]="duration()"
      [value]="currentTime()"
      aria-label="Vị trí nghe thử"
      [attr.aria-valuetext]="formatDuration(currentTime())"
      class="w-full cursor-pointer accent-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
      (input)="seek(slider.valueAsNumber)"
    />
    <div class="flex items-center justify-center gap-4">
      <button
        type="button"
        aria-label="Lùi 5 giây"
        [class]="skipButtonClass"
        (click)="seek(currentTime() - skipSeconds)"
      >
        <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">replay_5</span>
      </button>
      <button
        type="button"
        [attr.aria-label]="playing() ? 'Dừng nghe thử' : 'Nghe thử'"
        class="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-on-secondary transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
        (click)="toggle()"
      >
        <span class="material-symbols-outlined" aria-hidden="true">{{
          playing() ? 'pause' : 'play_arrow'
        }}</span>
      </button>
      <button
        type="button"
        aria-label="Tới 5 giây"
        [class]="skipButtonClass"
        (click)="seek(currentTime() + skipSeconds)"
      >
        <span class="material-symbols-outlined text-[20px]!" aria-hidden="true">forward_5</span>
      </button>
    </div>
    @if (failed()) {
      <p role="alert" class="text-center text-body-sm text-error">
        Không phát được file nhạc. Link nghe thử có thể đã hết hạn, hãy tải lại trang.
      </p>
    }
  `,
})
export class AudioPreview {
  readonly src = input.required<string>();
  /** Thời lượng (giây) đã biết sẵn, để hiện ngay khi chưa tải file. */
  readonly duration = input.required<number>();

  protected readonly formatDuration = formatDuration;
  protected readonly skipSeconds = SKIP_SECONDS;
  protected readonly skipButtonClass =
    'flex h-9 w-9 items-center justify-center rounded-full bg-surface-container text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-secondary';

  // Đổi sang file khác thì về lại trạng thái ban đầu.
  protected readonly playing = linkedSignal({ source: () => this.src(), computation: () => false });
  protected readonly currentTime = linkedSignal({ source: () => this.src(), computation: () => 0 });
  protected readonly failed = linkedSignal({ source: () => this.src(), computation: () => false });

  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');

  constructor() {
    // Thẻ audio bị gỡ khỏi trang vẫn phát tiếp, nên phải tự dừng khi component bị huỷ.
    effect((onCleanup) => {
      const player = this.player()?.nativeElement;
      onCleanup(() => player?.pause());
    });
  }

  protected readonly toggle = async () => {
    const player = this.player()?.nativeElement;
    if (!player) {
      return;
    }
    if (!player.paused) {
      player.pause();
      return;
    }
    try {
      await player.play();
    } catch {
      // Lỗi tải file đã báo ở sự kiện error; bấm dừng khi chưa tải xong thì không cần báo.
    }
  };

  protected readonly seek = (seconds: number) => {
    const player = this.player()?.nativeElement;
    if (player) {
      const time = Math.min(Math.max(0, seconds), this.duration());
      player.currentTime = time;
      this.currentTime.set(time);
    }
  };

  protected readonly onError = () => {
    this.playing.set(false);
    this.failed.set(true);
  };
}
