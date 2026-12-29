# Technical Design: SRT to FCPXML Converter

## 1. 项目目标与范围

本项目是一个纯浏览器运行的字幕转换与编辑工具，目标是将 `.srt` 字幕文件转换为 Final Cut Pro 可导入的 `.fcpxml` 文件，并在导出前提供接近目标视频场景的字幕预览和轻量编辑能力。

当前系统覆盖以下核心能力：

- 导入并解析 `.srt` 字幕文件。
- 基于 Target Video Orientation、字号和安全宽度对字幕进行自动重排。
- 在浏览器内预览字幕样式、Target Video Orientation 和短视频平台浮层。
- 上传参考音频，基于音频播放和波形辅助检查字幕时间线。
- 在时间线中编辑字幕文本、拆分字幕片段、按播放头切开片段、修剪片段边界。
- 将当前工作时间线导出为 Final Cut Pro 兼容的 `.fcpxml` 文件。

当前系统不覆盖以下能力：

- 不导入或解析真实视频文件。
- 不在服务端处理字幕、音频或导出任务。
- 不保证浏览器预览与 Final Cut Pro 渲染结果完全像素一致。
- 不支持多人协作、云端存储或项目管理。
- 不直接编辑 Final Cut Pro 工程文件，只生成可导入的 FCPXML。

## 2. 总体架构

系统采用纯前端架构，由 Vite 构建、React 负责 UI 与状态组织。所有字幕解析、预览、编辑和 FCPXML 生成都在浏览器内完成，项目不依赖后端服务。

跨组件应用状态由 `store/useAppStore.ts` 负责管理，并通过 domain slices 拆分职责。workspace 级命令放在触发交互的已有组件中：`SettingsPanel` 负责浏览器文件读取、参考音频选择、清空项目和 Subtitle Reflow，`Header` 负责 FCPXML 下载触发，`PreviewPanel` 负责进入 Subtitle Editing Mode，`TimelineEditor` 负责退出 Subtitle Editing Mode。顶层应用 `App.tsx` 主要负责 workspace 编排、播放 hook 接入、全局快捷键和 SEO 同步。

store 主要维护以下状态：

- 上传后只读的 Imported SRT Snapshot `sourceSrtEntries`，只作为自动重排和重建 Working Timeline 的输入。
- root store 独立维护项目帧率 `frameRate`，通过 `setFrameRate` 更新并保存偏好。
- 当前 Working Timeline `workingTimeline`。
- 字幕样式与导出参数 `subtitleStyle`，其中包含 Target Video Orientation、字号、平台浮层选择，以及字幕背景开关、颜色、透明度、圆角和横纵总留白。
- 参考音频文件、浏览器 object URL 与 Waveform 解码状态。
- Subtitle Editing Mode、Clip Selection 和编辑会话状态。

播放状态、当前播放时间和总时长仍由 `hooks/usePlayback.ts` 封装，因为它们依赖浏览器 `Audio` 实例、`requestAnimationFrame` 和手动 seek 副作用。

主要模块职责如下：

- `components/settings/`：负责字幕文件、音频文件、Target Video Orientation、帧率、平台浮层和字幕样式设置。
- `components/preview/`：负责字幕预览、播放控制、平台浮层和字幕渲染。
- `components/editor/TimelineEditor.tsx`：负责独立的波形时间线编辑模式。
- `hooks/usePlayback.ts`：封装播放时间、音频同步和当前字幕片段计算。
- `hooks/useAudioWaveform.ts`：作为 Waveform 解码的 React 生命周期 adapter，在参考音频变化时触发 media slice action。
- `store/`：负责 Imported SRT Snapshot、Working Timeline、字幕样式、媒体文件状态、Waveform 解码状态、Subtitle Editing Mode 和 Clip Selection 的跨组件状态管理。
- `utils/`：负责 SRT 解析、文本归一化、字幕预览布局与背景尺寸计算、Waveform 采样和 Working Timeline 结构性编辑操作。
- `domain/frameRate/`：统一定义帧率、秒数与帧号换算和帧边界量化。
- `domain/fcpxmlExport/`：组合画幅、样式和项目帧率，生成导出主名与下载文件名。
- `utils/fcpxml.ts`：负责将当前工作时间线生成 FCPXML。
- `i18n.tsx` 与 `seo.ts`：分别负责双语文案和页面 SEO 元数据同步。

