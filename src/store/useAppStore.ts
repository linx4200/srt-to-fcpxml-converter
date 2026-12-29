import { FRAME_RATES } from '../domain/frameRate';
import { readPreference, savePreference } from '../utils/preferences';
import { create } from 'zustand';
import { createEditingSlice } from './slices/createEditingSlice';
import { createMediaSlice } from './slices/createMediaSlice';
import { createStyleSlice } from './slices/createStyleSlice';
import { createTimelineSlice } from './slices/createTimelineSlice';
import type { AppStore } from './types';

const FRAME_RATE_KEY = 'srt-to-fcpxml.frameRate';

/* 只恢复支持的标称帧率，未知偏好要求用户重新选择。 */
export function readProjectFrameRate() {
  const savedRate = readPreference(FRAME_RATE_KEY);
  return FRAME_RATES.find(rate => String(rate.fps) === savedRate)?.fps ?? null;
}

/* 组合所有 domain slices，提供项目唯一的 root store 入口。 */
export const useAppStore = create<AppStore>()((...args) => ({
  ...createTimelineSlice(...args),
  ...createStyleSlice(...args),
  ...createMediaSlice(...args),
  ...createEditingSlice(...args),
  frameRate: readProjectFrameRate(),
  /* 保留现有 Working Timeline，只改变后续编辑与导出的时间量化规则。 */
  setFrameRate: (frameRate) => {
    savePreference(FRAME_RATE_KEY, String(frameRate));
    args[0]({ frameRate });
  },
  /* 导入字幕文件的顶层命令，集中处理文件读取、Imported SRT Snapshot 保存、Working Timeline 生成和编辑状态重置。 */
  importSubtitleFile: async (file) => {
    const [, get] = args;
    if (get().frameRate === null) throw new Error('Select a project frame rate first');
    const content = await file.text();
    get().importSrtContent(content);
    get().setSubtitleFileName(file.name);
    get().resetEditingState();
  },
  /* 从 Imported SRT Snapshot 执行 Subtitle Reflow，并在编辑模式中保留当前 playhead 会话快照。 */
  reflowSubtitles: (currentTime) => {
    const [, get] = args;
    get().reflowWorkingTimeline();
    if (get().isEditingMode) {
      get().saveEditingSession(currentTime);
    }
  },
  /* 切换 Target Video Orientation 会改变布局规则，因此由 root store 同步更新样式、从 Imported SRT Snapshot 重建 Working Timeline 和选择状态。 */
  changeTargetVideoOrientation: (targetVideoOrientation) => {
    const [, get] = args;
    const { subtitleStyle, sourceSrtEntries } = get();
    if (subtitleStyle.orientation === targetVideoOrientation) return;

    get().updateSubtitleStyle({
      orientation: targetVideoOrientation,
      platform: targetVideoOrientation === 'landscape' ? 'none' : subtitleStyle.platform,
    });

    if (sourceSrtEntries.length > 0) {
      get().reflowWorkingTimeline();
      get().setSelectedClipId(null);
    }
  },
  /* 清除参考音频前先退出 Subtitle Editing Mode，避免编辑界面依赖已释放的音频资源。 */
  clearReferenceAudio: (currentTime) => {
    const [, get] = args;
    if (get().isEditingMode) {
      get().exitSubtitleEditingMode(currentTime);
    }
    get().clearAudio();
  },
  /* 清空项目时同步清理 Imported SRT Snapshot、Working Timeline、媒体资源和编辑会话。 */
  clearProject: () => {
    const [, get] = args;
    get().clearWorkingTimeline();
    get().clearMedia();
    get().resetEditingState();
  },
}));
