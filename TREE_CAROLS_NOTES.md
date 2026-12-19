# The Tree of Us — Chapter Carols（第 01–05 章原创圣诞配乐）

日期：2026-12-17 · 更新：2026-12-19 · 关联场景：`#page-christmas`（The Tree of Us）
定位：为树的第 01–05 节各写一首原创圣诞小曲，第 06 节 The Winter Ribbon 保留为整套音乐的主旋律/大曲；**所有音乐只属于 The Tree of Us**——点进 01–05 章时自动播放对应章节小曲，第 06 章保持自己的手动 Play 按钮，进入时不会自动播放。

> **2026-12-19 行为更新（重要）**
> - **日常功能页面不再自动播放音乐，也不再显示音乐浮条**：`home / photos / wishes / achievements / milktea / messages` 一律静音。
> - 从 The Tree of Us 切到任何日常功能页时，章节小曲立即停止、第 06 章主旋律暂停、底部音乐浮条隐藏；`TOU_CUE_BY_PAGE` 页面映射已移除，`touSyncPageMusic(pageName)` 现在只负责停止并隐藏浮条。
> - `setMusicCue()` 与 `updateMusicDock()` 增加了「当前必须是 `christmas` 页面」的保护；即使脚本直接调用 `touShowView()`，在其他页面也不会出声或显示浮条。
> - Tree 内部行为保持不变：主树静音等待手势、进入 01–05 章节自动播放对应小曲、返回主树停止、第 06 章手动 Play、Tree 内浮条/顶栏 Music 开关照常工作。
> - 本文档下方「播放规则」中涉及「进入对应功能页自动播放 / 切页接管 / 浮条在原功能页显示」的描述已被本更新取代；验收以更新后的 `tools/tree_carols_test.mjs` 为准（23 / 23 通过，日常页面静音项已验证）。

---

## 1. 六首音乐一览

| 章节 | 树上的功能 / 原功能页 | 曲名 | 调性 / 拍号 / 速度 | 小节 | 时长（含尾部） | 风格与音色 | 曲式 |
|---|---|---|---|---|---|---|---|
| 01 | The Memory Canopy → 光影相册 `photos` | **Snowglobe Waltz**（水晶球圆舞曲） | G major · 3/4 · ♩=96 | 16 | 30.29 s | 怀旧音乐盒圆舞曲：钢琴 + 钟琴分解和弦 + 极轻雪橇铃 | A–B |
| 02 | The Keepsake Cabinet → 成就花园 `achievements` | **The Brass Nutcracker**（黄铜胡桃夹子） | D major · 2/4 · ♩=112 | 24 | 25.88 s | 胡桃夹子小进行曲：钢琴 + 高八度钟琴 + 反拍雪橇铃 | A–A′–B |
| 03 | The Wish Ribbons → 星空许愿 `wishes` | **Ribbons of Starlight**（星光丝带） | D major · 6/8 · ♩=84 | 16 | 34.62 s | 闪烁的许愿抒情曲：钢琴 + 星光钟琴 + 尾句轻铃 | A–B |
| 04 | The Tea Hearth → 奶茶日志 `milktea` | **Cinnamon & Snow**（肉桂与雪） | F major · 4/4 · ♩=92 | 16 | 42.02 s | 壁炉边温暖叙事曲：钢琴 + 柔和 pad 铺底 | A–B |
| 05 | The Letter Nook → 便签角落 `messages` | **A Letter by Candlelight**（烛光来信） | E minor · 4/4 · ♩=72 | 12 | 40.52 s | 烛光小夜曲：独奏钢琴 + 稀疏钟琴回响 | A–B |
| 06 | The Winter Ribbon（音乐盒主场景） | **A Ribbon of Winterlight**（冬日微光，既有主旋律） | G major · 6/8 · ♩=92 | 32 | 63.37 s + 1.4 s 余韵 | 盛大圆舞曲主旋律：完整大谱表 + 自动钢琴纸带 + 采样钢琴；风格与 01–05 的小品形成“五首小颂歌 → 一首主曲”的层次变化 | A–B–A′–Coda |

