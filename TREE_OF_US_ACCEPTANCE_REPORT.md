# The Tree of Us — 验收报告

日期：2026-12-17 · 项目：Love Diary（`index.html` 单文件静态站 + Firebase / Cloudinary）

## 1. 交付摘要

- **主场景 The Tree of Us**：冬夜场景 + `800×1040` 七层原创 SVG 主树 + 真实照片/成就/愿望/奶茶/便签挂饰 + 树顶星 + 灯串 + 树根时间刻字 + 树下礼物/茶桌/信封。
- **五间独立 Branch Rooms**：The Memory Canopy / The Keepsake Cabinet / The Wish Ribbons / The Tea Hearth / The Letter Nook；各自独立构图与交互，可返回主树并跳转原功能页。
- **三个功能页精修**：Wish Conservatory（种子纸袋 → 压花标本）、Keepsake Atlas（六章 + 三种装裱）、Boba Tasting Journal（手账封面 + 600 杯进度 + 品鉴卡 + 纸质表单/详情报告）。
- **第 06 章 The Winter Ribbon（2026-12-17 追加）**：原创 32 小节圣诞钢琴曲《A Ribbon of Winterlight》+ VexFlow 真实大谱表纸带 + 对齐的自动钢琴穿孔轨道 + 黄铜读取器/木卷轴 + 51 键键盘 + 本地 Salamander 采样（失败时加法合成回退）。主树索引加入 `06 The Winter Ribbon`，树根新增音乐盒按钮。纸带顶部新增一条随乐谱滚动的圣诞花环彩带：以原创酒红丝带/冬青/松针/金星铺底，悬挂真实照片（圆形挂坠、拍立得、椭圆相框）与真实愿望纸签，并在纸带下缘空白带平放火漆愿望纸笺；无照片/愿望时仅留丝带。进入第 06 章不自动播放，需手动点击场景内 Play。详见 [`THE_WINTER_RIBBON_NOTES.md`](THE_WINTER_RIBBON_NOTES.md)。
- **第 01–05 章原创圣诞配乐（2026-12-17 追加）**：为 Memory Canopy / Keepsake Cabinet / Wish Ribbons / Tea Hearth / Letter Nook 各谱一首原创循环小曲（Snowglobe Waltz、The Brass Nutcracker、Ribbons of Starlight、Cinnamon & Snow、A Letter by Candlelight），第 06 章保留为主旋律大曲（手动 Play）；点进 01–05 章或对应功能页（相册/成就/许愿/奶茶/便签）即自动播放相应音乐，底部出现 `♪ 曲名 · TAP TO MUTE` 浮条，主树顶栏开关默认 `Music · On`。详见 [`TREE_CAROLS_NOTES.md`](TREE_CAROLS_NOTES.md)。
- **资产系统**：`assets/tree-of-us/` 共 44 个原创 SVG（environment/tree/ornaments/decorations/memories/tea/letters/materials），生成脚本 `tools/build_tou_assets.py` 可复现。
- **文档**：`TREE_OF_US_CONCEPT.md`、`VISUAL_ART_DIRECTION.md`、`TREE_INFORMATION_ARCHITECTURE.md`、`ASSET_DESIGN_SPEC.md`、`INTERACTION_SPEC.md`、`PAGE_REDESIGN_PLAN.md`、`ASSET_MANIFEST.md`，并更新 `DESIGN_SPEC.md` 第 8/9/11 节。

## 2. 验收截图（运行时示例数据，非真实私人内容）

截图中的照片为明确标注 `sample image · for visual review only` 的运行时占位 SVG，仅用于构图验收；没有把任何示例或真实私人数据写入仓库代码或 Firebase。