SEO 使用 `https://tools.xinranliu.me/srt-to-fcpxml/` 作为工具的正式地址。`index.html` 提供初始 canonical 与分享地址，`seo.ts` 在语言切换时保持同一页面身份，并同步 WebApplication 结构化数据。作者链接指向个人主站，应用的 sameAs 指向工具仓库。分享图片维护在 `public/assets/og-image.png`，由 Vite 原样复制到构建产物。初始 HTML 与运行时 SEO 均使用其正式绝对地址，不引用 `docs/` 图片，不依赖专用构建插件。

界面初始化优先读取 `manual-preferred-language` 中用户手动选择的中文或英文；没有有效手动偏好时，按浏览器语言偏好顺序匹配中文或英文，均不支持时回退英文。自动匹配结果不持久化；用户手动切换时保存偏好，供刷新及后续访问使用。`preferred-language` 不参与初始化判断。

`components` 与主界面的对应关系如下：

- 顶部栏：`components/layout/Header.tsx`，承载应用标题、语言切换、外部链接和 FCPXML 导出入口。
- 左侧设置栏：`components/settings/SettingsPanel.tsx`，组合文件上传、音频上传、Target Video Orientation、帧率、平台浮层、字幕样式和重新排布入口。
- 右侧预览区：`components/preview/PreviewPanel.tsx`，组织预览标题、进入时间线编辑入口和播放器。
- 预览播放器：`components/preview/player/PreviewPlayer.tsx`，负责画布比例、背景图、平台浮层、当前字幕和播放控制的整体布局。
- 平台浮层：`components/preview/overlays/`，负责小红书、抖音或干净预览模式的界面模拟。
- 时间线编辑界面：`components/editor/TimelineEditor.tsx`，进入编辑模式后替换主界面，根据 Target Video Orientation 组织编辑预览和 Waveform Timeline；横屏使用上预览、下时间线布局，竖屏保留侧栏预览，播放控制、缩放控制和局部编辑命令跟随 Waveform Timeline。
- 轻提示：`components/message/`，用于上传成功、重新排布成功、导出开始和错误提示。

架构上的核心边界是：UI 组件只负责用户交互和展示，跨组件状态由 `store` 管理，字幕时间线的结构性变更集中在 `utils` 层，FCPXML 导出逻辑独立在 `utils/fcpxml.ts` 中。这使得预览、编辑和导出可以共享同一份 Working Timeline，同时避免导出协议细节散落在 UI 组件中。

## 3. 核心数据流

系统的核心数据流围绕当前工作时间线展开。用户上传的 SRT 文件会先被解析为只读的 Imported SRT Snapshot `sourceSrtEntries`，随后按当前字幕样式和 Target Video Orientation 进行重排，形成用于预览、编辑和导出的 Working Timeline。

主流程如下：

1. 用户先在 Target Video Orientation 下方选择项目帧率，再上传 `.srt` 文件。
2. `parseSrt` 将文件内容解析为 Imported SRT Snapshot，并保存为 `sourceSrtEntries`。
3. `reflowWorkingTimeline` 以 `sourceSrtEntries` 为输入，根据当前 Target Video Orientation、字号、安全宽度和帧率生成新的工作时间线。
4. `PreviewPlayer` 根据当前播放时间从工作时间线中选择正在显示的字幕片段，并用当前样式渲染预览。
5. 用户可上传参考音频进入时间线编辑模式，编辑操作会直接回写工作时间线。
6. 用户确认执行 Subtitle Reflow 或切换 Target Video Orientation 时，系统再次以 `sourceSrtEntries` 为输入重建 Working Timeline，手动调整过的文本、拆分和换行可能被替换。
7. 导出时，`generateFcpxml` 读取当前工作时间线和字幕样式，生成 `.fcpxml` 文件。

工作时间线是系统内部最重要的数据结构。Working Timeline 仍然是预览、编辑和导出的单一事实来源：用户在预览和时间线编辑中看到的字幕内容，就是最终导出 FCPXML 的数据来源。Imported SRT Snapshot 不是第二份可编辑时间线，也不参与预览、编辑或导出；它只保存上传文件解析后的源字幕，用于在导入、Subtitle Reflow 和 Target Video Orientation 切换时重新生成 Working Timeline。

当用户在已有 Working Timeline 的情况下切换 Target Video Orientation，系统会先确认该操作会重新排布当前字幕；确认后通过 root store action 更新字幕样式，并从 Imported SRT Snapshot 执行 Subtitle Reflow，重建 Working Timeline。取消确认时，Target Video Orientation 和 Working Timeline 都保持不变。没有导入字幕时，Target Video Orientation 可以直接切换。

