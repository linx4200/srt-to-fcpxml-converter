import { frameToSeconds, secondsToFrame } from '../subtitleStyle/frameRate';
import type { SrtEntry } from '../../types';
import { getLogicalPreviewLines, getReferenceResolution } from '../../utils/subtitleLayout';
import { normalizeClipText, splitTextByRatio, removeSubtitlePunctuation } from '../../utils/text';
import {
  clampTimelineTime,
  createTimelineClip,
  getNextTimelineClipId,
  quantizeTimelineTime,
  sortWorkingTimeline,
  splitClipDurationByText,
} from './invariants';
import type {
  CutTimelineClipAtPlayheadInput,
  SplitTimelineClipByLogicalLinesInput,
  TrimTimelineClipBoundaryInput,
  UpdateTimelineClipTextInput,
  WorkingTimelineClipCommandInput,
  WorkingTimelineCommandResult,
  WorkingTimelineStyleCommandInput,
} from './types';

export function reflowWorkingTimeline({
  sourceEntries,
  removePunctuation = false,
  subtitleReflowSpec,
}: WorkingTimelineStyleCommandInput): WorkingTimelineCommandResult {
  const { width, height } = getReferenceResolution(subtitleReflowSpec);
  let nextId = 1;
  const nextEntries: SrtEntry[] = [];

  for (const entry of sourceEntries) {
    // 保留标点完成语义切分，再清理各行；时间仍按原始行分配，空行留下 Subtitle Gap。
    const sourceLines = getLogicalPreviewLines(entry.text, subtitleReflowSpec, width, height);
    const logicalLines = sourceLines.map((line) => normalizeClipText(
      removePunctuation ? removeSubtitlePunctuation(line) : line
    ));
    if (!logicalLines.some((line) => line.trim())) continue;
    if (logicalLines.length <= 1) {
      nextEntries.push(
        createTimelineClip({
          id: nextId++,
          startSeconds: quantizeTimelineTime(entry.startSeconds, subtitleReflowSpec.fps),
          endSeconds: quantizeTimelineTime(entry.endSeconds, subtitleReflowSpec.fps),
          text: logicalLines[0],
          editState: 'reflowed',
        })
      );
      continue;
    }

    const segments = splitClipDurationByText(
      entry.startSeconds,
      entry.endSeconds,
      sourceLines,
      subtitleReflowSpec.fps
    );

    for (let index = 0; index < logicalLines.length; index += 1) {
      if (!logicalLines[index].trim()) continue;
      nextEntries.push(
        createTimelineClip({
          id: nextId++,
          startSeconds: segments[index].startSeconds,
          endSeconds: segments[index].endSeconds,
          text: logicalLines[index],
          editState: 'reflowed',
        })
      );
    }
  }

  return {
    workingTimeline: sortWorkingTimeline(nextEntries),
  };
}

export function splitTimelineClipByLogicalLines({
  workingTimeline,
  clipId,
  subtitleReflowSpec,
}: SplitTimelineClipByLogicalLinesInput): WorkingTimelineCommandResult {
  const index = workingTimeline.findIndex((entry) => entry.id === clipId);
  if (index < 0) return { workingTimeline };

  const clip = workingTimeline[index];
  const logicalLines = getLogicalPreviewLines(clip.text, subtitleReflowSpec);
  if (logicalLines.length !== 2) return { workingTimeline };

  const splitSegments = splitClipDurationByText(
    clip.startSeconds,
    clip.endSeconds,
    logicalLines,
    subtitleReflowSpec.fps
  );

  const replacement = logicalLines.map((line, lineIndex) =>
    createTimelineClip({
      id: getNextTimelineClipId(workingTimeline, lineIndex),
      startSeconds: splitSegments[lineIndex].startSeconds,
      endSeconds: splitSegments[lineIndex].endSeconds,
      text: line,
      editState: 'manual',
    })
  );

  const nextWorkingTimeline = sortWorkingTimeline([
    ...workingTimeline.slice(0, index),
    ...replacement,
    ...workingTimeline.slice(index + 1),
  ]);

  return {
    workingTimeline: nextWorkingTimeline,
    selectedClipId: replacement[replacement.length - 1]?.id ?? clipId,
  };
}

export function cutTimelineClipAtPlayhead({
  workingTimeline,
  clipId,
  playhead,
  timelineFrameSpec,
}: CutTimelineClipAtPlayheadInput): WorkingTimelineCommandResult {
  const index = workingTimeline.findIndex((entry) => entry.id === clipId);
  if (index < 0) return { workingTimeline };

  const clip = workingTimeline[index];
  const cutTime = quantizeTimelineTime(playhead, timelineFrameSpec.fps);

  // 切换帧率后原边界可能落在两帧之间，切点与任一边界同帧都会产生空片段。
  if (cutTime <= quantizeTimelineTime(clip.startSeconds, timelineFrameSpec.fps) ||
      cutTime >= quantizeTimelineTime(clip.endSeconds, timelineFrameSpec.fps)) {
    return { workingTimeline };
  }

  const splitText = splitTextByRatio(clip.text, (cutTime - clip.startSeconds) / (clip.endSeconds - clip.startSeconds));
  if (!splitText) return { workingTimeline };

  const firstClip = createTimelineClip({
    id: getNextTimelineClipId(workingTimeline, 0),
    startSeconds: clip.startSeconds,
    endSeconds: cutTime,
    text: splitText[0],
    editState: 'manual',
  });
  const secondClip = createTimelineClip({
    id: getNextTimelineClipId(workingTimeline, 1),
    startSeconds: cutTime,
    endSeconds: clip.endSeconds,
    text: splitText[1],
    editState: 'manual',
  });

  if (secondClip.startSeconds >= secondClip.endSeconds) {
    return { workingTimeline };
  }

  return {
    workingTimeline: sortWorkingTimeline([
      ...workingTimeline.slice(0, index),
      firstClip,
      secondClip,
      ...workingTimeline.slice(index + 1),
    ]),
    selectedClipId: secondClip.id,
  };
}