### 主树与章节（Desktop 1440×900）
| 画面 | 文件 |
|---|---|
| 主树首屏（Before→After 的 After） | [`docs/tree-of-us/after-main-desktop.jpg`](docs/tree-of-us/after-main-desktop.jpg) |
| 空状态主树（0 数据，不编造） | [`docs/tree-of-us/after-empty-main-desktop.jpg`](docs/tree-of-us/after-empty-main-desktop.jpg) |
| 01 The Memory Canopy（整页） | [`docs/tree-of-us/after-canopy-desktop.jpg`](docs/tree-of-us/after-canopy-desktop.jpg) |
| 02 The Keepsake Cabinet | [`docs/tree-of-us/after-cabinet-desktop.jpg`](docs/tree-of-us/after-cabinet-desktop.jpg) |
| 03 The Wish Ribbons（整页） | [`docs/tree-of-us/after-wishes-desktop.jpg`](docs/tree-of-us/after-wishes-desktop.jpg) |
| 04 The Tea Hearth | [`docs/tree-of-us/after-tea-desktop.jpg`](docs/tree-of-us/after-tea-desktop.jpg) |
| 05 The Letter Nook | [`docs/tree-of-us/after-letter-desktop.jpg`](docs/tree-of-us/after-letter-desktop.jpg) |
| 06 The Winter Ribbon（首屏） | [`docs/winter-ribbon/desktop-main.jpg`](docs/winter-ribbon/desktop-main.jpg) |
| 06 The Winter Ribbon（整页） | [`docs/winter-ribbon/desktop-full.jpg`](docs/winter-ribbon/desktop-full.jpg) |
| 06 The Winter Ribbon（纸带/谱面特写） | [`docs/winter-ribbon/desktop-mechanism.jpg`](docs/winter-ribbon/desktop-mechanism.jpg) |
| 06 The Winter Ribbon（播放中同步高亮） | [`docs/winter-ribbon/desktop-playing.jpg`](docs/winter-ribbon/desktop-playing.jpg) |
| 01 The Memory Canopy（章节配乐播放中） | [`docs/tree-of-us/carols-canopy-desktop.jpg`](docs/tree-of-us/carols-canopy-desktop.jpg) |
| 02 The Keepsake Cabinet（章节配乐播放中） | [`docs/tree-of-us/carols-cabinet-desktop.jpg`](docs/tree-of-us/carols-cabinet-desktop.jpg) |
| 03 The Wish Ribbons（章节配乐播放中） | [`docs/tree-of-us/carols-wishes-desktop.jpg`](docs/tree-of-us/carols-wishes-desktop.jpg) |
| 04 The Tea Hearth（章节配乐播放中） | [`docs/tree-of-us/carols-tea-desktop.jpg`](docs/tree-of-us/carols-tea-desktop.jpg) |
| 05 The Letter Nook（章节配乐播放中） | [`docs/tree-of-us/carols-letter-desktop.jpg`](docs/tree-of-us/carols-letter-desktop.jpg) |
| 原功能页 Wish Conservatory（自动播放许愿曲） | [`docs/tree-of-us/carols-wish-conservatory-desktop.jpg`](docs/tree-of-us/carols-wish-conservatory-desktop.jpg) |
| 第 06 章 Winter Ribbon（进入保持 idle，点击场景内 Play 后播放主旋律） | [`docs/tree-of-us/carols-ribbon-autoplay-desktop.jpg`](docs/tree-of-us/carols-ribbon-autoplay-desktop.jpg) |

> Before 截图包含旧版本实际照片，出于隐私不提交至仓库；保存在本机 gitignore 的 `.refine-backup/tree-fixed.png`（旧树页面）。After 全部截图见 `docs/tree-of-us/`。

### 三个功能页（Desktop）
| 画面 | 文件 |
|---|---|
| Wish Conservatory（种子袋 + 压花标本） | [`docs/tree-of-us/after-wish-conservatory-desktop.jpg`](docs/tree-of-us/after-wish-conservatory-desktop.jpg) |
| Keepsake Atlas（图鉴封面） | [`docs/tree-of-us/after-keepsake-atlas-desktop.jpg`](docs/tree-of-us/after-keepsake-atlas-desktop.jpg) |
| Boba Tasting Journal（手账封面 + 品鉴卡） | [`docs/tree-of-us/after-boba-journal-desktop.jpg`](docs/tree-of-us/after-boba-journal-desktop.jpg) |
| 奶茶菜单式表单 | [`docs/tree-of-us/after-boba-form-desktop.jpg`](docs/tree-of-us/after-boba-form-desktop.jpg) |
| 奶茶品鉴报告（详情） | [`docs/tree-of-us/after-boba-detail-desktop.jpg`](docs/tree-of-us/after-boba-detail-desktop.jpg) |