音频数据只参与播放和 Waveform 展示。音频文件会被转换为浏览器 object URL 供播放使用，并由 media slice 触发 Web Audio API 解码生成 Waveform 采样；这些数据不会写入 FCPXML，也不会改变字幕导出的结构。

## 4. 关键设计决策

### Working Timeline 作为单一事实来源

系统没有同时维护“预览字幕”“编辑字幕”和“导出字幕”多份可变数据。上传后的字幕会被保存为只读 Imported SRT Snapshot，并转换为当前工作时间线；之后文本编辑、片段拆分、播放头切开和边界修剪都直接作用于 Working Timeline。用户确认执行全局 Subtitle Reflow 或切换 Target Video Orientation 时，系统会从 Imported SRT Snapshot 重建 Working Timeline，而不是在旧方向已经拆分过的 Subtitle Clips 上继续局部重排。

这个设计降低了状态同步复杂度，也避免用户看到的预览结果与最终导出数据不一致。代价是用户执行重新排布全部字幕时，会改变当前 Working Timeline，并可能替换手动调整过的文本、拆分和换行，因此该操作需要确认。

### 前端预览与导出共享布局模型

前端预览和 FCPXML 导出共享同一套核心参数，包括 Target Video Orientation、参考分辨率、字号、帧率和逻辑换行结果。字幕文本会先根据安全宽度和字号被处理成 Logical Preview Lines，再用于预览展示和自动拆分。

Target Video Orientation 当前固定为 portrait `1080x1920` 或 landscape `1920x1080`。它决定浏览器预览比例、Subtitle Reflow 的安全宽度、FCPXML format 资源的宽高，以及导出字幕在目标画幅中的位置。第一版横屏只支持干净预览；小红书和抖音平台浮层仍限定在竖屏预览中。

Web 预览的目标是尽量接近 Final Cut Pro 中的字幕位置和尺寸，但它不是最终渲染的权威来源。Final Cut Pro 的字体引擎、模板渲染和坐标系统与浏览器不同，因此项目明确以 FCP 导入结果为最终准则。

### 时间统一量化到帧边界

`src/domain/frameRate/` 统一定义 23.976、24、25、29.97、30、50、59.94、60 fps。root store 将未选择的 `frameRate` 设为 null，阻止导入和导出。浏览器 localStorage 只记录帧率选项（`srt-to-fcpxml.frameRate`），清空项目和重置字幕样式均保留选择。缓存无效或读取失败时要求重新选择，写入失败时保留当前会话选择。

切换帧率保留 Working Timeline 的时间、文本和分段，不触发 Subtitle Reflow。后续编辑和导出按新帧率计算。23.976、29.97、59.94 分别使用 24000/1001、30000/1001、60000/1001。FCPXML 从每个绝对起止时间独立求帧号，帧号差决定时长，字幕和背景共享边界。

字幕片段的开始和结束时间在重排、拆分、切开和修剪时都会按当前 `frameRate` 量化到帧边界。导出 FCPXML 时，时间会进一步转换为 FCPXML 使用的分数时间表达。

这个决策的主要目的是避免 Final Cut Pro 导入时报出片段不在编辑帧边界上的问题。它也让时间线编辑行为更接近视频剪辑软件中的帧级时间模型。

### 音频只作为编辑参考

参考音频用于播放同步和波形展示，帮助用户检查字幕节奏和位置。它不会被嵌入导出的 FCPXML，也不会作为项目媒体资源写入 XML。

这个设计让导出文件保持简单：FCPXML 只描述字幕标题片段，用户仍然在 Final Cut Pro 中管理真实视频和音频素材。

### Waveform 解码归 media slice 所有

Waveform 是参考音频派生出的展示数据，不是独立的字幕编辑事实来源。media slice 负责保存 Waveform 采样、解码音频时长、加载状态和来源音频文件，并在参考音频变化时复用同源解码结果或忽略过期的异步解码结果。

`utils/waveform.ts` 只负责纯解码和采样算法，`useAudioWaveform.ts` 只作为 React 生命周期 adapter 触发解码。`TimelineEditor` 消费 Waveform 结果来渲染 Waveform Timeline，但不直接拥有 Web Audio API 细节。

### FCPXML 使用 Custom Title 模板

导出逻辑使用 Final Cut Pro 内置的 Custom title 模板生成字幕标题片段。该模板路径稳定、跨语言和跨版本兼容性较好，并且没有额外预设动画干扰。

