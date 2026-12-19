# The Winter Ribbon — 冬日谱带 · 实现与验收记录

日期：2026-12-17 · 场景：`#page-christmas` → 第 06 章 `ribbon`
曲目：原创钢琴小品 **《A Ribbon of Winterlight》（冬日微光）**

---

## 1. 它是什么

在主树 `The Tree of Us` 的第 06 章（索引 `06 The Winter Ribbon`，以及树根处的黄铜音乐盒按钮 `.tou-node-music`）里，加入一台可亲手摇动的自动钢琴：

- **一层真实的大谱表乐谱**：高音谱号 + 低音谱号、G 大调调号、6/8 拍号、小节线、连梁、附点、力度/声部关系全部由 VexFlow 逐小节排印为 32 段 SVG，横向拼成一张连续纸带。
- **一层对齐的自动钢琴穿孔轨道**：右手（RH）和左手（LH）两条轨道，孔位与音符起点对齐、孔长与音符时值对应。
- **一条穿在乐谱上的记忆与愿望花环彩带**：纸带顶部空白边距横向穿行一条原创圣诞丝带（酒红绸带 + 金线 + 冬青红果 + 松针 + 金星，`graphics/photo-garland-ribbon.svg`）。丝带上的素材来自站点真实数据（`window.photosData` 与 `window.appData.wishes`，不复制、不伪造），并且有**两种形式**：
  1. **悬挂在丝带上**：真实照片（圆形黄铜挂坠、拍立得、椭圆相框三种形态）与真实愿望纸签（`--wish`，显示愿望文字，已开花的愿望带金星火漆）交错悬挂；
  2. **平放在纸带下缘（不挂在丝带上）**：真实愿望以火漆封口的窄纸笺（`.wr-wish-slip`）躺在低音谱表与穿孔轨道之间的空白边距里，已开花的用金色火漆与暖色纸面区分。
  没有照片和愿望时仅保留丝带花环。
- **机械纸带装置**：胡桃木卷轴、黄铜齿轮、黄铜读取框（桌面宽框 / 移动端窄框）、读谱线、木质机座与下方键盘；演奏时卷轴和齿轮随同一时间轴转动。
- **会发光的键盘**：C2–D6（MIDI 36–86，30 白键 + 21 黑键）共 51 键，当前正在发声的实际音高会同时点亮。
- **声音**：本地托管的 Salamander Grand Piano V3 17 个钢琴采样（Web Audio 采样器，按最近音高变速移调），配合自写的前瞻调度器；采样不可用时自动退到安静的加法合成钢琴音色。
- **同步**：谱面、纸带孔位、读谱线、键盘、读数牌（音名/唱名/小节/声部/时值/左手音）和声音全部来自同一份乐曲数据与同一个时钟。

页面初次加载不自动播放、不弹庆祝/随机窗、不写任何 Firestore 数据，也不包含 mock 数据；从主树点击进入第 06 章时**保持静音 / idle，不会自动播放**，必须由访客在场景内点击 Play 才开始（详见第 4 节与 [`TREE_CAROLS_NOTES.md`](TREE_CAROLS_NOTES.md)）。

---

## 2. 曲目规格（单一数据源）

`tools/build_winter_ribbon_score.py` 生成唯一乐曲数据文件 `assets/winter-ribbon/winter-ribbon-score.js`（全局 `window.WINTER_RIBBON_SCORE`）。脚本内置自检：每小节左右手各 6 个八分音符。

