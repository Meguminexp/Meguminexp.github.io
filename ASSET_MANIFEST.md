# ASSET MANIFEST — Love Diary / The Tree of Us

本文件记录站点全部视觉素材的来源与许可。**所有列出的素材均为本项目原创或先前轮次由本项目自绘，不包含任何下载的第三方图库照片/插画/商业商品图。**

## 0. 许可声明

- **The Tree of Us 全套资产**（`assets/tree-of-us/**`）：由项目内脚本 `tools/build_tou_assets.py` 使用 Python 标准库程序化手绘/组合生成，或直接手写 SVG。许可：随项目仓库发布，项目自有；无第三方署名义务；可自由编辑。
- **既有插画**（`assets/illustrations/**`、`assets/seasonal/**`）：此前项目轮次自绘的原创 SVG，许可同上。
- **字体**：`assets/fonts/cormorant-*.woff2` 为 Cormorant Garamond（SIL Open Font License 1.1），自托管本地文件，无外链 CDN。
- **用户照片 / 奶茶图 / 文本**：全部通过 Firebase Firestore 与 Cloudinary 原 URL 读取，不在仓库中复制或篡改；圣诞素材不嵌入任何用户真实照片。
- **AI 生成素材**：无。执行时图片生成服务不可用，全部资产改由手绘/程序化 SVG + CSS 完成，因此不存在 AI 版权或水印风险。
- **外部参考**：仅作为设计方向观察（古典圣诞树插画、圣诞村落树、Wish Tree 互动、分层纸艺），未复制任何受版权保护的画面、构图文件或代码。
- **The Winter Ribbon 外部依赖（2026-12-17 新增）**：
  - **VexFlow 4.2.3（Bravura build）** — MIT，本地文件 `assets/winter-ribbon/vendor/vexflow-bravura.js`，全文见 `assets/winter-ribbon/vendor/LICENSE-vexflow.txt`。
  - **Bravura 音乐字体**（内嵌于 VexFlow build）— SIL Open Font License 1.1，保留字体名 "Bravura"，版权 Steinberg Media Technologies GmbH；全文见 `assets/winter-ribbon/vendor/LICENSE-bravura-OFL.txt`。
  - **Salamander Grand Piano V3 采样子集**（17 个本地 mp3，按最近音高变速移调）— Alexander Holm，**CC BY 3.0**（https://creativecommons.org/licenses/by/3.0/）；来源 https://github.com/sfzinstruments/SalamanderGrandPiano 与 https://github.com/tonejs/audio ；署名与许可见 `assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`，并在场景页脚 `.wr-credits` 展示：
    > Piano samples: Salamander Grand Piano V3 by Alexander Holm, licensed under Creative Commons Attribution 3.0 (CC BY 3.0). Selected samples are self-hosted and pitch-shifted for a compact web sampler.
  - 乐曲《A Ribbon of Winterlight》、12 个 Winter Ribbon SVG 图形、CSS、引擎与生成脚本均为本项目原创。

## 1. The Tree of Us — 树与环境

| 文件 | 规格 | 用途 | 原创 |
|---|---|---|---|
| `assets/tree-of-us/tree/tree-back-branches.svg` | 800×1040 SVG | 后层暗枝轮廓 | 是 |
| `assets/tree-of-us/tree/tree-middle-branches.svg` | 800×1040 SVG | 中层主枝叶 | 是 |
| `assets/tree-of-us/tree/tree-front-branches.svg` | 800×1040 SVG | 前层亮枝叶 + 霜色针叶 | 是 |
| `assets/tree-of-us/tree/tree-trunk-roots.svg` | 800×1040 SVG | 树干、树根、树皮、金色刻纹与雪帽 | 是 |
| `assets/tree-of-us/tree/tree-star.svg` | 220×250 SVG | 八芒玻璃/黄铜树顶星 + 底座 | 是 |
| `assets/tree-of-us/tree/tree-light-wire.svg` | 800×1040 SVG | 9 段贴合金色灯线 | 是 |
| `assets/tree-of-us/tree/tree-light-bulbs.svg` | 800×1040 SVG | 暖琥珀灯泡与径向光晕 | 是 |
| `assets/tree-of-us/environment/winter-night.svg` | 1600×1000 SVG | 冬夜远景：远山、松林、暖窗、雪、暗角 | 是 |
| `assets/tree-of-us/environment/snow-ground.svg` | 1600×230 SVG | 两层纸艺雪坡 | 是 |
| `assets/tree-of-us/environment/distant-window.svg` | 320×300 SVG | 远处暖窗/小屋备用装饰 | 是 |
| `assets/tree-of-us/environment/snowfall-texture.svg` | 360×360 SVG | 细雪纹理平铺 | 是 |