### 移动端（Mobile 390×844）
| 画面 | 文件 |
|---|---|
| 主树整页 | [`docs/tree-of-us/after-main-mobile.jpg`](docs/tree-of-us/after-main-mobile.jpg) |
| Memory Canopy | [`docs/tree-of-us/after-canopy-mobile.jpg`](docs/tree-of-us/after-canopy-mobile.jpg) |
| Wish Ribbons | [`docs/tree-of-us/after-wishes-mobile.jpg`](docs/tree-of-us/after-wishes-mobile.jpg) |
| Tea Hearth | [`docs/tree-of-us/after-tea-mobile.jpg`](docs/tree-of-us/after-tea-mobile.jpg) |
| Letter Nook | [`docs/tree-of-us/after-letter-mobile.jpg`](docs/tree-of-us/after-letter-mobile.jpg) |
| Boba Tasting Journal | [`docs/tree-of-us/after-boba-journal-mobile.jpg`](docs/tree-of-us/after-boba-journal-mobile.jpg) |
| The Winter Ribbon 首屏 | [`docs/winter-ribbon/mobile-main.jpg`](docs/winter-ribbon/mobile-main.jpg) |
| The Winter Ribbon 整页 | [`docs/winter-ribbon/mobile-full.jpg`](docs/winter-ribbon/mobile-full.jpg) |
| The Memory Canopy 配乐 + 音乐浮条（移动端） | [`docs/tree-of-us/carols-canopy-mobile.jpg`](docs/tree-of-us/carols-canopy-mobile.jpg) |

## 3. 自动化验收（真实浏览器渲染）

工具：`tools/tree_verify.mjs`（本地 Chrome Headless + DevTools Protocol，桌面 1440×900 / 移动 390×844）。
结果：**23 / 23 通过**，报告 [`docs/tree-of-us/verification-report.json`](docs/tree-of-us/verification-report.json)。

| # | 检查 | 结果 |
|---|---|---|
| 1 | 打开圣诞页默认进入 main 视图 | PASS |
| 2 | 主树真实计数（照片 6 / 愿望 7 / 奶茶 5 / 便签 2 / 成就 17/121） | PASS |
| 3 | 挂饰节点数量（照片 6 / 纪念章 5 / 愿望 5） | PASS |
| 4 | 树下茶桌 `5 cups`、信封节点正确 | PASS |
| 5 | 真实起始日期 2025.10.11 + 动态 `days of us` | PASS |
| 6 | 1440×900 下主场景完整落入首屏且无横向滚动 | PASS |
| 7 | 悬停挂饰点亮 zone 并显示 contextual tip | PASS |
| 8 | 索引进入 Wish Ribbons、返回按钮回到 main | PASS |
| 9 | Canopy 六个真实挂饰，点击打开原 `openPhotoModal` 灯箱 | PASS |
| 10 | Cabinet 展示全部 121 条 + 分类筛选 | PASS |
| 11 | Cabinet 手动收录/取下触发重绘并恢复（离线本地状态） | PASS |
| 12 | Tea Hearth 真实统计/最近 3 杯/打开原 `openMtDetail` | PASS |
| 13 | Letter Nook 显示最新真实便签（无编造） | PASS |
| 14 | 愿望按钮正确接线到 `toggleWish(originalIndex)` | PASS |
| 15 | 章节音乐默认开启（Music · On）、可切换 Music · Off/On；星顶反馈 | PASS |
| 16 | Wish Conservatory 5 个种子袋 + 2 个压花 + 统计 | PASS |
| 17 | Boba Journal 封面/进度/卡片/表单/详情全部工作 | PASS |
| 18 | Keepsake Atlas 六章 + 121 卡 + 六条章节描述 | PASS |
| 19 | 七个树视图（含第 06 章 ribbon）在 390px 无横向溢出 | PASS |
| 20 | 移动端导航高度变量避让，章节栏不被遮挡（navH 176 / var 177，含 ribbon） | PASS |
| 21 | 移动端星顶可见；挂饰触控宽度 ≥ 40px | PASS |
| 22 | 0 数据空状态：空挂饰/空章节/空信纸/0 cups，无假内容 | PASS |
| 23 | 外观固定原色、切换控件已移除、本地季节键已清理 + 停用弹窗保持关闭 | PASS |

