import type { TimelineFrameRate } from '../domain/frameRate';
import type { StateCreator } from 'zustand';
import type { TargetVideoOrientation } from '../domain/subtitleStyle';
import type { TimelineClipBoundaryEdge } from '../domain/workingTimeline';
import type { EditingSessionState, SrtEntry, SubtitleStyle } from '../types';

export interface TimelineSlice {
  /* 下次从 Imported SRT Snapshot 重建时，在宽度切分后去除标点；不直接修改 Working Timeline。 */
  removeSubtitlePunctuation: boolean;
  setRemoveSubtitlePunctuation: (enabled: boolean) => void;
  /* 上传 SRT 解析后的只读 Imported SRT Snapshot，只作为导入、确认后的 Subtitle Reflow 和确认后的 Target Video Orientation 切换时重建 Working Timeline 的输入；不参与预览、编辑或导出。 */
  sourceSrtEntries: SrtEntry[];
  /* 当前 Working Timeline，是预览、编辑、Subtitle Reflow 和导出的单一事实来源。 */
  workingTimeline: SrtEntry[];
  /* 导入 SRT 文本，保存 Imported SRT Snapshot，并按当前 SubtitleStyle 生成初始 Working Timeline。 */
  importSrtContent: (content: string) => void;
  /* 基于 Imported SRT Snapshot 和当前 SubtitleStyle 重建 Working Timeline。 */
  reflowWorkingTimeline: () => void;
  /* 更新一个 Subtitle Clip 文本，并由 Working Timeline domain module 维护 editState。 */
  updateTimelineClipText: (clipId: number, text: string) => void;
  /* 删除一个 Subtitle Clip，并清空当前 Clip Selection。 */
  deleteTimelineClip: (clipId: number) => void;
  /* 按两条 Logical Preview Lines 将一个 Subtitle Clip 拆分为两个 Subtitle Clips。 */
  splitTimelineClipByLogicalLines: (clipId: number) => void;
  /* 将当前 Subtitle Clip 的文本和时间合并到上一段，并选中合并结果。 */
  mergeTimelineClipIntoPrevious: (clipId: number) => void;
  /* 在当前 playhead 位置执行 Playhead Cut。 */
  cutTimelineClipAtPlayhead: (clipId: number, playhead: number) => void;
  /* 执行 Free Trim，并保持相邻 Subtitle Clip 边界约束。 */
  trimTimelineClipBoundary: (
    clipId: number,
    edge: TimelineClipBoundaryEdge,
    nextTime: number
  ) => void;
  /* 清空 Imported SRT Snapshot 和 Working Timeline，通常用于清空项目。 */
  clearWorkingTimeline: () => void;
}

export interface StyleSlice {
  /* 字幕样式和导出参数，供预览、Subtitle Reflow 与 FCPXML 生成共享。 */
  subtitleStyle: SubtitleStyle;
  /* 整体替换字幕样式，适合组件已持有完整 SubtitleStyle 时调用。 */
  setSubtitleStyle: (subtitleStyle: SubtitleStyle) => void;
  /* 局部更新字幕样式，适合只改一个或几个字段的交互。 */
  updateSubtitleStyle: (subtitleStyle: Partial<SubtitleStyle>) => void;
  /* 恢复默认字幕样式，保留项目帧率。 */
  resetSubtitleStyle: () => void;
}