## 2. 挂饰与收藏物

| 文件 | 规格 | 用途 | 原创 |
|---|---|---|---|
| `assets/tree-of-us/ornaments/glass-bauble.svg` | 200×250 | 玻璃球相框（黄铜盖/高光/厚边） | 是 |
| `assets/tree-of-us/ornaments/oval-locket.svg` | 190×260 | 椭圆黄铜锁扣 | 是 |
| `assets/tree-of-us/ornaments/star-frame.svg` | 240×255 | 星形黄铜相框 | 是 |
| `assets/tree-of-us/ornaments/polaroid-frame.svg` | 220×272 | 奶油纸拍立得框 | 是 |
| `assets/tree-of-us/ornaments/enamel-medal.svg` | 200×252 | 酒红丝带珐琅纪念章 | 是 |
| `assets/tree-of-us/ornaments/wish-tag.svg` | 180×274 | 打孔纸质吊牌 | 是 |
| `assets/tree-of-us/ornaments/ornament-hook.svg` | 60×92 | 黄铜挂钩 | 是 |
| `assets/illustrations/atlas/motif-*.svg`（16 个：animal/book/cake/cup/film/flower/game/kitchen/letter/mountain/music/sea/star/sunrise/train/umbrella） | 120×120 | 成就语义图案，用于纪念章与图鉴 | 是（既有） |
| `assets/illustrations/atlas/ch-*.svg`（6 个：together/his/her/challenge/daily/adventure） | 原图鉴章节插画 | 章节索引/分组头 | 是（既有） |

## 3. 装饰 / 植物 / 丝带

| 文件 | 规格 | 用途 | 原创 |
|---|---|---|---|
| `assets/tree-of-us/decorations/canopy-branch.svg` | 1200×280 | 树冠/信封章节顶部冷杉花环 A | 是 |
| `assets/tree-of-us/decorations/canopy-branch-2.svg` | 1200×280 | 花环 B（不同随机种子） | 是 |
| `assets/tree-of-us/decorations/fir-twig.svg` | 420×230 | 章节侧边冷杉枝 + 红果 | 是 |
| `assets/tree-of-us/decorations/pine-cone.svg` | 140×190 | 松果 | 是 |
| `assets/tree-of-us/decorations/holly-berries.svg` | 200×160 | 冬青叶与红果 | 是 |
| `assets/tree-of-us/decorations/mistletoe.svg` | 210×170 | 槲寄生 | 是 |
| `assets/tree-of-us/decorations/velvet-bow.svg` | 270×190 | 酒红丝绒蝴蝶结 | 是 |
| `assets/tree-of-us/decorations/burgundy-ribbon.svg` | 100×380 | 长条丝带 | 是 |
| `assets/tree-of-us/decorations/golden-star.svg` | 96×96 | 小型金星 | 是 |
| `assets/tree-of-us/decorations/miniature-gift.svg` | 210×210 | 单个礼物盒 | 是 |
| `assets/tree-of-us/decorations/gift-boxes.svg` | 380×250 | 树下一组礼物盒 | 是 |
| `assets/tree-of-us/decorations/velvet-drape.svg` | 300×900 | Keepsake Cabinet 丝绒帷幕 | 是 |
| `assets/tree-of-us/memories/postcard-frame.svg` | 320×240 | 明信片纸框 | 是 |