### 静态校验
- 内联模块脚本：`node --check` 通过（1 个 module script + 8 个普通 script 全部语法通过）。
- 新素材：`assets/tree-of-us/**/*.svg` 全部通过 `xmllint --noout`。
- 原有基线：`.refine-backup/assets-before.sha256` 中 266 个文件逐一 SHA-256 比对，**变更 0 / 缺失 0**。

### 内容与功能保留
- 未修改任何 Firestore 字段、集合、权限判断、Cloudinary 上传参数或原图片 URL。
- 保留：双身份登录（3 处密码校验代码未动）、七页切换、相册灯箱/上传/编辑/删除、愿望增删勾选、成就六类筛选/权限/手动点亮/删除/新增、奶茶新增/详情/删除、便签增删；按最新要求移除全部外观切换控件并固定原色外观。
- 复用原函数：`openPhotoModal`、`toggleAchievementByTitleRaw`、`deleteAchievementByTitleRaw`、`toggleWish`、`openMtDetail`、`showPage`。
- 停用项继续保持：自动成就解锁、庆祝弹窗、随机猫猫气泡、随机星空文案、自动声音/自动弹层（验证脚本已测 `showCatBubble` 与遮罩）。
- 新增只读数据字段暴露：`window.TOU_RELATIONSHIP_START = RELATIONSHIP_START`；为验证/调试暴露 `window.loadWishes/loadAchievements/loadMilkTea/renderAchievementCards`，不改变业务逻辑。

## 4. 实际使用的 Skills / 工具（区分安装、使用、验证）

| 工具/规范 | 安装 | 实际使用 | 验证方式 |
|---|---|---|---|
| **Impeccable**（当前环境已提供 `impeccable` skill） | 已存在（未重复安装） | 已加载并遵循其设计工作流：先蓝图、真实渲染截图审查、批量修正、再截图验收 | 本文档与截图审查记录 |
| Anthropic Frontend Design skill | 未安装 | 未使用；按其公开方法论精神执行了「先确定专属视觉方向、设计计划、自审后再编码」 | 以 `VISUAL_ART_DIRECTION.md` 三方向比较替代 |
| Vercel Web Design Guidelines skill | 未安装 | 未安装/未使用；按同类规范手动落实：焦点态、语义按钮、触控尺寸、`prefers-reduced-motion`、少而轻的 CSS 动画、无布局偏移的外部固定尺寸图片 | 手动代码检查 + 验证脚本焦点/溢出/移动端检查 |
| Vercel Agent Browser skill | 未安装 | 未使用；使用 OpenCode 内置 browser 工具 + 自建本地 Chrome DevTools Protocol 脚本（`tools/cdp_shots.mjs`、`tools/tree_verify.mjs`）完成真实浏览、点击、截图与响应式测试 | 23/23 自动化检查 + 桌面/移动截图 |
| 图片生成服务 | 不可用 | **未使用**（调用返回余额为空）；全部资产改为原创手绘/程序化 SVG | 资产清单与 SVG 校验 |

> 说明：没有把安装 Skills 当作完成项；以上表格区分了「环境已有 / 未安装 / 实际使用 / 如何验证」。

## 5. 构图自检（按三项严格标准）

