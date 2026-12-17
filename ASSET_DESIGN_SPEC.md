# 素材设计规范 — The Tree of Us

## 1. 生产原则

- **全部原创**：所有视觉资产由 `tools/build_tou_assets.py`（Python 标准库）程序化手绘/组合生成，或直接手写 SVG；不下载图库图片、不使用任何未经授权作品。
- **AI 生图说明**：本次执行环境图片生成服务因额度为空不可用，因此没有生成任何 AI 位图，也没有将任何用户真实照片烘焙进背景。所有资产为可审计的 SVG/CSS，整体风格由同一脚本与同一色板控制。
- **用户照片独立**：照片只通过 `<img src="${photo.src}">` 出现在 HTML 挂饰中；素材文件不与用户照片混放，不覆盖原图 URL/格式。
- **不把整棵树做成不可编辑大图**：主树拆为 7 个同坐标系图层（`viewBox="0 0 800 1040"`），可独立分层、对齐挂饰、控制灯泡动画与树顶星。

## 2. 目录结构（`assets/tree-of-us/`）

```
assets/tree-of-us/
├─ environment/
│  ├─ winter-night.svg        1600×1000 冬夜远景：夜空、远山纸艺剪边、松林剪影、远处暖窗、雪、暗角
│  ├─ distant-window.svg      320×300 远处暖窗/小屋（章节或装饰备用）
│  ├─ snow-ground.svg         1600×230 两层纸艺雪坡
│  └─ snowfall-texture.svg    360×360 细雪纹理平铺
├─ tree/
│  ├─ tree-back-branches.svg      后层暗枝（最外层轮廓）
│  ├─ tree-middle-branches.svg    中层主枝（主色/质感）
│  ├─ tree-front-branches.svg     前层亮枝 + 霜色针叶
│  ├─ tree-trunk-roots.svg        树干、树根、树皮、金色刻纹
│  ├─ tree-star.svg               220×250 八芒玻璃/黄铜树顶星 + 底座
│  ├─ tree-light-wire.svg         9 段贴合树冠轮廓的金色灯线
│  └─ tree-light-bulbs.svg        暖琥珀灯泡 + 径向光晕（CSS 呼吸动画）
├─ ornaments/
│  ├─ glass-bauble.svg        200×250 玻璃球相框（黄铜盖、高光、厚边）
│  ├─ oval-locket.svg         190×260 椭圆黄铜锁扣
│  ├─ star-frame.svg          240×255 星形相框
│  ├─ polaroid-frame.svg      220×272 拍立得奶油纸框
│  ├─ enamel-medal.svg        200×252 酒红丝带珐琅纪念章
│  ├─ wish-tag.svg            180×274 打孔纸质吊牌
│  └─ ornament-hook.svg       60×92 黄铜挂钩
├─ decorations/
│  ├─ canopy-branch.svg / canopy-branch-2.svg   1200×280 树冠花环（两个随机种子）
│  ├─ fir-twig.svg            420×230 冷杉枝 + 红果
│  ├─ pine-cone.svg           140×190 松果
│  ├─ holly-berries.svg       200×160 冬青叶与红果
│  ├─ mistletoe.svg           210×170 槲寄生
│  ├─ velvet-bow.svg          270×190 酒红丝绒蝴蝶结
│  ├─ burgundy-ribbon.svg     100×380 长丝带
│  ├─ golden-star.svg         96×96 金星
│  ├─ miniature-gift.svg      210×210 单个礼物盒
│  ├─ gift-boxes.svg          380×250 树下一组礼物盒
│  └─ velvet-drape.svg        300×900 陈列柜两侧丝绒帷幕
├─ memories/postcard-frame.svg
├─ tea/
│  ├─ boba-cup.svg            260×380 透明奶茶杯（杯盖、吸管、奶茶、珍珠、高光、星挂坠）
│  ├─ tea-tray.svg            520×210 木茶盘
│  ├─ tapioca-pearl.svg       64×64 单颗珍珠
│  └─ steam.svg               140×200 三缕热气
├─ letters/
│  ├─ open-envelope.svg       520×420 打开信封背板与封舌
│  ├─ envelope-pocket.svg     520×420 信封前袋（V 形开口，压在信纸之上）
│  ├─ closed-envelope.svg     460×320 闭合信封 + 蜡封
│  ├─ letter-paper.svg        440×560 奶油横线信纸
│  └─ wax-seal.svg            100×100 酒红蜡封金星
└─ materials/
   ├─ cabinet-wood.svg        320×320 深松木柜壁平铺
   ├─ paper-grain.svg         180×180 纸张噪点
   ├─ velvet-texture.svg      200×200 丝绒纹理
   ├─ glass-reflection.svg    200×200 玻璃高光弧
   └─ gold-foil.svg           160×160 金箔细纹
```

## 3. 主树坐标系与图层顺序

主舞台 `.tou-tree` 固定 `aspect-ratio: 800 / 1040`，容器宽度：

```
width: min(100%, 700px, calc((100vh - 96px) * .76923))
```