| 项目 | 数值 |
|---|---|
| 曲名 | A Ribbon of Winterlight / 冬日微光 |
| 调性 | G Major（G 大调，1 个升号 F♯） |
| 拍号 / 速度 | 6/8，♩ = 92（八分音符基准 0.326087 s） |
| 篇幅 | 32 小节 = 192 个八分音符 |
| 结构 | A（1–8）– B（9–16）– A′（17–24）– Coda（25–32） |
| 音符事件 | 348 个（右手旋律 156 个，左手伴奏 192 个八分音符） |
| 和弦 / 踏板段 | 35 段，包含第 7、16、31 小节中途换和弦（如 m7 `Dsus4 → D7`、m16 `Dsus4 → D7`、m31 `Am7 → D7`） |
| 渐慢 | 第 31–32 小节（八分 180–192）渐进 ritardando，尾部速度系数 0.70 |
| 乐曲时间 | 63.3705 s；尾部余韵 1.4 s；进度条与读数牌总时长 64.3785 s（显示 1:04） |
| 右手旋律 | 严格按原始 32 小节旋律表生成 |
| 左手编配 | 完整 6/8 分解和弦 / 低音—和弦进行，32 小节每小节 6 个八分音符 |

同一份 `SCORE` 驱动：

1. VexFlow 记谱渲染（高/低音谱表、连梁、附点）；
2. 穿孔轨道 `<rect>` 的 x / 宽度（由 PCHIP 时间—纸带 x 映射得到）；
3. 读谱线、高亮音符/孔/键的判定；
4. 音频调度器的起音/释放时间；
5. 进度条、章节标签、当前小节与和弦显示。

---

## 3. 记谱与纸带实现

- **记谱**：本地 `assets/winter-ribbon/vendor/vexflow-bravura.js`（VexFlow 4.2.3，内嵌 Bravura 音乐字体）。每个小节在离屏容器中渲染为独立 SVG，再绝对定位拼成宽约 11888 px（桌面）/ 9514 px（移动端 366 px 视口）的纸带；首小节绘制谱号、G 调号、6/8 拍号与花括号连接。
- **时值**：八分音符 → 带符尾/连梁；四分音符 → 实心符头符干；附点四分 → 四分音符加附点。连梁按 6/8 的两大拍（第 1–3、4–6 个八分）成组。
- **对齐修复**：VexFlow 的 `Formatter.joinVoices()` 会把两只手当成同一谱表做横向避让，给高音谱表音符加 `x_shift`（最大约 13.9 px）。本实现只借用 joined tick context 来共享起音 x，渲染前将两个声部的 `x_shift` 清零，使左右手同一八分音符的符头中心重合。
- **锚点与读谱线**：每个八分音符位置取该 tick 上所有符头中心的平均值作为锚点，用单调 PCHIP 三次 Hermite 插值把全局八分音符时间映射到纸带 x。实测最大锚点偏差 **1.75 px**（第 8 小节右手附点音符处；其余 0–1 px），读谱线落在两手符头中间。
- **穿孔轨道**：RH 轨道 30 px、LH 轨道 38 px，孔高 4.4 px，按该声部音域（MIDI 最小–最大）映射 y；孔起点 = 该音符起音锚点 x，孔宽 = 起音至释放的纸带距离 − 1.6 px，最小 5 px。活跃状态下孔与符头同时变为金色。
- **照片与愿望彩带实现**：`buildGarland()` 在 `renderTape()` 最终化时把 `.wr-photo-garland` 挂进 `#wrTapeWorld`（随纸带平移），读取真实 `window.photosData` 与 `window.appData.wishes`；任一数据或完成状态变化时由 `renderChristmasRoom()` 调用 `WinterRibbon.refreshPhotos()`（别名 `refreshContent()`）刷新，并用内容签名去重避免无意义重建。32 小节均匀取 24–28 个点位：愿望点位按数量比例与照片点位交错分布，愿望再交替为“悬挂纸签”与“下缘平放纸笺”。悬挂饰件按屏幕宽度分布在 32 小节上方（跳过第 1 小节谱号/调号/拍号占用的左上角），用碰撞扫描避开高音区/加线上的右手音符（实测与最近高音符头的最小水平距 40.6 px，不遮挡音符），照片由 3 种相框（`bauble / polaroid / oval`）循环点缀；照片加载失败自动变为星形占位，不会出现破图。下缘纸笺放在 y≈260–296 px 的空白带内（低音谱表图形最低约 245.6 px，穿孔轨道背景从 312 px 开始），并保证纸笺之间至少 150 px 中心距，互不重叠、不压谱表与孔位。宽高/位置实测：悬挂饰件顶部 10–11 px、底边最高 74.3 px（高音谱表顶线在 76 px）；下缘纸笺顶部约 260–265 px、底边约 289–295 px。Cloudinary 上传的照片会请求 `w_112,h_112,c_fill,g_auto,q_auto,f_auto` 小缩略图，避免在纸带上重复下载原图。
- **读谱与交互**：悬停/点击音符可看音名、唱名、声部、小节、时值；点击音符可直接跳转/预览；进度条可拖动跳转；播放/暂停/重播/静音/音量都使用原生按钮与 range 控件。花环与纸笺只是装饰层（`aria-hidden`、`pointer-events:none`），不影响点击音符或原有交互。