1. **远看是一幅完整作品**：主树首屏截图（`after-main-desktop.jpg`）中，冬夜背景、星顶暖光、层叠冷杉、灯串、异形挂饰、树下礼物/茶/信/雪坡构成完整场景；没有卡片容器包裹主树。
2. **近看每个细节合理**：每件挂饰有独立吊绳与黄铜吊珠连接枝条，形态包括玻璃球、椭圆锁扣、拍立得、星形框、纸质吊牌、纪念章、愿望吊牌；玻璃有左上弧形高光与底部厚边；树顶星八芒分面并带黄铜底座；礼物盒/茶盘/信封有材质与投影。
3. **进入后有新体验**：五间章节各自拥有独立构图（树冠拼贴 / 木柜陈列 / 垂坠吊牌 / 雪地茶桌 / 树干信封），不是弹窗；均可返回主树与进入原功能页。

## 6. 未完成项与已知限制（诚实记录）

1. **Firebase 在线读写未在本次环境实测**：本地无头 Chrome 无法连接 Cloud Firestore（10s 超时离线）。因此：
   - 页面渲染、事件接线、灯箱/详情弹窗、成就本地收录/取下、空状态均以运行时内存示例验证；
   - 真实新增愿望/便签/奶茶、愿望完成写库、成就 `setDoc` 同步需在有网络的正式站点上再点一次确认（代码路径未改，仅新增 `touRefreshAll` 刷新钩子）；
   - 验证脚本不向 Firestore 写任何 mock 数据。
2. **图片生成服务不可用**：未产出探索板栅格图；改以三方向设计比较 + 实际 SVG 渲染截图替代。全部资产为 SVG/CSS，未使用 WebP 位图；清单中已如实记录为 `.svg`。
3. **桌面大屏与平板特定断点**：自动化截图覆盖 1440×900 与 390×844；899px 断点以下为移动布局，768px 平板未单独截图，仅代码层覆盖（可在正式验收时补一张 768×1024）。
4. **Keepsake Cabinet 在 121 条全量视图下很长**（约 7000px 高）：提供分类筛选 chips 与顶部统计；这是「章节可展示全部成就」的直接结果，完整筛选/管理仍以原 Keepsake Atlas 为主。
5. **超长便签**：Letter Nook 显示最新便签；超过 96 字时显示 5 行节选 + 「节选 · 在便签角落读全文 →」入口，全文仍在原便签页，避免信封构图被长文撑坏。
6. **真实照片/个人内容未在本次仓库内**：截图使用标注为 sample 的占位图；上线后真实内容外观取决于实际照片比例与数量，但所有挂饰使用 `object-fit: cover` 裁切且点击始终打开原图。
7. **移动端全局浮层**：原有猫猫触发器与悄悄话瓶仍保留在功能页（圣诞页已隐藏以保持场景）；它们属于既有功能，未删除。


## 7. 追加验收：第 06 章 The Winter Ribbon（2026-12-17）

新增场景的完整实现说明、同步验证、外部依赖许可与已知限制见 [`THE_WINTER_RIBBON_NOTES.md`](THE_WINTER_RIBBON_NOTES.md)；本报告只补充它与主树回归的关系。

### 7.1 主树变更
- 索引新增 `06 The Winter Ribbon · A Music Box · 32 bars`；树根新增 `.tou-node-music` 黄铜音乐盒按钮（点击进入 `ribbon` 视图）。
- 1440×900 下主场景仍完整落入首屏（pageHeight = 900，无横向溢出）；移动端导航变量覆盖新增 `ribbon` 视图（navH 176 / var 177）。
- `tools/tree_verify.mjs` 的移动端检查扩为 **7 个视图**（main + 五间章节 + ribbon），结果仍为 **23 / 23 通过**；最新报告已写入 [`docs/tree-of-us/verification-report.json`](docs/tree-of-us/verification-report.json)。
- 主树首屏截图已更新为含第 06 章与音乐盒的版本：[`docs/tree-of-us/after-main-desktop.jpg`](docs/tree-of-us/after-main-desktop.jpg)、[`docs/tree-of-us/after-main-mobile.jpg`](docs/tree-of-us/after-main-mobile.jpg)。