## 4. 茶桌与信件

| 文件 | 规格 | 用途 | 原创 |
|---|---|---|---|
| `assets/tree-of-us/tea/boba-cup.svg` | 260×380 | 透明奶茶杯（盖/吸管/珍珠/高光/星挂坠） | 是 |
| `assets/tree-of-us/tea/tea-tray.svg` | 520×210 | 木茶盘 | 是 |
| `assets/tree-of-us/tea/tapioca-pearl.svg` | 64×64 | 单颗珍珠 | 是 |
| `assets/tree-of-us/tea/steam.svg` | 140×200 | 三缕热气 | 是 |
| `assets/tree-of-us/letters/open-envelope.svg` | 520×420 | 打开信封背板与封舌 | 是 |
| `assets/tree-of-us/letters/envelope-pocket.svg` | 520×420 | 信封前袋（V 形开口） | 是 |
| `assets/tree-of-us/letters/closed-envelope.svg` | 460×320 | 闭合信封 + 蜡封 | 是 |
| `assets/tree-of-us/letters/letter-paper.svg` | 440×560 | 奶油横线信纸 | 是 |
| `assets/tree-of-us/letters/wax-seal.svg` | 100×100 | 酒红蜡封金星 | 是 |

## 5. 材质纹理

| 文件 | 规格 | 用途 | 原创 |
|---|---|---|---|
| `assets/tree-of-us/materials/cabinet-wood.svg` | 320×320 | 深松木柜壁平铺 | 是 |
| `assets/tree-of-us/materials/paper-grain.svg` | 180×180 | 纸张噪点（feTurbulence） | 是 |
| `assets/tree-of-us/materials/velvet-texture.svg` | 200×200 | 丝绒纹理 | 是 |
| `assets/tree-of-us/materials/glass-reflection.svg` | 200×200 | 玻璃高光弧 | 是 |
| `assets/tree-of-us/materials/gold-foil.svg` | 160×160 | 金箔细纹 | 是 |

## 6. 既有功能页素材

| 文件 | 用途 | 原创 |
|---|---|---|
| `assets/illustrations/wishes/greenhouse.svg` | Wish Conservatory 封面温室剖面 | 是（既有） |
| `assets/illustrations/atlas/*.svg` | Keepsake Atlas 六章插画 + 16 语义图案 | 是（既有） |
| `assets/seasonal/christmas/*.svg`（6 个） | 旧季节层装饰（松枝/丝带/邮戳/蜡封/信封/金星），仍用于小装饰 | 是（既有） |
| `assets/illustrations/xmas/tree.svg` | 旧圣诞树插画（已不被 The Tree of Us 使用，保留不删） | 是（既有） |
| `assets/fonts/cormorant-{1,2,3}.woff2` | Cormorant Garamond 400/600/italic | OFL 1.1 自托管 |

## 7. 可复现生成

```bash
python3 tools/build_tou_assets.py
# 校验全部新 SVG
for f in $(find assets/tree-of-us -name '*.svg'); do xmllint --noout "$f" || echo "BAD $f"; done
```

脚本无第三方依赖，随机种子固定，重复运行生成一致结果。


## 8. The Winter Ribbon — 第 06 章（2026-12-17 新增）

### 8.1 原创图形资产

全部由 `tools/build_winter_ribbon_assets.py` 使用 Python 标准库程序化生成（随机种子/几何参数固定），通过 `xmllint --noout`；许可随项目仓库发布，项目自有。