---

## 4. 音频实现与同步

- **共享采样库**：第 01–05 章小曲与第 06 章共用 `assets/tree-of-us/music/tou-piano.js`（`window.TouPiano`）：**同一个 AudioContext + 同一份已解码的 17 个本地 mp3 采样缓存**。17 个采样（C2, D#2, F#2, A2, C3, D#3, F#3, A3, C4, D#4, F#4, A4, C5, D#5, F#5, A5, C6，约 1.2 MB）按最近音高以 `playbackRate` 变速移调；加载使用 3 个并发 worker + 最多 2 次重试；部分采样失败时其余音高仍可用（缺失项落到合成音色），全部失败时 `useSynth = true` 走柔和加法合成（6 个泛音、指数衰减、干/湿声混合）。真实点击进入圣诞树页面时，`showPage('christmas')` 在点击手势内调用 `TouPiano.warm()` 后台预解码采样；因此随后进入第 06 章不再重复创建 AudioContext、不再等待解码，也避免部分移动浏览器对第二个 AudioContext 的自动播放限制。
- **单时间轴**：`AudioContext.currentTime` 是播放位置唯一来源；`playStartCtxTime` 记录起点；调度器用 40 ms interval + 240 ms lookahead 提前安排采样源；视觉用 `requestAnimationFrame` 读取同一个位置。因为 AudioContext 与小曲引擎共享，暂停时**不再挂起整个 ctx**（避免影响其它场景），而是停止已排程音源、保存 `positionSec`；继续时按当前 `ctx.currentTime - positionSec` 重新排程，位置连续、不漂移。
- **状态机**：`idle → loading → playing ↔ paused → ended`；结束由 RAF 在 `END_SECONDS` 触发 `finishPlayback()`：读谱牌显示 `Fin`、进度条到达 64.38、时间 1:04、所有高亮清除、按钮变为 `Replay`，再次点击从 0 重播。跳转（含播放中拖动进度条）会停止旧音源、按新位置重排并保持播放状态。
- **安静的失败回退**：采样请求被阻止/解码失败时状态栏提示 "Piano samples unavailable — using a quiet synth fallback."，继续演奏不报错、不弹窗；若环境没有 Web Audio，则视觉纸带仍按时间轴走完（静音）。
- **离开与隐藏**：切出 `ribbon` 视图或标签页隐藏时自动暂停；若处于 loading 阶段离开页面则中止启动（不会在后台突然出声）；窗口宽度变化（>6 px）会按新宽度重建纸带并保留当前位置/播放状态。
- **播放启动与流畅度**：页面加载保持静音；进入圣诞树页面后，先在点击手势内 `TouPiano.warm()` 预解码共享采样（只准备、不出声），再在空闲时用 `WinterRibbon.warm()` 分片预渲染 32 小节纸带（每片约 ≤10 ms，VexFlow 逐小节在 `requestIdleCallback` 中完成），并预加载场景图片/背景。第 06 章**刻意不自动播放**：点击进入时只停止 01–05 章小曲并隐藏浮条，场景保持 idle，等待访客点击场景内的 Play 按钮；由于纸带已预渲染、共享采样已解码，手动点击 Play 后可立即开始，无同步渲染卡顿与 loading 等待。Pause / Restart / 进度条 / 静音 / 音量全部手动可用；离开该章时自动暂停。
- **运行时性能**：视觉帧更新只处理当前八分音符槽位的活跃事件（预建 `activeByEighth` 索引）并做最小 DOM class 差量，读数牌/时间/小节/和弦/段落文字只在内容变化时写入，避免每帧遍历 348 个事件与反复 `querySelectorAll`；孔位与点击热区用整段 SVG 字符串一次挂载，避免 700+ 次 `createElementNS`。

