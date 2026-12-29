import { getFrameRate, type TimelineFrameRate } from '../frameRate';
import { FCP_RESOLUTION } from '../../constants';
import type { SubtitleStyle } from '../../types';
import type { FcpxmlExportSpec } from './types';

export function getFcpxmlExportSpec(subtitleStyle: SubtitleStyle, frameRate: TimelineFrameRate): FcpxmlExportSpec {
  const format =
    subtitleStyle.orientation === 'landscape'
      ? FCP_RESOLUTION.landscape
      : FCP_RESOLUTION.portrait;

  return {
    frameRate: getFrameRate(frameRate).fps,
    format: {
      orientation: subtitleStyle.orientation,
      width: format.width,
      height: format.height,
    },
    titleStyle: {
      fontSize: subtitleStyle.fontSize,
      textColor: subtitleStyle.textColor,
    },
    backgroundStyle: {
      isEnabled: subtitleStyle.isSubtitleBackgroundEnabled,
      backgroundColor: subtitleStyle.backgroundColor,
      backgroundOpacity: subtitleStyle.backgroundOpacity,
      borderRadius: subtitleStyle.borderRadius,
      backgroundHorizontalPadding: subtitleStyle.backgroundHorizontalPadding,
      backgroundVerticalPadding: subtitleStyle.backgroundVerticalPadding,
    },
  };
}