`<title>` 的 `offset` 表示字幕在主时间线上的出现位置，`duration` 表示持续时间；`start` 则是字幕生成器内部的起始时间。当前实现固定使用 `start="3600s"`，避免将外部时间线时间误用为生成器内部时间，导致字幕在 FCP 中存在片段但不显示文字。

导出主名为 `{SRT 主名}_{画幅}_{帧率}fps`。仅移除末尾的 `.srt` 扩展名（忽略大小写），空主名使用 `subtitles`。画幅取 `16x9` 或 `9x16`，帧率使用标称值。下载文件追加 `.fcpxml`，项目、复合片段资源和引用共用主名，在写入 XML 属性时转义。事件名固定为 `SRT2FCPXML`。

全部 Subtitle Clips 和启用的矩形背景统一放在复合片段资源 `<media><sequence>` 中；项目 Primary Storyline 的透明 Gap 通过正 `lane="1"` 的单个 `<ref-clip>` 引用该资源。复合片段内部保留全时长透明 Gap 和现有背景、文字连接层级；内部与外层引用均从 `0s` 开始，保留 Working Timeline 的首段空白和字幕间隔。关闭背景时仍输出同一个复合片段。

开启字幕背景时，FCPXML 会为每个 Subtitle Clip 额外输出一段位于字幕下方的矩形生成器，作为该字幕片段的背景框；背景框与对应 `<title>` 使用相同的 `offset` 和 `duration`，避免 Subtitle Gap 中继续显示底板。透明 Gap 保留在 Primary Storyline 中作为时间和连接锚点，矩形背景使用正 `lane="1"`，字幕文字使用正 `lane="2"`，确保用户把生成内容复制到真实项目后，背景和文字都位于 Primary Storyline 画面上方，且文字位于背景上方。每个背景框根据该 Subtitle Clip 的 Logical Preview Lines、字号和横纵总留白独立计算宽高，再根据 Target Video Orientation 选择对应的矩形中心点并换算坐标。字幕安全宽度只控制文字换行，不截断用户设置的背景留白。浏览器 preview rendering 与 FCPXML 共用同一套背景尺寸算法，背景颜色、透明度和圆角也来自同一份字幕样式。关闭字幕背景时，FCPXML 只输出 `lane="1"` 的字幕标题片段，不声明矩形生成器资源，也不为 Subtitle Clip 输出背景 `<video>`。横屏字幕标题还会写入 Custom title 的内部文字位置参数，以匹配 Final Cut Pro 手动调整后的底部字幕高度；竖屏字幕标题保留现有外层 `adjust-transform` 位置，不写入该内部位置参数。

## 5. 已知限制与后续方向

当前系统存在以下限制：

- 浏览器预览无法保证与 Final Cut Pro 的最终渲染完全像素一致。
- 字幕宽度测量依赖浏览器 canvas 和近似 fallback，不同字体、系统和语言下可能存在误差。
- 当前自动换行主要基于安全宽度和字符测量，尚未针对所有语言的断词规则做专门优化。
- 时间线编辑暂不支持撤销/重做、磁性吸附、批量选择和批量移动。
- 导出的 FCPXML 只包含字幕标题片段，以及开启字幕背景时对应的字幕背景框生成器；不包含真实视频、音频或完整剪辑工程结构。
- 项目当前缺少自动化测试，核心工具函数仍主要依赖人工验证和 TypeScript 静态检查。

后续可以优先演进以下方向：

- 为 `utils` 层补充单元测试，覆盖 SRT 解析、时间量化、字幕重排、片段拆分和 FCPXML 生成。
- 增强多语言换行策略，尤其是中英文混排、长英文单词和手动换行的处理。
- 引入撤销/重做栈，让时间线编辑更适合连续调整。
- 增加时间线吸附能力，例如吸附到相邻片段边界、播放头或音频节奏点。
- 将关键架构决策在需要时迁移到 `specs/adr/`，用独立 ADR 文件记录背景、备选方案、结论和影响。


### 导入标点处理

SRT 上传区域紧邻“去除字幕标点”复选框，默认勾选。该选项由 timeline slice 管理；切换只更新后续重建参数，不直接修改 Working Timeline。导入、确认 Subtitle Reflow 或确认 Target Video Orientation 切换时，从完整的 Imported SRT Snapshot 读取文本，先保留标点执行宽度测量和自动切分，再按选项清理各片段标点。宽度溢出时，在可容纳文字末尾 30% 内选择最靠近上限的有效断句标点；数字内部符号不作为断点，连续标点和紧随的闭引号、右括号尽量归前段，且不得超过宽度上限。没有有效标点时优先保持英文单词完整，单词本身超宽时按完整字符切分。Manual Line Break 保留为明确边界。清理后不合并片段，时间按清理前的各行文本权重分配。