---

## 5. 文件清单

| 路径 | 说明 |
|---|---|
| `tools/build_winter_ribbon_score.py` | 原创曲谱数据生成 + 自检（32 小节、左右手各 6 个八分、和弦中途变化、ritardando、时间表） |
| `tools/build_winter_ribbon_assets.py` | 原创 SVG 资产生成器（卷轴、齿轮、读取框宽/窄、五线纸纹理、雪花、光斑、星徽等） |
| `assets/winter-ribbon/winter-ribbon-score.js` | 唯一乐曲数据（`window.WINTER_RIBBON_SCORE`） |
| `assets/winter-ribbon/winter-ribbon-engine.js` | VexFlow 渲染、纸带/孔/键盘、PCHIP 映射、共享采样读取与合成器、分片暖场 `warm()`、照片/愿望花环（悬挂纸签 + 下缘纸笺）、状态机与公共 API（`window.WinterRibbon`） |
| `assets/tree-of-us/music/tou-piano.js` | 第 01–05 章小曲与第 06 章共享的 `window.TouPiano`：单一 AudioContext、17 个钢琴采样的并发加载/解码/重试缓存与 `warm()` 预解码 |
| `assets/winter-ribbon/winter-ribbon.css` | 场景全部布局、视觉、响应式与 `prefers-reduced-motion` 样式（含主树第 6 索引、树下音乐盒、悬挂愿望纸签与下缘火漆纸笺样式） |
| `assets/winter-ribbon/graphics/*.svg` | 12 个原创 SVG（music-box、wooden-spool、brass-gear、brass-roller、brass-reader-frame 宽/窄、parchment-grain、subtle-snow、warm-bokeh、ribbon-crest、paper-guide、photo-garland-ribbon 可平铺圣诞花环丝带） |
| `assets/winter-ribbon/samples/*.mp3` | 17 个 Salamander Grand Piano V3 本地采样 + `NOTICE-salamander-CC-BY-3.0.txt` |
| `assets/winter-ribbon/vendor/vexflow-bravura.js` | VexFlow 4.2.3（Bravura build），本地托管 |
| `assets/winter-ribbon/vendor/LICENSE-vexflow.txt` | VexFlow MIT 许可全文 |
| `assets/winter-ribbon/vendor/LICENSE-bravura-OFL.txt` | Bravura 音乐字体 SIL OFL 1.1 全文与署名 |
| `assets/winter-ribbon/README.md` | 资产来源、许可与归属说明 |
| `index.html` | 引入 CSS/脚本（含 `tou-piano.js`）、第 6 索引项、树下 `.tou-node-music` 音乐盒、`#winterRibbonRoot`、`tou:view` 事件、离开圣诞页暂停钩子；`showPage('christmas')` 在点击手势内 `TouPiano.warm()` 并在页面显示后空闲调度 `WinterRibbon.warm()` |
| `tools/winter_ribbon_test.mjs` | CDP 真实浏览器功能/同步/回退/响应式验证与截图脚本 |
| `docs/winter-ribbon/*.jpg` | 桌面/移动/播放中/机械特写验收截图 |

---

## 6. 外部依赖与许可

