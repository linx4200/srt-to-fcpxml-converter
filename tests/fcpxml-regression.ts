import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { XMLParser } from 'fast-xml-parser';
import { buildFcpxmlExportArtifact, generateFcpxml } from '../src/utils/fcpxml';
import { getSubtitleBackgroundSize, getPreviewSubtitleBackgroundLayout } from '../src/utils/subtitleLayout';
import assert from 'node:assert/strict';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/fcpxml-preview-regression/manifest.json', import.meta.url), 'utf8'));
let measuredWidths: Record<string, number> = {};
/* 固定字体测量输入，验证导出计算而不是测试机上安装的字体。未知文本必须报错。 */
const context = {
  font: '',
  measureText(text: string) {
    const full = Object.hasOwn(measuredWidths, text) ? text
      : Object.keys(measuredWidths).find((candidate) => candidate.startsWith(text));
    assert.ok(full !== undefined, `缺少测量配置: ${text}`);
    return { width: measuredWidths[full] * text.length / full.length,
      fontBoundingBoxAscent: 40, fontBoundingBoxDescent: 10,
      actualBoundingBoxAscent: 32, actualBoundingBoxDescent: 4 };
  },
};
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => context }) } });
const parser = new XMLParser({ ignoreAttributes: false, parseAttributeValue: false, parseTagValue: false });

/* 仅忽略容器时长与 style 编号；其余 XML 参数和结构完整比较。 */
function normalizeXml(node: unknown, tag = ''): unknown {
  if (Array.isArray(node)) return node.map((child) => normalizeXml(child, tag));
  if (node === null || typeof node !== 'object') return node;
  const attributes = { ...node } as Record<string, any>;
  if (['sequence', 'gap', 'ref-clip'].includes(tag)) delete attributes['@_duration'];
  if (tag === 'title') {
    assert.equal(attributes['text-style-def']['@_id'], attributes.text['text-style']['@_ref']);
    attributes['text-style-def'] = { ...attributes['text-style-def'], '@_id': 'normalized' };
    attributes.text = { ...attributes.text, 'text-style': { ...attributes.text['text-style'], '@_ref': 'normalized' } };
  }
  return Object.fromEntries(Object.entries(attributes).map(([key, child]) => [key, normalizeXml(child, key)]));
}

function visitXml(node: unknown, callback: (tag: string, child: any) => void): void {
  if (!node || typeof node !== 'object') return;
  for (const [tag, child] of Object.entries(node)) {
    for (const element of Array.isArray(child) ? child : [child]) {
      callback(tag, element);
      visitXml(element, callback);
    }
  }
}
for (const fixture of fixtures) {
  measuredWidths = fixture.measuredWidths;
  test(fixture.file, () => {
    measuredWidths = fixture.measuredWidths;
    const baseline = readFileSync(new URL('./fixtures/fcpxml-preview-regression/' + fixture.file, import.meta.url));
    assert.equal(createHash('sha256').update(baseline).digest('hex'), fixture.sha256);
    const expected = parser.parse(baseline.toString());
    // 样本只提供布局与时间基准。按样本画幅和帧率独立构造预期名称。
    const ratio = fixture.spec.format.orientation === 'landscape' ? '16x9' : '9x16';
    const name = `subtitles_${ratio}_${fixture.spec.frameRate}fps`;
    visitXml(expected, (tag, child) => {
      if (['project', 'media', 'ref-clip'].includes(tag)) child['@_name'] = name;
    });
    const actual = parser.parse(generateFcpxml(fixture.entries, fixture.spec));
    let titles = 0;
    const duration = Math.round(fixture.entries.at(-1).endSeconds * fixture.spec.frameRate) * 100 + '/' + fixture.spec.frameRate * 100 + 's';
    visitXml(actual, (tag, child) => {
      if (tag === 'title') titles++;
      if (['sequence', 'gap', 'ref-clip'].includes(tag)) assert.equal(child['@_duration'], duration);
    });
    assert.equal(titles, 3);
    assert.deepEqual(normalizeXml(actual), normalizeXml(expected));
  });
}
/* 独立验证尺寸算法，测量值不从生成结果回填。 */
test('布局与预览规则', () => {
measuredWidths = { '甲乙丙': 120 };
for (const orientation of ['portrait', 'landscape'] as const) {
  for (const fontSize of [35, 50]) for (const padding of [5, 40]) {
    const spec = { orientation, fontSize, backgroundHorizontalPadding: padding, backgroundVerticalPadding: padding };
    const layout = getSubtitleBackgroundSize('甲乙丙', spec);
    const expectedWidth = fontSize === 50
      ? (120 + padding) * (orientation === 'portrait' ? 1.025 : 1.03)
      : orientation === 'portrait' ? 120 + padding + 21.20688 : (120 + padding) * 1.03;
    assert.ok(Math.abs(layout.width - expectedWidth) < 1e-9);
    const height = orientation === 'portrait' ? 1920 : 1080;
    assert.equal(layout.height, fontSize * height * 0.0009 + padding);
    assert.equal(layout.offsetY, fontSize === 50 ? -6.5 : orientation === 'portrait' ? 0.0017045 * height : 0);
    const preview = getPreviewSubtitleBackgroundLayout('甲乙丙', spec);
    assert.equal(preview.width, 120 + padding);
    assert.equal(preview.offsetY, 1);
    const multiline = getSubtitleBackgroundSize('甲乙丙\n甲乙丙', spec);
    assert.equal(multiline.width, 120 + padding);
    assert.equal(multiline.offsetY, 0);
    assert.equal(multiline.lineCount, 2);
  }
}
});