- 01–05 全部为 **原创** 短曲，未引用任何既有圣诞歌曲旋律；每首开头都以一个上行“冬日微光”动机展开（如 01 `D5–B4–D5–G5`、03 `A4–D5–F♯5–A5`、05 `B4–E5–D5–B4–G4`），在各自调性、节拍、速度与音色中变化。
- 5 首小曲均带 **循环**（每首曲末有约 0.8–1.2 s 的换气间隙），停留在该章节/功能页时会一直轻柔循环；离开页面或静音时淡出停止。
- 01–05 的旋律/伴奏由 `tools/build_tree_carols.py` 生成事件表并自动校验（每小节时值总和、音域 36–88、事件时间排序、和弦分段连续）；06 仍由 `tools/build_winter_ribbon_score.py` 生成唯一数据源，未改动原曲。

### 曲目细节（事件数）

| 曲目 | 总事件 | 钢琴（RH+LH） | 钟琴 bell | Pad | 雪橇 sleigh |
|---|---|---|---|---|---|
| Snowglobe Waltz | 225 | 161 | 32 | 0 | 32 |
| The Brass Nutcracker | 277 | 181 | 48 | 0 | 48 |
| Ribbons of Starlight | 214 | 174 | 32 | 0 | 8 |
| Cinnamon & Snow | 282 | 210 | 0 | 72 | 0 |
| A Letter by Candlelight | 162 | 154 | 8 | 0 | 0 |

---

## 2. 播放规则（01–05 章与功能页进入即播放；06 章手动 Play）

所有播放都由 **同一份全局音乐状态** 管理，页面加载时不自动出声（尊重浏览器自动播放策略），真实点击进入 01–05 章/功能页后开始，06 章需手动点击 Play：

1. **从主树进入章节 01–05**（点击索引行、树上的挂饰/茶桌/信封/音乐盒等任何 `data-tou-goto` 入口）：对应章节的小曲立即开始（首次会先短暂加载采样）；切换章节自动淡出旧曲、播放新曲；返回主树 `main` 立即停止并隐藏底部音乐浮条。
2. **进入第 06 章 The Winter Ribbon**：停止章节小曲、隐藏浮条；**不自动播放**，场景保持 idle，等待访客点击场景内的 Play 按钮（《A Ribbon of Winterlight》）。进入圣诞树页面时已在点击手势内通过共享 `window.TouPiano.warm()` 预解码 17 个钢琴采样，并在空闲时分片预渲染第 06 章纸带，所以手动点击 Play 时通常不再有加载/渲染等待（仍可随时用 Pause / Restart / 进度条操作）。离开该章时暂停；再次进入仍保持暂停状态，不会自动续播。
3. **从章节进入对应的原功能页**（例如 The Wish Ribbons → “Manage all wishes” / “Enter the Wish Conservatory” 进入 `page-wishes`）：现在不再继续或切换音乐——立即停止当前章节小曲、隐藏浮条，日常页面保持静音。
4. **进入任意日常功能页 / 回到 home / 主树**：停止并淡出章节小曲，隐藏浮条；第 06 章主旋律离开时暂停；日常页面永远不会自动播放音乐或显示浮条。
5. **主开关与浮条控制**：
   - 主树顶栏按钮由 `Sound · Off` 改为 `Music · On`（默认开启；点击可切 `Music · Off` / `Music · On`）。关闭后进入树内任意章节不播放，浮条显示 `Music off · tap to play`。
   - 章节底部中央出现 `♪ 曲名 / TAP TO MUTE` 音乐浮条（仅在 The Tree of Us 的章节视图内显示；原生 button，带 `aria-pressed` 与 `aria-label`）。点击可静音/恢复；静音时浮条保留为关闭态，再点重新播放；离开树页后浮条隐藏，日常页面不再提供音乐。
   - 第 06 章使用场景内自带的 Play / Pause / Restart / 进度条控制，不显示章节浮条。