| 资源 | 版本 / 来源 | 许可 | 仓库内记录 |
|---|---|---|---|
| VexFlow | 4.2.3 Bravura build（https://github.com/0xfe/vexflow） | MIT | `assets/winter-ribbon/vendor/LICENSE-vexflow.txt` |
| Bravura 音乐字体（内嵌于 VexFlow build） | Steinberg Media Technologies GmbH（https://github.com/steinbergmedia/bravura） | SIL Open Font License 1.1（保留字体名 "Bravura"） | `assets/winter-ribbon/vendor/LICENSE-bravura-OFL.txt` |
| Salamander Grand Piano V3（17 个采样子集） | Alexander Holm；https://github.com/sfzinstruments/SalamanderGrandPiano；子集经 https://github.com/tonejs/audio 获取 | **CC BY 3.0**（https://creativecommons.org/licenses/by/3.0/） | `assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`；页面底部 `.wr-credits` 亦展示署名 |

**必须保留的署名文本**（已显示在场景页脚）：

> Piano samples: Salamander Grand Piano V3 by Alexander Holm, licensed under Creative Commons Attribution 3.0 (CC BY 3.0). Selected samples are self-hosted and pitch-shifted for a compact web sampler.

其余资产（乐曲、场景插画、图形 SVG、CSS、引擎代码、生成脚本、测试脚本）均为本项目原创；没有使用 AI 生图或运行时外链 CDN。UI 字体仍沿用站点已有的自托管 Cormorant Garamond（OFL）与系统中文衬线/无衬线字体。

---

## 7. 验收结果（本机真实 Chrome Headless，2026-12-17）

复现命令（先在仓库根目录启动 `python3 -m http.server 8000 --bind 127.0.0.1`）：

```bash
node tools/winter_ribbon_test.mjs .refine-backup/wr http://127.0.0.1:8000/index.html
node tools/tree_verify.mjs
node tools/cdp_shots.mjs .refine-backup/tou http://127.0.0.1:8000/index.html
```

### 7.1 `winter_ribbon_test.mjs` 实测

| 检查 | 实测结果 |
|---|---|
| 桌面 1440×900 布局 | 32 小节、348 孔、348 SVG 音符、51 键、193 锚点；纸带世界宽 11888 px；机器顶 269 / 高 394；键盘顶 735；控制台顶 823；Play 按钮顶 836 / 高 46，**纳入首屏**；无横向溢出（scrollW = innerW = 1440） |
| 记谱对齐 | `maxAnchorDiff = 1.75 px`（第 8 小节 m08-rh-3）；次像素级别 |
| 照片花环彩带 | `.wr-photo-garland` 在 `#wrTapeWorld` 内随纸带滚动；24 个照片饰件全部加载成功（0 破图）、3 种相框（bauble/polaroid/oval）；与最近高音符头最小水平距 40.6 px；饰件顶部 11 px / 底边 74.3 px，不触碰 76 px 的高音谱表顶线 |
| 照片数据刷新 | 把 `window.photosData` 临时减为 3 张并调用 `WinterRibbon.refreshPhotos()` → 饰件数 24→9；恢复 6 张后 24 个饰件全部重新加载，花环容器仅 1 个（刷新不叠加） |
| 愿望素材与两种形式 | 临时加入 5 条真实结构愿望并刷新：悬挂照片 12、悬挂愿望纸签 6、下缘平放火漆纸笺 6（含已开花金星火漆）；悬挂饰件底边 ≤76 px（实测 74.x）、下缘纸笺位于 260–296 px 空白带内、无重叠（中心距 ≥150 px）；恢复无愿望后两类愿望装饰均归零，花环容器仍仅 1 个 |
| 音频与播放 | 17/17 采样解码成功（`useSynth:false`），点击 Play 后位置推进，1.9 s 时 2 个活跃音符 / 2 个活跃孔 / 2 个活跃键，读数牌 `G5 · Sol`，按钮变 `Pause` |
| 暂停 / 继续 | 暂停后 500 ms 位置完全冻结（2.309→2.309），继续后恢复推进并保持同一时钟 |
| 跳转 | `seekToEighth(102)` → `Bar 18 / 32`、`Section A′ · 重现 · Return`、`D/F#`；播放中拖动进度条到 20.00 s 保持 playing，位置 20.51 s、小节 11，暂停后位置 20.5067 s |
| 音符 / 孔 / 读谱线同步 | 20.5 s 活跃音符 `m11-rh-2`（C6）的符头中心与对应孔起点差 **0 px**，该孔覆盖读谱线（`holeCoversReadLine:true`） |
| 悬停提示 | `B4 · Si · Right hand · bar 1 · eighth note`，可见 |
| 重播 | Restart 后 1.17 s 播放中；自然结束（从 63.28 s 播至尾）→ `status:ended`、标签 `Replay`、读数牌 `Fin`、高亮 0、`now=1:04` 与 `total=1:04` 一致、进度条 64.38/64.38；点击 Replay 后 0.7 s 已重新播放 |
| 静音 / 音量 | 点击静音 `aria-pressed=true`、`Muted`；再点恢复 `Sound on`；音量 range 改为 0.35 写入状态 |
| `prefers-reduced-motion` | 模拟 reduce 后背景雪花动画 `none`、树下音乐盒光晕 `none`、按钮过渡 `0s` |
| 加载取消 | 阻止 mp3 请求后点击 Play（loading）并切回主树：3.4 s 后仍为 `idle`，不会后台出声 |
| 采样失败回退 | 阻止全部 mp3 后重新点击 Play：`samplesBuffered:0`、`useSynth:true`、状态栏 `Playing with quiet synth fallback.`，继续推进且有 2 个活跃音符 |
| 移动端 390×844 | 纸带布局宽 366 px（32 小节、348 孔、9514 px 世界宽）、纸带高 394 px、无横向溢出（scrollW=390）、整页高 1599 px（测试环境导航变量 177 px），播放正常、2 个活跃孔，场景内无破图（`wrBrokenImages: []`） |
| 控制台 | 无脚本异常；仅有离线环境下的 Firestore 离线日志（既有）以及回退测试中故意阻断采样产生的 `console.warn` |