/* 两小时后的绝对时间能区分标称小数与标准分数帧率。 */
test('八种项目帧率的长时间导出和背景同步', () => {
  const fixture = fixtures.find(({ spec }) => spec.backgroundStyle.isEnabled);
  measuredWidths = fixture.measuredWidths;
  const startSeconds = 7200;
  const endSeconds = startSeconds + 2;
  const entry = { ...fixture.entries[0], startSeconds, endSeconds };
  for (const [frameRate, units, scale] of [
    [23.976, 1001, 24000], [24, 100, 2400], [25, 100, 2500], [29.97, 1001, 30000],
    [30, 100, 3000], [50, 100, 5000], [59.94, 1001, 60000], [60, 100, 6000],
  ] as const) {
    const xml = parser.parse(generateFcpxml([entry], { ...fixture.spec, frameRate }));
    const start = Math.round(startSeconds * scale / units) * units;
    const end = Math.round(endSeconds * scale / units) * units;
    const gap = xml.fcpxml.resources.media.sequence.spine.gap;
    assert.equal(xml.fcpxml.resources.format['@_frameDuration'], `${units}/${scale}s`);
    for (const clip of [gap.title, gap.video]) {
      assert.equal(clip['@_offset'], `${start}/${scale}s`);
      assert.equal(clip['@_duration'], `${end - start}/${scale}s`);
    }
    visitXml(xml, (tag, child) => {
      if (['sequence', 'gap', 'ref-clip'].includes(tag)) assert.equal(child['@_duration'], `${end}/${scale}s`);
    });
  }
});

test('首次选择、偏好恢复、切换帧率和清空项目', async () => {
  const { useAppStore, readProjectFrameRate } = await import('../src/store/useAppStore');
  const { getState } = useAppStore;
  assert.equal(getState().frameRate, null);
  assert.throws(() => getState().importSrtContent(''), /frame rate/);
  let saved = 'invalid';
  const localStorage = { getItem: () => saved, setItem: (_key: string, fps: string) => { saved = fps; } };
  Object.assign(globalThis, { window: { localStorage } });
  try {
    assert.equal(readProjectFrameRate(), null);
    getState().setFrameRate(60);
    measuredWidths = { '甲乙丙': 120 };
    getState().importSrtContent('1\n00:00:00,000 --> 00:00:01,000\n甲乙丙');
    getState().updateTimelineClipText(getState().workingTimeline[0].id, '甲乙');
    const timeline = getState().workingTimeline;
    assert.equal(timeline.length, 1);
    getState().setFrameRate(59.94);
    assert.equal(getState().workingTimeline, timeline);
    assert.equal(timeline[0].text, '甲乙');
    getState().resetSubtitleStyle();
    assert.equal(getState().frameRate, 59.94);
    const { getFcpxmlExportSpec } = await import('../src/domain/fcpxmlExport');
    const spec = getFcpxmlExportSpec(getState().subtitleStyle, getState().frameRate!);
    const artifact = buildFcpxmlExportArtifact(timeline, spec, '编辑.srt');
    assert.equal(artifact.fileName, '编辑_9x16_59.94fps.fcpxml');
    assert.equal(parser.parse(artifact.content).fcpxml.resources.format['@_frameDuration'], '1001/60000s');
    getState().clearProject();
    assert.equal(getState().frameRate, 59.94);
    assert.equal(readProjectFrameRate(), 59.94);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
  assert.equal(readProjectFrameRate(), null);
  getState().setFrameRate(25);
  assert.equal(getState().frameRate, 25);
});

test('全部画幅和帧率共用导出主名，XML 属性按原文还原', () => {
  const sourceName = `京都 Vlog.2 & "A" <B> 'C'`;
  for (const [orientation, ratio] of [['portrait', '9x16'], ['landscape', '16x9']] as const) {
    const fixture = fixtures.find(({ spec }) => spec.format.orientation === orientation);
    measuredWidths = fixture.measuredWidths;
    for (const frameRate of [23.976, 24, 25, 29.97, 30, 50, 59.94, 60]) {
      const spec = { ...fixture.spec, frameRate };
      for (const fileName of [sourceName + '.SRT', '  ', '.srt']) {
        const expected = `${fileName.startsWith(sourceName) ? sourceName : 'subtitles'}_${ratio}_${frameRate}fps`;
        const artifact = buildFcpxmlExportArtifact(fixture.entries, spec, fileName);
        assert.equal(artifact.fileName, expected + '.fcpxml');
        const { resources, library } = parser.parse(artifact.content).fcpxml;
        assert.equal(library.event['@_name'], 'SRT2FCPXML');
        assert.equal(library.event.project['@_name'], expected);
        assert.equal(resources.media['@_name'], expected);
        const reference = library.event.project.sequence.spine.gap['ref-clip'];
        assert.equal(reference['@_name'], expected);
        assert.equal(reference['@_ref'], resources.media['@_id']);
      }
    }
  }
});