| 文件 | 规格 | 用途 |
|---|---|---|
| `assets/winter-ribbon/graphics/music-box.svg` | 240×190 SVG | 树下黄铜发条音乐盒按钮（主树 `.tou-node-music`） |
| `assets/winter-ribbon/graphics/wooden-spool.svg` | 220×254 SVG | 胡桃木纸带卷轴（左右各一，随演奏旋转） |
| `assets/winter-ribbon/graphics/brass-gear.svg` | 64×64 SVG | 黄铜齿轮（左右各一，随演奏旋转） |
| `assets/winter-ribbon/graphics/brass-roller.svg` | 128×32 SVG | 黄铜压纸滚轴（上下固定） |
| `assets/winter-ribbon/graphics/brass-reader-frame.svg` | 320×440 SVG | 黄铜读取框（桌面，带半透明读谱窗、铆钉、底部托片） |
| `assets/winter-ribbon/graphics/brass-reader-frame-narrow.svg` | 182×400 SVG | 黄铜读取框（移动端窄版） |
| `assets/winter-ribbon/graphics/ribbon-crest.svg` | 星徽与花线 | 章节标题上方装饰 + 纸带末尾 Fin 牌 |
| `assets/winter-ribbon/graphics/parchment-grain.svg` | 220×220 SVG | 羊皮纸纤维纹理平铺 |
| `assets/winter-ribbon/graphics/subtle-snow.svg` | 420×420 SVG | 场景细雪平铺纹理 |
| `assets/winter-ribbon/graphics/warm-bokeh.svg` | 暖光斑 SVG | 场景径向暖光 |
| `assets/winter-ribbon/graphics/paper-guide.svg` | 360×36 SVG | 黄铜压纸导向条（由 `paper_guide()` 生成，当前未在场景 DOM 中单独引用，保留作可复现备用装饰） |
| `assets/winter-ribbon/graphics/photo-garland-ribbon.svg` | 300×48 可横铺 SVG | 穿在乐谱纸带顶部的圣诞花环丝带：酒红绸带、金线、冬青红果、松针与金星；由 `photo_garland_ribbon()` 生成，作为纸带上真实照片饰件的花环底带 |

### 8.2 照片花环（运行时真实数据的装饰用法）

- 第 06 章纸带顶部的照片饰件直接读取站点运行时的 `window.photosData`（真实照片 URL 由 Firebase/Cloudinary 提供，与相册/树冠同源），**不在仓库或生成脚本中复制、下载或编造任何照片**；无照片时只显示花环底带 `photo-garland-ribbon.svg`。
- 测试与验收截图通过 DevTools 拦截线上数据并注入带 `sample image · for visual review only` 标注的 SVG 占位图，仅用于文档展示。
- 照片在纸带上的位置/尺寸/相框完全由 CSS 与 `winter-ribbon-engine.js` 的 `buildPhotoGarland()` 生成；生成器不涉及任何照片素材。

### 8.3 音乐与运行时资源

| 文件 | 说明 | 许可 / 来源 |
|---|---|---|
| `assets/winter-ribbon/winter-ribbon-score.js` | 原创曲目《A Ribbon of Winterlight》唯一数据（32 小节 / 348 事件 / 时间表 / 和弦 / 踏板），由 `tools/build_winter_ribbon_score.py` 生成 | 项目原创 |
| `assets/winter-ribbon/winter-ribbon-engine.js` | 记谱渲染、纸带/孔/键盘、Web Audio 采样器 + 加法合成回退、状态机 | 项目原创 |
| `assets/winter-ribbon/winter-ribbon.css` | 场景样式、主树第 06 章/音乐盒集成样式、响应式与 reduced-motion | 项目原创 |
| `assets/winter-ribbon/samples/{C2,Ds2,Fs2,A2,C3,Ds3,Fs3,A3,C4,Ds4,Fs4,A4,C5,Ds5,Fs5,A5,C6}.mp3` | 17 个 Salamander Grand Piano V3 采样子集（约 1.2 MB） | CC BY 3.0，Alexander Holm；见 `samples/NOTICE-salamander-CC-BY-3.0.txt` |
| `assets/winter-ribbon/vendor/vexflow-bravura.js` | VexFlow 4.2.3（Bravura build） | MIT；见 `vendor/LICENSE-vexflow.txt` |
| `assets/winter-ribbon/vendor/LICENSE-vexflow.txt` | VexFlow MIT 许可全文 | — |
| `assets/winter-ribbon/vendor/LICENSE-bravura-OFL.txt` | Bravura 音乐字体 OFL 1.1 全文与署名 | — |
| `assets/winter-ribbon/README.md` | 资产来源/许可/署名汇总 | — |