/* 合并相邻 Subtitle Clips，保留上一段身份和已有 Manual Line Break，不执行 Subtitle Reflow。 */
export function mergeTimelineClipIntoPrevious({
  workingTimeline,
  clipId,
}: WorkingTimelineClipCommandInput): WorkingTimelineCommandResult {
  const orderedClips = sortWorkingTimeline(workingTimeline);
  const clipIndex = orderedClips.findIndex((clip) => clip.id === clipId);
  if (clipIndex <= 0) return { workingTimeline };

  const previousClip = orderedClips[clipIndex - 1];
  const currentClip = orderedClips[clipIndex];
  // 仅在两个拉丁字母或数字直接相接时补空格，避免中文被插入多余空格或英文单词粘连。
  const needsSpace = /[\p{Script=Latin}\p{N}]$/u.test(previousClip.text)
    && /^[\p{Script=Latin}\p{N}]/u.test(currentClip.text);
  const mergedClip = createTimelineClip({
    id: previousClip.id,
    startSeconds: previousClip.startSeconds,
    endSeconds: currentClip.endSeconds,
    text: previousClip.text + (needsSpace ? ' ' : '') + currentClip.text,
    editState: 'manual',
  });
  return {
    workingTimeline: [
      ...orderedClips.slice(0, clipIndex - 1),
      mergedClip,
      ...orderedClips.slice(clipIndex + 1),
    ],
    selectedClipId: mergedClip.id,
  };
}

export function deleteTimelineClip({
  workingTimeline,
  clipId,
}: WorkingTimelineClipCommandInput): WorkingTimelineCommandResult {
  return {
    workingTimeline: sortWorkingTimeline(workingTimeline.filter((entry) => entry.id !== clipId)),
    selectedClipId: null,
  };
}

export function updateTimelineClipText({
  workingTimeline,
  clipId,
  text,
}: UpdateTimelineClipTextInput): WorkingTimelineCommandResult {
  return {
    workingTimeline: sortWorkingTimeline(
      workingTimeline.map((entry) =>
        entry.id === clipId
          ? createTimelineClip({
              id: entry.id,
              startSeconds: entry.startSeconds,
              endSeconds: entry.endSeconds,
              text,
              editState: 'manual',
            })
          : entry
      )
    ),
    selectedClipId: clipId,
  };
}

export function trimTimelineClipBoundary({
  workingTimeline,
  clipId,
  edge,
  nextTime,
  fps,
}: TrimTimelineClipBoundaryInput): WorkingTimelineCommandResult {
  const index = workingTimeline.findIndex((entry) => entry.id === clipId);
  if (index < 0) return { workingTimeline };

  const clip = workingTimeline[index];
  const previousClip = workingTimeline[index - 1];
  const followingClip = workingTimeline[index + 1];
  // 邻接片段可能仍在原帧率上，修剪时向可用区间内侧取整，避免重叠。
  const alignedBoundary = (seconds: number, direction: 'up' | 'down') => {
    const nearest = secondsToFrame(seconds, fps);
    const time = frameToSeconds(nearest, fps);
    if (direction === 'up' && time < seconds) return frameToSeconds(nearest + 1, fps);
    if (direction === 'down' && time > seconds) return frameToSeconds(nearest - 1, fps);
    return time;
  };
  const quantizedTime = quantizeTimelineTime(nextTime, fps);

  if (edge === 'start') {
    const minStart = previousClip ? alignedBoundary(previousClip.endSeconds, 'up') : 0;
    const maxStart = frameToSeconds(secondsToFrame(clip.endSeconds, fps) - 1, fps);
    if (minStart > maxStart) return { workingTimeline };
    const startSeconds = clampTimelineTime(quantizedTime, minStart, maxStart);

    return {
      workingTimeline: sortWorkingTimeline(
        workingTimeline.map((entry) =>
          entry.id === clipId
            ? createTimelineClip({
                id: entry.id,
                startSeconds,
                endSeconds: entry.endSeconds,
                text: entry.text,
                editState: 'manual',
              })
            : entry
        )
      ),
      selectedClipId: clipId,
    };
  }

  const minEnd = frameToSeconds(secondsToFrame(clip.startSeconds, fps) + 1, fps);
  const maxEnd = followingClip ? alignedBoundary(followingClip.startSeconds, 'down') : Number.POSITIVE_INFINITY;
  if (minEnd > maxEnd) return { workingTimeline };
  const endSeconds = clampTimelineTime(quantizedTime, minEnd, maxEnd);

  return {
    workingTimeline: sortWorkingTimeline(
      workingTimeline.map((entry) =>
        entry.id === clipId
          ? createTimelineClip({
              id: entry.id,
              startSeconds: entry.startSeconds,
              endSeconds,
              text: entry.text,
              editState: 'manual',
            })
          : entry
      )
    ),
    selectedClipId: clipId,
  };
}

export function getTimelineClipAtTime(workingTimeline: SrtEntry[], time: number): SrtEntry | undefined {
  return workingTimeline.find(
    (entry, index) =>
      time >= entry.startSeconds &&
      (time < entry.endSeconds || (index === workingTimeline.length - 1 && time <= entry.endSeconds))
  );
}

export {
  clampTimelineTime,
  createTimelineClip,
  getNextTimelineClipId,
  quantizeTimelineTime,
  sortWorkingTimeline,
  splitClipDurationByText,
} from './invariants';
export type {
  CreateTimelineClipInput,
  TimelineSegment,
} from './types';
