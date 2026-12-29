import { frameToSeconds, secondsToFrame } from '../domain/subtitleStyle/frameRate';
import type { TimelineFrameRate } from '../domain/subtitleStyle';

export function timeToSeconds(time: string): number {
  const [hms, ms] = time.split(',');
  const [h, m, s] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + s + Number.parseInt(ms, 10) / 1000;
}

export function secondsToTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

/* 将秒数格式化为 HH:MM:SS.mmm */
export function formatTimestamp(seconds: number, dropMicroSecond = false): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}${dropMicroSecond ? '' : `.${ms.toString().padStart(3, '0')}`}`;
}

export function quantizeToFrame(seconds: number, fps: TimelineFrameRate) {
  return frameToSeconds(secondsToFrame(seconds, fps), fps);
}
