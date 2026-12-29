import type { TimelineFrameRate } from './types';

/* 界面与偏好存储使用标称帧率。分数帧率必须按广播标准的整数比计算。 */
export const FRAME_RATES = [
  { fps: 23.976, numerator: 24000, denominator: 1001 },
  { fps: 24, numerator: 24, denominator: 1 },
  { fps: 25, numerator: 25, denominator: 1 },
  { fps: 29.97, numerator: 30000, denominator: 1001 },
  { fps: 30, numerator: 30, denominator: 1 },
  { fps: 50, numerator: 50, denominator: 1 },
  { fps: 59.94, numerator: 60000, denominator: 1001 },
  { fps: 60, numerator: 60, denominator: 1 },
] as const;

export function getFrameRate(fps: TimelineFrameRate | null) {
  const rate = FRAME_RATES.find(rate => rate.fps === fps);
  if (!rate) throw new Error('Select a project frame rate first');
  return rate;
}

/* 每个边界独立从绝对时间换算，避免连续累加取整后的时长。 */
export function secondsToFrame(seconds: number, fps: TimelineFrameRate) {
  const { numerator, denominator } = getFrameRate(fps);
  return Math.round(seconds * numerator / denominator);
}

export function frameToSeconds(frame: number, fps: TimelineFrameRate) {
  const { numerator, denominator } = getFrameRate(fps);
  return frame * denominator / numerator;
}

export function quantizeToFrame(seconds: number, fps: TimelineFrameRate) {
  return frameToSeconds(secondsToFrame(seconds, fps), fps);
}