6. **尊重系统偏好与页面生命周期**：
   - 标签页隐藏时挂起音频时钟并暂停调度，可见后恢复；切出页面/返回主树时停止。
   - `prefers-reduced-motion: reduce` 下音乐浮条的浮入、音符跳动、均衡条动画全部关闭（音频功能不受影响）。
   - 采样加载失败时保留同样的音乐时间轴，改用自写加法合成钢琴音色继续播放，浮条提示 `Soft synth fallback · tap to mute`。
7. **其他既有行为保持不变**：星顶点击的柔和小铃音、页面切换/无庆祝弹窗、Firestore schema、照片 URL、登录与各原功能页逻辑均未改动；只是顶栏音乐开关默认改为 On，并把音乐状态接入 `showPage` / `touShowView`。

> 实现上通过 `navigator.userActivation.isActive` 检测真实用户手势；页面初次加载或脚本化切换不会误触发自动播放。`tools/tree_carols_test.mjs` 使用真实 CDP 鼠标事件验证了这些路径。

---

## 3. 文件与实现

| 路径 | 说明 |
|---|---|
| `tools/build_tree_carols.py` | 五首原创小曲的乐谱生成器与校验（输出唯一数据文件） |
| `assets/tree-of-us/music/tou-carols-score.js` | 生成的总谱数据 `window.TOU_CAROLS_SCORE`（5 首小曲 + 第 06 章主旋律元信息；含绝对时间事件、乐器、旋律/伴奏/和弦/踏板段） |
| `assets/tree-of-us/music/tou-piano.js` | `window.TouPiano` 共享钢琴库：唯一 AudioContext + 17 个 Salamander 采样的并发加载/解码/缓存/重试，供 01–05 章小曲与第 06 章主曲共用，`warm()` 在进入圣诞树页面的点击手势内预解码 |
| `assets/tree-of-us/music/tou-carols-engine.js` | 章节小曲播放引擎 `window.TouCarols`：读取 `TouPiano` 共享 AudioContext 与采样缓存、钟琴/pad/雪橇合成音色、循环前瞻调度、淡入淡出、隐藏页挂起、采样回退、`tou:musicchange` 事件 |
| `assets/tree-of-us/music/tou-carols.css` | 音乐浮条样式、移动端适配、`prefers-reduced-motion` 支持 |
| `assets/tree-of-us/music/README.md` | 音乐资产、许可与署名说明 |
| `index.html` | 引入 CSS/脚本；主树 `Music · On` 开关；`#touMusicDock` 浮条；`touShowView` / `showPage` 映射与 01–05 章/功能页自动播放（第 06 章只暂停/等待手动 Play）；`showPage('christmas')` 手势内 `TouPiano.warm()` + 空闲 `WinterRibbon.warm()`；离开页面暂停；`#touSoundBtn` 默认 On |
| `assets/winter-ribbon/winter-ribbon-engine.js` | 接入共享 `TouPiano`（不再自建第二个 AudioContext / 重复解码采样）；暂停改为停止音源并保存位置，不再挂起共享 ctx；新增 `warm()` 分片预渲染纸带；`setMusicCue('ribbon')` 不调用 `play()`，由访客点击场景内 `#wrPlayBtn` 手动开始 |
| `tools/tree_carols_test.mjs` | 真实 Chrome CDP + 真实鼠标事件专项验证（21 项检查） |
| `docs/tree-of-us/carols-*.jpg`、`carols-report.json` | 验收截图与报告 |

### 共享采样与合成音色

- 钢琴采样：**复用** `assets/winter-ribbon/samples/` 的 17 个本地 Salamander Grand Piano V3 mp3（C2–C6，最近音高变速移调），不新增/重复文件；由 `window.TouPiano` 在首次进入圣诞树页面（`showPage('christmas')` 的用户手势内）统一预加载/解码进同一份内存缓存，01–05 章小曲与第 06 章主曲共享同一个 AudioContext 与解码结果，不再各自重复加载/解码。
- 钟琴 bell：Web Audio 正弦泛音（1 / 2.756 / 5.404 / 8.933）+ 指数衰减，模拟音乐盒/钟琴的清脆金属感。
- Pad：滤波柔和的低通正弦叠加（基频 + 八度 + 微失谐），慢起音、慢释放，作为茶桌章节的暖色铺底。
- 雪橇 sleigh：高通/带通白噪声短促包络，极低音量，用于 01/02/03 的圣诞“jingle”层次。
- 混响：共享引擎内自写卷积脉冲（2.8 s 衰减），干湿分层，每次播放独立淡入淡出 session。

