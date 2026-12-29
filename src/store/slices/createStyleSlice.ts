import { FRAME_RATES } from '../../domain/subtitleStyle/frameRate';
import { readPreference, savePreference } from '../../utils/preferences';
import type { SubtitleStyle } from '../../types';
import type { AppSliceCreator, StyleSlice } from '../types';

const FRAME_RATE_KEY = 'srt-to-fcpxml.frameRate';

export const INITIAL_STYLE: SubtitleStyle = {
  /* 默认使用白色字幕，匹配短视频字幕常见视觉。 */
  textColor: '#ffffff',
  /* 默认启用字幕背景，保持现有预览和 FCPXML 导出效果。 */
  isSubtitleBackgroundEnabled: true,
  /* 默认黑色背景，同时用于预览字幕底板和 FCPXML 背景框。 */
  backgroundColor: '#000000',
  /* 字幕背景默认透明度，匹配 Final Cut Pro 手动参考样式。 */
  backgroundOpacity: 0.4,
  /* 背景默认使用直角，预览会按画幅缩放，导出会按 FCP 参数换算。 */
  borderRadius: 0,
  /* 默认横向总留白，使背景左右两侧尽量贴近字幕文字。 */
  backgroundHorizontalPadding: 5,
  /* 默认纵向总留白，使背景上下两侧尽量贴近字幕文字。 */
  backgroundVerticalPadding: 5,
  /* 默认 FCP 字号，作为 Subtitle Reflow 和 FCPXML 导出的共享输入。 */
  fontSize: 35,
  /* 默认竖屏布局，贴合短视频导出场景。 */
  orientation: 'portrait',
  /* 默认不显示平台浮层，保持干净预览。 */
  platform: 'none',
  /* 首次导入前由用户确认项目帧率。 */
  fps: null,
};

export const createStyleSlice: AppSliceCreator<StyleSlice> = (set, get) => {
  const savedRate = readPreference(FRAME_RATE_KEY);
  const fps = FRAME_RATES.find(rate => String(rate.fps) === savedRate)?.fps ?? null;

  /* 仅保存帧率偏好，切换时保留 Working Timeline 的手动编辑结果。 */
  const setSubtitleStyle = (subtitleStyle: SubtitleStyle) => {
    const nextFps = subtitleStyle.fps ?? get().subtitleStyle.fps;
    if (nextFps !== null && nextFps !== get().subtitleStyle.fps) {
      savePreference(FRAME_RATE_KEY, String(nextFps));
    }
    set({ subtitleStyle: { ...subtitleStyle, fps: nextFps } });
  };

  return {
    /* 当前字幕样式和导出参数。 */
    subtitleStyle: { ...INITIAL_STYLE, fps },
    setSubtitleStyle,
    updateSubtitleStyle: (patch) => setSubtitleStyle({ ...get().subtitleStyle, ...patch }),
    resetSubtitleStyle: () => setSubtitleStyle(INITIAL_STYLE),
  };
};
