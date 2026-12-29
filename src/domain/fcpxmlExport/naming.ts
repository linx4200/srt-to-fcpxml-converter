import type { FcpxmlExportSpec } from './types';

/* 下载文件和 FCP 内部名称共用同一主名，仅去掉末尾的 SRT 扩展名。 */
export function getFcpxmlExportNames(
  subtitleFileName: string,
  { format, frameRate }: FcpxmlExportSpec
) {
  const sourceName = subtitleFileName.trim().replace(/\.srt$/i, '').trim() || 'subtitles';
  const aspectRatio = format.orientation === 'landscape' ? '16x9' : '9x16';
  const baseName = `${sourceName}_${aspectRatio}_${frameRate}fps`;
  return { baseName, fileName: `${baseName}.fcpxml` };
}