> 说明：`winter_ribbon_test.mjs` 在测试中通过 DevTools 拦截 Firestore/Cloudinary，并注入 6 张带 `sample image · for visual review only` 标注的 SVG 占位照片，因此花环测试显示 24 个照片饰件；真实站点会直接使用 `window.photosData` 中的真实照片，仓库不保存或复制这些照片。

> 说明：`maxAnchorDiff` 的 1.75 px 是 VexFlow 在某小节对两谱表符头做细微避让后、锚点取两手平均所留下的最大差；视觉上不可辨，读谱线误差 < 2 px。

| 暖场、手动播放与共享音频 | 真实点击导航进入圣诞树页面：`TouPiano.warm()` 立即在点击手势内解锁 AudioContext 并在后台完成 17/17 采样解码；空闲时分片预渲染纸带（布局就绪）。随后真实点击第 01 章（自动播放）再回主树点击第 06 章：第 06 章保持 `idle`、不自动出声（等待手动 Play）；真实点击场景内 Play 后立即 `playing`（桌面实测点击后 ≤0.2 s，无需等待加载/渲染），`buildMs` 不再增长（没有重复渲染），且全程只有 1 个共享 AudioContext |
| 暂停/继续与跨场景 | 共享 AudioContext 下暂停/继续位置连续（暂停后位置冻结，继续后从原位置推进）；第 06 章播放中返回主树再进第 01 章自动播放；再进第 06 章保持暂停状态，不会自动续播，仍需手动点击 Play |

### 7.2 既有主树回归（`tree_verify.mjs`）

`23 / 23 checks passed`（含新增 `ribbon` 视图后的移动端 7 视图横向溢出与章节栏避让检查）；桌面主树 1440×900 完整落入首屏（pageHeight = 900），`docs/tree-of-us/verification-report.json` 已更新。

### 7.3 截图

桌面与移动端（均使用真实渲染页面；桌面/移动页面不含私人照片）：