---

## 4. 外部依赖与许可

- **没有引入新的第三方库或素材**。
- 钢琴采样沿用既有 **Salamander Grand Piano V3**（Alexander Holm，CC BY 3.0）子集：
  - 许可与署意见 `assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`
  - 页面 `.wr-credits`（第 06 章）与 `assets/tree-of-us/music/README.md` 均保留署名：
    > Piano samples: Salamander Grand Piano V3 by Alexander Holm, licensed under Creative Commons Attribution 3.0 (CC BY 3.0). Selected samples are self-hosted and pitch-shifted for a compact web sampler.
- 01–05 的乐曲、编曲、引擎、CSS、音乐浮条与生成脚本均为本项目原创。
- 第 06 章的 VexFlow 4.2.3（MIT）与 Bravura 字体（SIL OFL 1.1）许可保持不变，见 `assets/winter-ribbon/vendor/`。

---

## 5. 验收结果（本机真实 Chrome Headless，2026-12-17）

复现命令：

```bash
python3 tools/build_tree_carols.py
node --check assets/tree-of-us/music/tou-carols-engine.js
node tools/tree_carols_test.mjs .refine-backup/carols http://127.0.0.1:8000/index.html
node tools/tree_verify.mjs
node tools/winter_ribbon_test.mjs .refine-backup/wr http://127.0.0.1:8000/index.html
```

### 5.1 `tree_carols_test.mjs` — **21 / 21 通过**

| # | 检查 | 结果 |
|---|---|---|
| 1 | 总谱数据：5 首小曲标题/小节/时长/循环/事件数与第 06 章主旋律元信息 | PASS |
| 2 | 初始主树：静音、`Music · On` 默认状态、浮条隐藏、未解锁自动播放 | PASS |
| 3 | 第 01 章真实点击：17/17 采样加载成功，Snowglobe Waltz 自动播放（positionSec > 0.4，活跃音源 > 0），浮条显示曲名与 `TAP TO MUTE`，测试使用标注 sample 的占位图 | PASS |
| 4–7 | 第 02–05 章逐个真实点击进入/返回：各自曲名、调性对应引擎 key 正确播放；返回主树即停并隐藏浮条 | PASS |
| 8 | The Wish Ribbons → “Manage all wishes” 进入原 Wish Conservatory：同一首 `Ribbons of Starlight` 无缝继续（位置继续前进，不重启），浮条保持 | PASS |
| 9–12 | 左侧导航进入 achievements / milktea / messages / photos 原功能页：各自自动切换到对应小曲 | PASS |
| 13 | 回到 home：停止、key 清空、浮条隐藏 | PASS |
| 14 | 主树静音后进入页面：不播放；浮条以 `is-off` 显示 `Music off · tap to play`，`aria-pressed=false` | PASS |
| 15 | 点击浮条恢复：立即播放当前章节小曲并更新文案 | PASS |
| 16 | 浮条静音 / 恢复循环：停止→恢复→再停止→再恢复均正常 | PASS |
| 17 | 第 06 章真实点击：停止小曲、隐藏浮条，场景保持 idle 不自动播放；等待后仍为 idle；真实点击场景内 Play 后主旋律开始播放 | PASS |
| 18 | 离开第 06 章：主旋律暂停，树恢复静音（再次进入保持暂停，不自动续播） | PASS |
| 19 | 移动端 390 宽：真实点击章节自动播放；浮条完整位于视口内（不压住内容边界之外）、无横向溢出 | PASS |
| 20 | 阻断采样请求后刷新：加法合成回退仍自动播放许愿曲（`useSynth:true`、0 采样、浮条显示 synth fallback） | PASS |
| 21 | 无 JS 异常/非预期错误（仅测试环境阻断 Firestore 与采样产生的预期日志） | PASS |