### 7.2 Winter Ribbon 专项（`tools/winter_ribbon_test.mjs`）
- 32 小节 VexFlow 大谱表 / 348 音符 / 348 穿孔 / 51 键 / 193 锚点；桌面与移动端无横向溢出。
- 实际点击播放、暂停（位置完全冻结）、继续、跳转、播放中拖动进度条、悬停提示、Restart、自然结束（`Fin` + `Replay`，1:04 与进度条 64.38 一致）、静音/音量全部通过。
- 采样加载 17/17 成功；阻断采样时回退到加法合成（`useSynth:true`，状态提示安静回退），loading 中离开页面会中止启动。
- `prefers-reduced-motion` 下背景雪花、音乐盒光晕、按钮过渡全部停用。
- 仅有的控制台输出为既有离线 Firestore 日志与回退测试中故意阻断采样产生的预期 `console.warn`；无 JS 异常。
- 照片花环：`photoGarland` 验证 24 个饰件、3 种相框、全部加载成功（0 破图）、与最近高音符头最小水平距 40.6 px、底边 74.3 px 不触碰 76 px 高音谱表顶线；`photoRefresh` 验证 `photosData` 变化时饰件 24→9→24 且不叠加容器。截图使用标注 sample 的占位图，未提交真实私人照片。

### 7.3 外部许可
- VexFlow 4.2.3 MIT（`assets/winter-ribbon/vendor/LICENSE-vexflow.txt`）
- Bravura 字体 SIL OFL 1.1（`assets/winter-ribbon/vendor/LICENSE-bravura-OFL.txt`）
- Salamander Grand Piano V3 采样子集 CC BY 3.0（`assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`，署名同时显示在场景页脚）


## 8. 追加验收：第 01–05 章原创圣诞配乐与进入即播放（2026-12-17）

完整曲目表、映射规则、文件清单、许可与截图见 [`TREE_CAROLS_NOTES.md`](TREE_CAROLS_NOTES.md) 与 `assets/tree-of-us/music/README.md`。

### 8.1 音乐与覆盖范围
- 5 首原创圣诞小曲：01 Snowglobe Waltz（G 大调 3/4）、02 The Brass Nutcracker（D 大调 2/4）、03 Ribbons of Starlight（D 大调 6/8）、04 Cinnamon & Snow（F 大调 4/4，含 warm pad）、05 A Letter by Candlelight（E 小调 4/4）；06 保留为 32 小节主旋律大曲《A Ribbon of Winterlight》。
- 真实点击树的 01–05 章索引、挂饰节点或“Follow the lights”进入章节即自动播放对应曲目；点击章节内链接或左侧导航进入 `photos / achievements / wishes / milktea / messages` 原功能页会继续或切换到对应曲目；回到 home / 主树即停止并淡出；第 06 章进入后保持 idle 不自动播放，由访客点击场景内 Play 才开始，离开暂停。
- 底部居中音乐浮条 `♪ 曲名 · TAP TO MUTE` 可随时静音/恢复；主树顶栏 `Music · On/Off` 为总开关；静音状态进入页面不播放并显示 `Music off · tap to play`。
- 页面加载保持静音（通过 `navigator.userActivation.isActive` 只在真实手势导航时解锁），符合浏览器自动播放策略。

### 8.2 自动化验收
- `tools/tree_carols_test.mjs`：**23 / 23 通过**（真实 CDP 鼠标事件，覆盖全部 5 章、原功能页连续/切换、静音/恢复、第 06 章进入保持 idle 且点击 Play 后播放/离开暂停、移动端浮条/无溢出、采样阻断后的加法合成回退、无 JS 异常）；报告 [`docs/tree-of-us/carols-report.json`](docs/tree-of-us/carols-report.json)。
- `tools/tree_verify.mjs`：**23 / 23 通过**（第 15 项已更新为章节音乐默认 On 与切换；移动端 7 视图无横向溢出；报告 [`docs/tree-of-us/verification-report.json`](docs/tree-of-us/verification-report.json)）。
- `tools/winter_ribbon_test.mjs`：第 06 章既有播放/暂停/跳转/结束/回退/reduced-motion/移动端检查保持通过；初始状态仍为 idle。
- 验证脚本通过 DevTools 拦截 Firestore/Cloudinary 与 `sample` 占位图确保离线可复现、不读取或提交真实私人数据；静态 `py_compile` / `node --check` 通过。
