import type { SubtitleStyle } from '../../types';
import type {
  SubtitleLayoutSpec,
  SubtitleRenderSpec,
} from './types';

export function getSubtitleLayoutSpec(subtitleStyle: SubtitleStyle): SubtitleLayoutSpec {
  return {
    orientation: subtitleStyle.orientation,
    fontSize: subtitleStyle.fontSize,
  };
}

export function getSubtitleRenderSpec(subtitleStyle: SubtitleStyle): SubtitleRenderSpec {
  return {
    ...getSubtitleLayoutSpec(subtitleStyle),
    textColor: subtitleStyle.textColor,
    isEnabled: subtitleStyle.isSubtitleBackgroundEnabled,
    backgroundColor: subtitleStyle.backgroundColor,
    backgroundOpacity: subtitleStyle.backgroundOpacity,
    borderRadius: subtitleStyle.borderRadius,
    backgroundHorizontalPadding: subtitleStyle.backgroundHorizontalPadding,
    backgroundVerticalPadding: subtitleStyle.backgroundVerticalPadding,
  };
}