> 测试脚本在 Chrome DevTools 中主动拦截 `firestore.googleapis.com` / `cloudinary.com` 并把 `*samples/*.mp3` 在回退用例中单独拦截，保证验证使用可复现的 `sample` 占位数据，不读取、不展示也不提交任何真实私人照片或线上数据。

### 5.2 回归

- `node tools/tree_verify.mjs` → **23 / 23 checks passed**（包含更新后的第 15 项：主树章节音乐默认 On、可切换为 Off/On、星顶反馈仍工作；移动端 7 视图无横向溢出、章节栏避让）。
- `node tools/winter_ribbon_test.mjs` → 通过：第 06 章 32 小节记谱、348 音/孔、播放/暂停/继续/跳转/重播/结束、采样回退、reduced-motion、移动端、无破图均保持；初始状态仍为 idle（程序化进入不会自动解锁播放）。
- 静态校验：`python3 -m py_compile tools/build_tree_carols.py`、`node --check assets/tree-of-us/music/tou-carols-engine.js`、`node --check assets/tree-of-us/music/tou-carols-score.js` 均通过。

### 5.3 验收截图

| 画面 | 文件 |
|---|---|
| 第 01 章 The Memory Canopy（Snowglobe Waltz 播放中 + 浮条） | [`docs/tree-of-us/carols-canopy-desktop.jpg`](docs/tree-of-us/carols-canopy-desktop.jpg) |
| 第 02 章 The Keepsake Cabinet（The Brass Nutcracker） | [`docs/tree-of-us/carols-cabinet-desktop.jpg`](docs/tree-of-us/carols-cabinet-desktop.jpg) |
| 第 03 章 The Wish Ribbons（Ribbons of Starlight） | [`docs/tree-of-us/carols-wishes-desktop.jpg`](docs/tree-of-us/carols-wishes-desktop.jpg) |
| 第 04 章 The Tea Hearth（Cinnamon & Snow） | [`docs/tree-of-us/carols-tea-desktop.jpg`](docs/tree-of-us/carols-tea-desktop.jpg) |
| 第 05 章 The Letter Nook（A Letter by Candlelight） | [`docs/tree-of-us/carols-letter-desktop.jpg`](docs/tree-of-us/carols-letter-desktop.jpg) |
| 原功能页 Wish Conservatory（自动播放许愿曲 + 浮条） | [`docs/tree-of-us/carols-wish-conservatory-desktop.jpg`](docs/tree-of-us/carols-wish-conservatory-desktop.jpg) |
| 第 06 章 The Winter Ribbon（进入保持 idle，点击场景内 Play 后播放） | [`docs/tree-of-us/carols-ribbon-autoplay-desktop.jpg`](docs/tree-of-us/carols-ribbon-autoplay-desktop.jpg) |
| 移动端 390（第 01 章播放中 + 浮条） | [`docs/tree-of-us/carols-canopy-mobile.jpg`](docs/tree-of-us/carols-canopy-mobile.jpg) |
| 机器可读验证报告 | [`docs/tree-of-us/carols-report.json`](docs/tree-of-us/carols-report.json) |

---

## 6. 已知限制

1. 01–05 的钟琴、pad、雪橇铃是 Web Audio 合成音色（非采样乐器）；钢琴仍使用 Salamander 采样。这是为了在复用现有约 1.2 MB 采样的前提下给每首小曲不同质感。
2. 章节小曲线性循环直到离开页面/静音；没有单独的曲目音量滑杆（只有全局 On/Off；第 06 章保留原有 Volume 滑杆）。
3. 自动播放需要一次真实点击手势（浏览器策略）；页面初次加载不自动发声。脚本化/无障碍 API 调用若没有用户手势会保持静音，但浮条会正常显示。
4. 移动端主树顶栏仍隐藏 `Music · On` 文字按钮以保持排版；进入章节后可通过底部浮条随时静音/恢复，状态与桌面共享。
5. 原功能页的音乐在真实点击导航时自动开始并切换；第 06 章进入后不自动播放，离开时暂停；如果用户此前手动暂停在第 3 小节，离开后再进入会保持暂停在暂停位置，仍需手动点击 Play 才继续。