由下到上 z-index：

| z | 图层 | 说明 |
|---|---|---|
| 1 | `tree-back-branches.svg` | 最暗轮廓，形成深度 |
| 2 | `tree-trunk-roots.svg` | 树干/树根/金线刻纹 |
| 3 | `tree-middle-branches.svg` | 主体树冠 + 自然下垂枝 |
| 4 | `tree-front-branches.svg` | 前层亮枝 + 霜色高光 |
| 5 | `tree-light-wire.svg` + `.tou-tree-light` | 灯线与整体暖光 |
| 6 | `tree-light-bulbs.svg` | 灯泡呼吸动画 |
| 9 | `.tou-star-btn` | 树顶星（top -5.2%，宽 19.5%） |
| 10–11 | 礼物盒、松果、冬青、树干刻字 | 树下前景 |
| 12 | `.tou-zone`（挂饰节点） | 可交互真实按钮 |
| 14 | 树干天数刻字 | 位于树根上方、信件上方 |

## 4. 挂饰锚点（800×1040 百分比，中心定位）

### 树冠照片（6）
| # | 形态 | x% | y% | 宽度% | 吊绳px | 倾角 |
|---|---|---|---|---|---|---|
| 1 | glass | 38.75 | 28.85 | 9.2 | 26 | -4° |
| 2 | polaroid | 61.5 | 32.5 | 8.2 | 36 | +3° |
| 3 | locket | 31.25 | 41.35 | 8.0 | 22 | -3° |
| 4 | star | 69.5 | 45.0 | 9.3 | 30 | +4° |
| 5 | tag | 40.25 | 49.4 | 7.7 | 24 | -5° |
| 6 | glass | 59.0 | 53.65 | 7.2 | 36 | +3° |

### 中层纪念章（5）
| # | x% | y% | 宽度% | 吊绳px | 倾角 |
|---|---|---|---|---|---|
| 1 | 30.25 | 61.5 | 8.3 | 24 | -4° |
| 2 | 49.75 | 64.2 | 7.9 | 18 | +3° |
| 3 | 68.5 | 62.1 | 8.1 | 28 | -3° |
| 4 | 38.25 | 71.0 | 7.7 | 22 | +2° |
| 5 | 61.0 | 72.3 | 7.8 | 26 | -2° |

### 下层愿望吊牌（5）
| # | x% | y% | 宽度% | 吊绳px | 倾角 |
|---|---|---|---|---|---|
| 1 | 25.0 | 81.7 | 8.2 | 34 | -4° |
| 2 | 38.5 | 85.4 | 7.8 | 24 | +3° |
| 3 | 51.5 | 87.0 | 8.0 | 30 | -2° |
| 4 | 64.5 | 85.0 | 7.8 | 42 | +4° |
| 5 | 76.0 | 81.5 | 7.4 | 22 | -3° |

### 树下物件
- 茶桌节点：left 20.5%，top 94.4%，width 16.5%，内含茶盘/杯/蒸汽/真实杯数。
- 信封节点：left 54.6%，top 96.6%，width 12.6%，旋转 -3°。
- 礼物盒：left 65.5%，bottom -1.4%，width 31%（装饰，不拦截点击）。
- 松果/冬青：左右下角点缀，不遮挡主物件。

## 5. 挂饰材质构成

- **玻璃球**：黄铜盖 + 吊绳吊珠 + 圆形相框 + 真实照片 `<img>` + 玻璃高光层 `.tou-shine`（径向 + 线性 + 底部暗边）。
- **椭圆锁扣**：3px 黄铜环 + 椭圆裁切 + 内圈乳白细线 + 高光。
- **星形框**：黄铜渐变底 + 内层星形裁切照片 + 高光层。
- **拍立得**：奶油纸框 + 真实照片 + 底部两条印刷线 + 纸边阴影。
- **吊牌**：切角纸质 + 打孔与金环 + 内嵌照片。
- **愿望吊牌**：切角纸 + 顶部孔洞 + 手写正文（桌面最多 4 行，移动端显示金色星徽）+ 完成状态金印。
- **纪念章**：分类色丝带 + 奶油瓷面圆盘 + 黄铜环 + 语义图案 SVG（`assets/illustrations/atlas/motif-*.svg`）。

## 6. 字体与性能

- 字体沿用既有自托管 Cormorant Garamond（`assets/fonts/cormorant-*.woff2`），无外链 CDN。
- 主树 3 个枝叶 SVG 合计约 480KB，但由浏览器缓存且不内联；灯泡动画使用 CSS，不使用 canvas 或持续 JS 定时器。
- 章节页面与功能页仅在激活时显示；`renderChristmasRoom` 只负责 DOM 更新，不写数据库。

## 7. 资产许可

所有 `assets/tree-of-us/**` 文件与 `tools/build_tou_assets.py` 均为本项目原创产出，随仓库以项目自身许可发布；无第三方署名要求，无外部图片 URL。完整清单见 `ASSET_MANIFEST.md`。