export interface MediaSlice {
  /* 当前导入的字幕文件名，用于导出文件命名和界面展示。 */
  subtitleFileName: string;
  /* 用户上传的参考音频文件，只用于浏览器播放和 Waveform 生成。 */
  audioFile: File | null;
  /* 参考音频文件名，用于设置栏展示。 */
  audioFileName: string;
  /* 参考音频的浏览器 object URL，生命周期由 media slice 负责释放。 */
  audioUrl?: string;
  /* 当前参考音频解码出的 Waveform 采样，供 Waveform Timeline 展示。 */
  waveformSamples: number[];
  /* 当前 Waveform 对应的音频时长，来自 Web Audio 解码结果。 */
  waveformAudioDuration: number;
  /* Waveform 解码是否正在进行，用于后续展示加载态或禁用相关交互。 */
  isWaveformLoading: boolean;
  /* 当前 Waveform 派生自哪个参考音频文件，用于避免同一文件重复解码。 */
  waveformSourceAudioFile: File | null;
  /* Waveform 解码请求序号，用于忽略过期的异步解码结果。 */
  waveformDecodeRequestId: number;
  /* 记录当前字幕文件名。 */
  setSubtitleFileName: (fileName: string) => void;
  /* 设置参考音频，并替换/释放旧的 object URL。 */
  setAudioFile: (file: File) => void;
  /* 根据当前参考音频解码 Waveform，并由 media slice 维护解码生命周期。 */
  decodeAudioWaveform: () => Promise<void>;
  /* 清空参考音频，并释放当前 object URL。 */
  clearAudio: () => void;
  /* 清空媒体相关状态，包括字幕文件名和参考音频。 */
  clearMedia: () => void;
}

export interface EditingSlice {
  /* 是否处于 Subtitle Editing Mode，用于切换 Preview Workspace 与编辑工作区。 */
  isEditingMode: boolean;
  /* 当前 Clip Selection，只保存被选中的 Subtitle Clip id。 */
  selectedClipId: number | null;
  /* Subtitle Editing Mode 的可恢复会话状态。 */
  editingSession: EditingSessionState;
  /* 更新当前 Clip Selection，不隐式移动 playhead。 */
  setSelectedClipId: (clipId: number | null) => void;
  /* 整体替换编辑会话状态，用于 Waveform Timeline 保存视口和缩放。 */
  setEditingSession: (session: EditingSessionState) => void;
  /* 保存当前编辑会话快照，可用 overrides 覆盖局部字段。 */
  saveEditingSession: (currentTime: number, overrides?: Partial<EditingSessionState>) => void;
  /* 进入 Subtitle Editing Mode，并在可能时返回需要恢复的 playhead。 */
  enterSubtitleEditingMode: () => { didEnter: boolean; restoredPlayhead: number | null };
  /* 退出 Subtitle Editing Mode，并保存离开时的 playhead 快照。 */
  exitSubtitleEditingMode: (currentTime: number) => void;
  /* 重置 Subtitle Editing Mode、Clip Selection 和编辑会话。 */
  resetEditingState: () => void;
}

export interface ProjectState {
  /* 项目帧率独立于字幕样式。首次选择前为 null，清空项目时保留。 */
  frameRate: TimelineFrameRate | null;
  setFrameRate: (frameRate: TimelineFrameRate) => void;

  /* 顶层字幕导入命令：读取文件、写入文件名、保存 Imported SRT Snapshot、生成 Working Timeline 并重置编辑状态。 */
  importSubtitleFile: (file: File) => Promise<void>;
  /* 顶层 Subtitle Reflow 命令：从 Imported SRT Snapshot 重建 Working Timeline，并在编辑模式中保存会话。 */
  reflowSubtitles: (currentTime: number) => void;
  /* 顶层 Target Video Orientation 切换命令：必要时从 Imported SRT Snapshot 重建 Working Timeline 并清空 Clip Selection。 */
  changeTargetVideoOrientation: (targetVideoOrientation: TargetVideoOrientation) => void;
  /* 顶层参考音频清理命令：必要时先退出 Subtitle Editing Mode，再释放音频资源。 */
  clearReferenceAudio: (currentTime: number) => void;
  /* 顶层清空项目命令：清除 Imported SRT Snapshot、Working Timeline、媒体状态和编辑状态。 */
  clearProject: () => void;
}

export type AppStore = TimelineSlice & StyleSlice & MediaSlice & EditingSlice & ProjectState;

export type AppSliceCreator<T> = StateCreator<AppStore, [], [], T>;
