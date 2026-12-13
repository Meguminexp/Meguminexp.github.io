# ASSET_MANIFEST.md
### 原创素材清单（全部自绘 SVG，不下载图库素材）

命名规范：`assets/illustrations/<page>/<name>.svg`；统一 viewBox 比例、线宽 1–2.2px、三色（墨 `#302C28` / 苔 `#536A55` / 浆果 `#984A4A` 或金 `#B3945B`），允许 10% 明度变化做层次。
**不复制外部插画**；参考站点只用于观察构图与线描密度。

---

## 1. 温室 / 许愿页（8 件）

| 文件 | 用途 | 风格 | 尺寸 | 原创 |
|---|---|---|---|---|
| `wishes/greenhouse.svg` | 首屏主视觉：温室剖面（山墙 + 玻璃格 + 暖光 + 长桌 + 几盆植物） | 线描 + 单色平涂，玻璃留白 | 1200×720 | 是 |
| `wishes/branch-01.svg` | 顶部垂枝（常青） | 细线 + 叶片 | 400×260 | 是 |
| `wishes/branch-02.svg` | 左下角蕨类 | 细线 | 320×320 | 是 |
| `wishes/seed-packet.svg` | 未完成愿望的模板：折口 + 标签位 + 虚线 | 卡纸 + 细线 | 200×260 | 是 |
| `wishes/bloom-01..03.svg` | 已完成愿望的三种压花（花形不同、茎叶相同） | 压花标本 | 200×260 | 是 |
| `wishes/label.svg` | 标本标签（双行标注、可填字） | 卡纸小条 | 160×64 | 是 |
| `wishes/vase.svg` | 右侧点缀（小陶瓶） | 单色 | 180×240 | 是 |

## 2. 图鉴 / 成就页（6 章节 + 16 图案 + 4 装裱）

| 文件 | 用途 | 说明 |
|---|---|---|
| `atlas/chapter-together.svg` | 我们一起经历的 | 两株缠绕的茎 / 两只杯子 |
| `atlas/chapter-his.svg` | 羊羊金的收藏 | 信件 + 盒子 + 小物 |
| `atlas/chapter-her.svg` | 狗狗雅的收藏 | 缎带 + 花 + 小镜子 |
| `atlas/chapter-challenge.svg` | 一起完成的挑战 | 奖章 + 票根 |
| `atlas/chapter-daily.svg` | 日常里的小幸福 | 杯 + 盆栽 + 日历 |
| `atlas/chapter-adventure.svg` | 一起去过的地方 | 地图 + 邮戳 + 路线 |
| `atlas/motif-01..16.svg` | 语义图案（见 §2.1） | 单色线稿，可 2 色 |
| `atlas/frame-specimen.svg` / `frame-stamp.svg` / `frame-ticket.svg` / `frame-badge.svg` | 四种装裱 | 只换框，不换内容 |

### 2.1 图案语义映射（确定性，不随机）
按标题关键词 → 图案，优先级从上到下：

| 关键词 | 图案 |
|---|---|
| 日出 / 日落 / 清晨 / 夜 | motif-01 山丘与太阳 |
| 做饭 / 晚餐 / 烘焙 / 吃 | motif-02 厨房器具 |
| 电影 / 动漫 / 剧 | motif-03 胶片与票根 |
| 书 / 读 / 诗 / 写 | motif-04 书与钢笔 |
| 火车 / 飞机 / 旅途 | motif-05 车票与窗 |
| 海边 / 浪 / 沙滩 | motif-06 海浪 |
| 山 / 徒步 / 露营 | motif-07 山与帐篷 |
| 音乐 / 唱 / 弹 | motif-08 乐器 |
| 猫 / 狗 / 兔 / 动物 | motif-09 小动物剪影 |
| 奶茶 / 咖啡 / 喝 | motif-10 杯子 |
| 生日 / 蛋糕 / 纪念 | motif-11 蛋糕与蜡烛 |
| 花 / 春天 | motif-12 花枝 |
| 雨 / 伞 | motif-13 伞与雨 |
| 星星 / 许愿 | motif-14 星与瓶 |
| 游戏 / 挑战 / 比赛 | motif-15 骰子与棋盘 |
| （未命中） | 按 category 回退到章节插画的**局部**（不是 emoji） |

原 `icon` 字段保留在 DOM 的 `data-icon`，用于兼容与搜索，不再作为主视觉。

## 3. 奶茶手账（6 件）

| 文件 | 用途 |
|---|---|
| `boba/cup.svg` | 主视觉：杯体 + 封膜 + 吸管；内部液面分 10 档（用 `<clipPath>` 控制，不重画） |
| `boba/pearl.svg` | 珍珠（单颗 + 一小簇） |
| `boba/tea-leaf.svg` | 茶叶 |
| `boba/steam.svg` | 蒸汽（3 条曲线） |
| `boba/rating.svg` | 星级符号（实心/空心，非 emoji） |
| `boba/receipt-edge.svg` | 小票撕边（波形遮罩） |

## 4. 圣诞邮局（10 件）

| 文件 | 用途 |
|---|---|
| `xmas/window.svg` | 冬夜窗景（窗格 + 玻璃上的雪 + 室内暖光 + 窗台） |
| `xmas/tree-layers.svg` | 圣诞树 5 层枝叶（每层独立 path，可分别摆动） |
| `xmas/tree-star.svg` | 树顶星 |
| `xmas/ornament-glass.svg` / `ornament-frame.svg` / `ornament-polaroid.svg` / `ornament-tag.svg` | 四种照片挂饰框 |
| `xmas/envelope.svg` | 信封（封舌 + 内衬 + 邮戳位） |
| `xmas/postcard-back.svg` | 明信片背面（横线 + 邮票格 + 邮戳位） |
| `xmas/light-string.svg` | 灯串（点 + 线，可 CSS 闪烁） |
| `xmas/pine-corner.svg` | 角落松枝（与温室共用叶形语言） |

已有可复用：`assets/seasonal/christmas/{pine-sprig,burgundy-ribbon,vintage-postmark,wax-seal,envelope-frame,golden-star}.svg`。

## 5. 材质（CSS 优先，最多 2 个贴图）

| 文件 | 用途 | 备注 |
|---|---|---|
| `materials/paper-grain.svg` | 80×80 噪点 | 以 `background-repeat` 平铺，opacity ≤ .05 |
| `materials/foil.svg` | 金箔细纹 | 仅用于邮戳与编号，opacity ≤ .15 |

## 6. 性能约束

- 单文件 SVG ≤ 12KB；全部 SVG 合计 ≤ 260KB。
- 成就 121 条：图案用 `background-image` 引用 16 个 motif 文件，浏览器缓存复用；**不内联 121 份 SVG**。
- 图片仍用原始 URL；不转码、不覆盖、不生成缩略图副本。