标点处理保留 Manual Line Break、拉丁单词内部的撇号与连字符，以及数字之间的小数点、分组符等数字格式符号。英文词间标点以空格分隔，中文标点直接移除。纯标点片段清理后不创建 Subtitle Clip，其时间范围保留为 Subtitle Gap。取消选项后确认重新排布，可从原始快照恢复标点；重新排布遵循现有覆盖手动编辑的确认流程。


### Playhead Cut

Playhead Cut 以当前帧率量化后的 Playhead 为时间切点，前段结束时间与后段开始时间相同，不插入 Subtitle Gap。文字按该时间在 Subtitle Clip 内的比例，选择最近的内部完整 grapheme 边界；不按标点、空格、Manual Line Break 或英文单词边界移动切点，不清理标点。最近内部边界不能形成两段非空文字时不执行切分。按钮与快捷键的可用性采用相同的帧量化时间与文字可拆分条件。文字切点是比例估算，不代表逐字音频对齐。

### Playhead 与 Clip Selection

Subtitle Editing Mode 在暂停播放或显式 Timeline Seek 后，自动选中 Playhead 所在的 Subtitle Clip；落在 Subtitle Gap 时清除选择。连续播放不更新 Clip Selection，Inline Clip Editing 期间不自动改变选择。手动单击 Subtitle Clip 只改变选择，不移动 Playhead。Clip Split 和 Playhead Cut 对选中片段执行，并继续遵守各自的逻辑行数、文本可拆分性和时间边界条件。


### 字幕背景样本校准

`utils/subtitleLayout.ts` 统一派生背景宽高与向下的参考像素偏移，供浏览器预览和 FCPXML 使用。字号 35 或 50 的单行字幕按横竖屏应用独立的 FCP 样本补偿，具体数值与范围见 `subtitle-background-sizing-framework.md`。预览按画布比例缩放背景偏移；导出将偏移转换为向上为正的矩形归一化坐标，不重复补偿尺寸。


## 浏览器预览的独立字体布局

浏览器预览通过 `getPreviewSubtitleBackgroundLayout` 使用浏览器文字排版宽度加横向总留白，不应用 FCP 的加宽比例或固定加宽。背景高度采用行数、字号换算高度及纵向总留白；垂直中心依据浏览器字体行盒和实际字形 ascent/descent 度量定位，不应用 FCP 垂直偏移。文字位置保持不变，背景作为独立 sibling layer 绘制。

本文的 FCP 校准参数表与共享补偿说明仅适用于导出路径；预览与导出共用样式输入及基础字体测量能力，分别计算各自渲染模型的背景布局。`getSubtitleBackgroundSize` 保留 FCP 导出的既有计算，预览函数不参与导出。


## 产品使用统计

生产构建通过 Umami Cloud 脚本自动统计 PV 和 UV；开发环境不加载统计脚本。统计初始化与事件上报由 `src/utils/analytics.ts` 统一管理，UI 在业务节点调用上报工具，统计加载或请求失败不影响业务流程。

| 事件 | 统计口径 |
| --- | --- |
| `subtitle_file_selected` | 用户实际选择 SRT 文件，取消文件选择不计入。 |
| `subtitle_processing_succeeded` | 上传文件读取、解析及初始 Working Timeline 生成完成，导入 action 成功返回。 |
| `subtitle_processing_failed` | 上传文件读取、解析或初始 Working Timeline 生成流程抛出错误。 |
| `download_started` | 已触发浏览器 FCPXML 下载，不代表文件最终保存成功。 |
| `editing_completed` | 提交当前文本草稿后主动退出 Subtitle Editing Mode，按钮与退出快捷键共用此口径；无需实际修改内容。 |

处理成功与失败仅统计上传流程；后续 Subtitle Reflow 不重复计入。事件不附加文件名、字幕内容、音频内容或原始错误信息。统计脚本尚未就绪或被阻止时跳过事件，不缓存业务内容。

### 工具介绍与使用说明入口

Header 展示随界面语言切换的简短用途与本地媒体处理说明，并提供对应语言的 GitHub 用户指南入口。指南在新标签页打开，当前编辑会话继续保留。完整介绍和操作流程由仓库文档维护，工具页不增加长文区。初始 HTML 与运行时 SEO 的英文描述保持一致；运行时按所选语言同步描述及 WebApplication 数据。可见介绍由 React 渲染，不增加正文预渲染流程。