| 画面 | 文件 |
|---|---|
| 桌面首屏（1440×900，Play 在首屏内） | [`docs/winter-ribbon/desktop-main.jpg`](docs/winter-ribbon/desktop-main.jpg) |
| 桌面整页 | [`docs/winter-ribbon/desktop-full.jpg`](docs/winter-ribbon/desktop-full.jpg) |
| 机械纸带与谱面特写 | [`docs/winter-ribbon/desktop-mechanism.jpg`](docs/winter-ribbon/desktop-mechanism.jpg) |
| 播放中（读谱牌、活跃音符/孔/键盘同时高亮） | [`docs/winter-ribbon/desktop-playing.jpg`](docs/winter-ribbon/desktop-playing.jpg) |
| 移动端首屏（390×844） | [`docs/winter-ribbon/mobile-main.jpg`](docs/winter-ribbon/mobile-main.jpg) |
| 移动端整页（含控制台与署名） | [`docs/winter-ribbon/mobile-full.jpg`](docs/winter-ribbon/mobile-full.jpg) |
| 更新后的主树（第 06 章 + 树下音乐盒） | [`docs/tree-of-us/after-main-desktop.jpg`](docs/tree-of-us/after-main-desktop.jpg) / [`docs/tree-of-us/after-main-mobile.jpg`](docs/tree-of-us/after-main-mobile.jpg) |

### 7.4 静态校验

- `node --check`：`assets/winter-ribbon/winter-ribbon-engine.js`、`winter-ribbon-score.js`、`tools/winter_ribbon_test.mjs`、`tools/tree_verify.mjs`、`tools/cdp_shots.mjs` 均通过。
- `python3 -m py_compile`：`tools/build_winter_ribbon_score.py`、`tools/build_winter_ribbon_assets.py` 通过。
- `xmllint --noout`：Winter Ribbon 12 个 SVG（含新增 `photo-garland-ribbon.svg`）全部通过。
- `assets/winter-ribbon/vendor/vexflow-bravura.js` 确认为 4.2.3（文件头版本/提交哈希），无运行时 CDN 请求。

---

## 8. 已知限制

1. 钢琴采样只打包 17 个代表音高（约 1.2 MB），其余音高通过变速移调得到；这是体积与音色自然度之间的取舍，不改变音高与节奏。
2. Salamander 采样是真实钢琴录音子集，非逐音高完整多力度采样；强弱通过事件 `velocity` 控制增益，不做多层采样切换。
3. 浏览器策略要求用户手势才能启动 AudioContext；页面初次加载不会自动出声，且第 06 章进入后**不会自动播放**，必须由访客点击场景内 Play；第 01–05 章与原功能页在真实点击进入时自动播放。
4. 读谱线是单一游标；长音符（四分/附点四分）在持续期间符头会留在读谱线左侧直到时值结束，这是纸带滚动记谱的正常行为。
5. 记谱对齐的最大残差为 1.75 px（见 7.1）；纸带锚点以两手符头平均值为准。
6. 移动端 390×844 实测通过；768 px 平板断点未单独截图，仅由 899 px 以下样式覆盖。
7. 第 01–05 章另有 5 首原创章节配乐（见 [`TREE_CAROLS_NOTES.md`](TREE_CAROLS_NOTES.md)）；它们复用本页的本地 Salamander 采样，并为每章配了不同的节拍、调性、合成音色与循环方式。
8. 纸带花环与下缘纸笺是装饰层（不响应点击），尺寸受乐谱上下空白边距限制；照片与愿望数量超过 28 个点位时按比例均匀选取并交错铺排（照片与愿望各占一定比例，愿望至少包含悬挂与平放两种形式），不会一次性把所有内容都塞进纸带。查看原图请回树冠章节或相册，愿望全文仍在第 03 章与许愿温室。
9. 进入圣诞树页面后会在空闲时分片渲染第 06 章纸带并预解码钢琴采样，因此首次进入圣诞树页面后约 1–2 秒内会有少量后台工作（分片控制在约 10 ms/片；极慢设备上可能仍有单次较长任务）；换来之后点击第 06 章的即时响应。