### 8.4 可复现生成

```bash
python3 tools/build_winter_ribbon_score.py      # 生成 winter-ribbon-score.js 并自检 32 小节
python3 tools/build_winter_ribbon_assets.py     # 生成 12 个 Winter Ribbon SVG
for f in assets/winter-ribbon/graphics/*.svg; do xmllint --noout "$f" || echo "BAD $f"; done
```

详细实现、同步验证与已知限制见 [`THE_WINTER_RIBBON_NOTES.md`](THE_WINTER_RIBBON_NOTES.md)。


## 9. The Tree of Us — Chapter Carols（2026-12-17 新增）

为树的第 01–05 章各谱一首原创圣诞小曲；第 06 章 The Winter Ribbon 保持为 32 小节主旋律大曲。详细曲目表、映射与验收见 [`TREE_CAROLS_NOTES.md`](TREE_CAROLS_NOTES.md)。

| 文件 | 说明 | 许可 / 来源 |
|---|---|---|
| `tools/build_tree_carols.py` | 五首原创章节小曲的生成器与自检脚本（旋律、和弦、左手、bell/pad/sleigh 事件、循环时间轴） | 项目原创 |
| `assets/tree-of-us/music/tou-carols-score.js` | 生成数据 `window.TOU_CAROLS_SCORE`：5 首小曲（225/277/214/282/162 事件）+ 第 06 章主旋律元信息 | 项目原创 |
| `assets/tree-of-us/music/tou-carols-engine.js` | `window.TouCarols`：共享本地 Salamander 钢琴采样、自写钟琴/pad/雪橇合成音色、循环调度与回退 | 项目原创（复用既有 CC BY 3.0 采样） |
| `assets/tree-of-us/music/tou-carols.css` | 章节音乐浮条、移动端适配、`prefers-reduced-motion` | 项目原创 |
| `assets/tree-of-us/music/README.md` | 音乐资产与署名汇总 | — |
| `tools/tree_carols_test.mjs` | 真实 Chrome CDP + 真实鼠标事件专项验证（21 项） | 项目原创 |
| `docs/tree-of-us/carols-*.jpg`、`carols-report.json` | 验收截图与机器可读报告 | 运行时 sample 占位图 |

### 9.1 复用采样与署名

- 钢琴采样仍为 `assets/winter-ribbon/samples/` 中的 **Salamander Grand Piano V3** 17 个本地 mp3 子集（Alexander Holm，**CC BY 3.0**），不新增或复制采样文件；许可全文链接与改动说明见 `assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`，`assets/tree-of-us/music/README.md` 保留同样署名。
- 没有引入新的第三方库、字体、图片或音频素材；章节小曲的 bell / pad / sleigh 全部为 Web Audio 合成音色。

### 9.2 可复现生成与校验

```bash
python3 tools/build_tree_carols.py
node --check assets/tree-of-us/music/tou-carols-engine.js
node --check assets/tree-of-us/music/tou-carols-score.js
node tools/tree_carols_test.mjs .refine-backup/carols http://127.0.0.1:8000/index.html
```

> 测试脚本通过 DevTools 拦截外部 Firestore/Cloudinary 请求并使用带 `sample image` 标注的占位数据，避免把真实私人照片/线上数据带入截图或报告。
