# Love Diary · 设计与实现说明书

面向另一位设计师的交接文档。只描述：每个功能页**做什么**、**长什么样**、**是怎么做出来的**。
项目形态：单文件 `index.html`（HTML + CSS + 模块化 JS 内联），数据在 Firebase Firestore，图片走 Cloudinary；静态托管于 GitHub Pages。

---

## 0. 全局骨架

### 0.1 布局
- **桌面（≥900px）**：左侧固定「账本脊」`244px`（`.nav-container`，`position:fixed; inset:0 auto 0 0`），内容区 `.page` 设 `margin-left:244px; padding:68px 60px 110px`。
- **移动（≤899px）**：账本脊变为顶部横向导航（`flex-direction:column` 撤销，菜单横向可滚动），`.page` 顶部内边距 `11.6rem` 以避开两行导航。
- 内容最大宽度不设硬上限，由 `.page` 宽度与组件自身 `max-width` 控制；照片墙 1200px，成就 1080px。

### 0.2 排版系统
- 中文标题：`Songti SC / Noto Serif SC / STSong / SimSun`（`--font-display`），`clamp(1.9rem,3.3vw,2.8rem)`，字距 `.08em`，字重 600。
- 中文正文：`PingFang SC / Hiragino Sans GB / Microsoft YaHei`（`--font-main`），16px 基准，行高 1.85。
- 手写/批注：`Kaiti SC / STKaiti / KaiTi`（`--font-handwriting`），用于页头印章字、便签、愿望签、正文引语。
- 英文展示：**自托管 Cormorant Garamond**（3 个 woff2，400/600/italic，共约 68KB），只用于圣诞小屋的英文大标题与邮戳。
- 全部字体为**本地文件或系统字体**，无外链 CDN。

### 0.3 色板（CSS 变量）
- 基础纸感：`--r-ink:#2f2a24` `--r-ink-2:#6f6455` `--r-paper:#f8f2e7` `--r-gold:#b08a4f` `--r-green:#3f5647` `--r-wine:#7c3b3a` `--r-rule:rgba(122,98,72,.22)`。
- 季节强调色 `--season-accent`：原色 `#B4432F`，冬日 `#6f8b9e`，圣诞 `#c9a227`（深色页）/ `#8f2f3d`（浅色页按钮）。
- 圣诞专用：松绿底 `#14261d`，纸 `#faf4e8`，酒红 `#8f2f3d`，金 `#c9a227`。
- 冬日专用：深页 `#141b22→#22323c`，浅页 `#f3f6f8→#e9eef2`。

### 0.4 状态与数据
- `window.photosData`：`{id, src, caption, date, location, timestamp, author}`。
- `window.appData.messages`：`{author, text, remark, color, date, createdAt}`。
- `window.appData.achievements`：`{title, hint, detail, category, icon, completed, date}`，标题是唯一键（`data-ach-title`）。
- `window.milkteaData`：`{name, sweet, ice, taste, star, date, author}`。
- 本地键：`love_diary_identity`（会话身份）、`love_diary_visits`（访问统计）、`love_diary_season`（外观偏好）、`ach_trigger_date`（历史遗留）。
- 数据同步：Firestore `onSnapshot` + 本地备份时间戳比较（`_firebaseDataTs`），避免旧数据覆盖新数据。

### 0.5 页面切换
`showPage(name)`：先移除所有 `.page` 的 `visible`，500ms 后移除 `active`，550ms 后给目标加 `active`，600ms 加 `visible`（0.8s 淡入 + 位移）。切换时同步 `body[data-active-page]`（驱动页面主题变量）、导航激活态、`window.scrollTo(0,0)`。

### 0.6 季节外观（Original / Winter / Christmas）
- 控制：账本脊内「外观 原色 · 冬日 · 圣诞」三段按钮（`.season-btn[data-season-value]`）。
- 机制：`html[data-season="..."]` 切换；各页通过 `body[data-active-page]` + 季节选择器覆盖 `--text-primary/--accent/--nav-bg` 与页面背景；切换即时生效（无刷新），写入 `localStorage`，并派发 `seasonchange` 事件。
- 迁移：旧值 `off` → `original`；默认 `original`（不自动套季节）。
- 装饰层：冬日=细雪 + 冷色；圣诞=金色灯串（账本脊右缘 8px 渐变点）+ 标题旁邮戳（`::after` 34px SVG）+ 深色页印章改金、浅色页改松绿。

### 0.7 已停用的自动弹窗
为去除"自说自话"的元素，以下已删除或停用：
- 「收下这颗星星 ✦」成就庆祝弹窗（DOM 已删除）
- 彩蛋弹窗「捉到猫猫啦」（DOM 已删除）
- 随机/定时自动解锁成就（`triggerAchievementByCondition`、`checkAchievementTriggers` 直接 return）
- 猫猫随机气泡（`showCatBubble` 空实现，`.cat-bubble` 不显示）
- 点击星空随机文案（`showStarMessage` 空实现，`#starMessage` 不显示）
保留：成就页手动勾选/取消、删除。

---

## 1. 登录页（`#loginOverlay`）

**功能**：双身份进入（两个密码），身份决定后续内容署名。密码正确后隐藏遮罩，写入 `sessionStorage.love_diary_identity`。

**外观**：夜空（径向深蓝黑）中央一张**暖纸卡片**（404px 宽，`#fbf5ea`，圆角 8px，投影 `0 30px 70px rgba(0,0,0,.55)`），卡片顶部一条金线（`::before`，左右内缩 2.1rem）。
- 标题：宋体，1.72rem，深墨色，字距 .06em。
- 副标题：楷体，.92rem，`#7b6a55`。
- 身份卡：两枚等宽纸卡（`flex:1`，`#f4ebdb`，1px 边），内部是 kaomoji（`₍ᐢ. .ᐢ₎` / `(●´ᴗ｀●)`）；选中态：边框金 `#b08a4f` + 3px 柔光 + 上移 2px。
- 密码行：纸色输入条（`#f2e8d7`），聚焦时金边 + 柔光；按钮松绿 `#3f5647`，圆角 7px。
- 错误提示：`#a33a2c`；页脚一行楷体小字。

**实现**：纯 CSS 覆盖原样式（不删原规则）；`role` 未加，但按钮为原生 `<button>`，Tab 可聚焦，`:focus-within` 有可见环。

---

## 2. 情绪星空（`#page-home`）

**功能**：全屏星空画布，点击任意处生成一颗星（带动画），配一句提示；不写入数据库（纯前端交互）。

**外观**：页头（楷体标题 + 5px 印章红竖条 + 副标题），下方 `16/9` 画布（`.star-container`，深空径向渐变，1px 冷白描边，圆角 3px），画布下方一行手写提示「点一下夜空，会有一句话落下来。」
- 画布内：canvas 星点 + CSS 环境星（30 颗，三色）+ 流星（5 条，`linear-gradient` 拖尾）+ 点击生成的星（`.star`，带 `twinkle`）。
- 标题不再居中：左对齐，与账本脊形成对齐轴。

**实现**：canvas 逐帧绘制；星点用绝对定位 div；点击事件绑定在容器；生成星有 0.5s 过渡与光晕。移动端画布改 `height:46vh`。

**注**：随机弹句功能已停用（见 0.7）。

---

## 3. 光影相册（`#page-photos`）

**功能**：读取 `photosData` 渲染照片墙；点击任意照片打开灯箱查看完整原图；右上「+ 存入新的光影」走 Cloudinary 上传。

**外观**：
- 页头：楷体标题「散落的记忆」，副标题显示真实数量「每个定格，都是一首安静的诗（共 23 张）」。
- 照片墙：`flex-wrap`，间距 `2.4rem 2.2rem`，卡片 272px。
- 拍立得卡：白纸底，内边距 `14px 14px 44px`，圆角 3px；顶部纸胶带 `::before`（半透明横条，旋转 -3°），左侧小胶带 `::after`。
- **照片不裁切**：图片区 246px 高，`object-fit:contain`，米色卡纸 `#f6efe3` + 6px 内衬 + 1px 内描边，让整张原图显示在卡纸上。
- 旋转：每张随机 `±3.5°`（原为 ±10°，会截断），悬停回正并上浮 15px + 放大 1.05。
- 悬停提示：图片底部浮出「点开看完整照片」小胶囊（楷体、米白底、金边）。
- 说明文字：楷体 1.18rem，居中。
- 背景：大弧形 `vintage-arch` + 藤蔓 SVG + 浮尘/花瓣（`.fairy-dust/.photo-mote/.photo-petal`）。
- 灯箱 `#photoModal`：左图（`object-fit:contain`，黑底）+ 右信息栏（标题/日期/地点/备注 + 编辑模式），圆角 20px，缩放弹出。

**实现**：`loadPhotos()` 先清空容器，再按数组渲染，最后追加「+」卡片；点击用 `openPhotoModal(index)`；灯箱关闭 `closePhotoModal()`。数据为空时只有「+」卡片。

---

## 4. 星空许愿（`#page-wishes`）

**功能**：写下愿望（50 字内）→ 写入 `wishes` 集合；列表可勾选完成、可删除。

**外观**：
- 场景：深青夜空，月亮是一枚**月牙**（从画框上缘升起的半圆，径向渐变 + 柔光，`opacity .45`），远山剪影 + 水面 + 提灯（`.wish-lantern`，12 盏，色相随机）+ 流星。
- 输入：米色纸卡（`#f7efe1`，1px 棕边，3px 圆角，投影），内嵌输入框（楷体）+ 朱红按钮「托付给星星」（`--season-accent`）。
- 愿望列表：**悬挂祈愿签**——上方一条横挂绳（`.wish-list::before` 1px 渐变线），每张签 196px 宽，纸色 `#f7efe1`，顶部穿孔（9px 深色圆）+ 细绳（26px 竖线），轻微旋转（-1.6°/+1.4°/-0.6° 三组），楷体正文 1.02rem/1.7，右下角方形勾选印（20px，选中朱红），悬停上浮回正。
- 完成的签：文字降为 50% 不透明度 + 删除线（原逻辑保留）。

**实现**：`addWish()` 写 Firestore；`renderWishes()` 渲染；勾选 `toggleWish` 更新 `completed`；删除 `deleteWish`。空列表显示空状态。

---

## 5. 成就花园（`#page-achievements`）

**功能**：121 条成就的收藏册；按 6 个分类分组；点击一条在"已完成/未完成"间切换，删除按钮移除该条。

**外观**：
- 页头：楷体标题 + 副标题；下方「✦ 已点亮 0 / 121 ✦」计数。
- 筛选栏：7 枚胶囊（全部/一起做/羊羊金/狗狗雅/挑战/日常/冒险），每枚带 `已点亮/总数`；激活态金边 + 深底。
- 分组：每组一个头部（分类名 + 右侧「已点亮 0 / 20」+ 1px 金色分隔线）。
- **印章网格**：`minmax(132px,1fr)`，每枚成就是**圆形邮戳**——
  - 印章 104px 圆形，`border:2px dashed`（未解锁，米金 42%）+ 内圈 9px 细线 + 图标字符（1.85rem）+ 微旋转 -3°；
  - 已点亮：实心朱红径向渐变 + 金色实边 + 外发光 + 旋转 -6°（偶数 +4°），相邻章角度不同；
  - 章下：楷体标题 .94rem（两行内）+ 小字说明 .7rem（最多两行）；
  - 悬停：回正 + 放大 1.06 + 投影加深。
- 背景：深紫夜空 + 35 颗星 + 萤火 + 花瓣 + 藤蔓 SVG（明确尺寸 170×340，色 `rgba(150,125,175,.3)`）；月亮缩到 104px、`opacity .42` 并移到右上角。
- 装饰层 `z-index:0` + `pointer-events:none`，内容层 `z-index:2/3`。

**实现**：`renderAchievementCards(items, catFilter)`；"全部"视图按 `ACHIEVEMENT_CATEGORIES` 顺序分组渲染 `.ach-group`（组头 + `.ach-group-grid`）；单分类视图保持平铺网格；点击事件用**事件委托**绑在 `#achievementGrid`，通过 `data-ach-title` 定位，删除按钮 `stopPropagation`。

**注意**：自动解锁已停用，勾选只由用户手动触发。

---

## 6. 治愈便签墙（`#page-messages`）

**功能**：写便签（200 字）+ 可选备注（50 字）→ 写入 `messages`；便签可删除。

**外观**：
- 输入区是一张**便签**：米色纸 `#fdf8ee`，顶部和纸胶带（120×24，旋转 -2°，半透明米色），内部虚线分隔，备注栏为下划线输入，按钮松绿。
- 便签墙：**瀑布流**（`column-count:3` → 平板 2 → 手机 1），每张便签宽度随列，`break-inside:avoid`，下间距 1.5rem。
- 便签：用户数据里的颜色（黄/粉/绿/蓝/紫/橙），加 `repeating-linear-gradient` 横线纸纹、圆角 3px、柔和投影、顶部图钉（16px 径向红圆），楷体 1.08rem/1.72。
- 备注以小标签显示；右下角日期（.72rem，低对比）。
- 悬停：轻微放大 + 投影加深；手机端删除键默认 30% 透明。

**实现**：`loadMessages()` 渲染；`addMessage()` 写 Firestore；`deleteMessage()` 删除；随机颜色取 `noteColors`。

---

## 7. 奶茶日志（`#page-milktea`）

**功能**：记录每杯奶茶（名称/甜度/冰度/口感/星级/日期），可查看详情、删除、「+ 记录新的一杯」。

**外观**：
- 底色：暖褐渐变 `#241b17 → #3a2a22 → #4a3327`；标题米白衬线（保留 🧋）。
- 统计：左侧小环（138px，`stroke-dasharray` 进度，数字 2.15rem 宋体），右侧两张统计卡（已记录 / 平均星级）。
- 列表：**小票样式**——`rgba(18,13,10,.5)` 底 + 金色细边 + 14px 圆角；表头 6 列（# / 名称 / 标签 / 评分 / 日期 / 删除）；行高 .9rem，名称 .98rem，标签为金边小药丸，星级金色 `#e2bd78`，日期 .78rem 40% 透明；行悬停暖色底。
- 按钮「+ 记录新的一杯」：香槟金渐变。

**实现**：`loadMilktea()` 倒序渲染（最新在上）；点击行 `openMtDetail(idx)`；删除 `deleteMilkTea(idx)`；表单 `openMtForm()`。

---

## 8. 圣诞小屋（`#page-christmas`）· The December Post Office

**功能**：独立的节日空间，把已有照片/便签重新编排成"邮局"叙事；不新增数据、不写库。

**六个板块**：
1. **封面**：左侧英文大标题 `A December Together`（Cormorant 600）+ 一行手写说明 + 蜡封图标；右侧**明信片**——取最新一张照片，米色纸框、4:3 `contain`、右上邮戳（92px SVG，旋转 -12°）、右上邮票角（44×54 虚线框 + 金星）、底部题注（标题 + 日期）。点击整张 → 原图灯箱。
2. **被盖上邮戳的回忆**：最近 6 张照片，每张一张明信片卡（米纸、2px 圆角、投影、右下角小邮戳），显示真实 `date / caption / location`；点击 → 原图。
3. **挂在树上的小回忆**：最近 8 张照片做成 88px 金边圆形挂饰，顶部细绳，交替上下错位；背景一支淡松枝 SVG；点击 → 原图。
4. **我们的冬日照片集**：全部照片横向滚动条（每张 210px，`contain`，说明文字）。
5. **一封留给彼此的信**：取最近一条便签（作者 + 日期 + 正文 + 备注），显示在横线信纸上；无便签时显示空白信纸 + 「去写第一封信」按钮（跳便签页）。
6. **收尾**：`A little wish for the next year.`（Cormorant italic）+ 「回到 Love Diary」。

**实现**：`renderChristmasRoom()` 读取 `photosData` 与 `appData.messages`，按时间倒序渲染；在 `loadPhotos()`、`loadMessages()`、`showPage('christmas')` 三处触发。空数据有明确空状态。该页隐藏全局天数卡与重复标题。

---

## 9. 素材系统

`assets/seasonal/christmas/`：`pine-sprig`（松枝）、`burgundy-ribbon`（酒红丝带）、`vintage-postmark`（邮戳）、`wax-seal`（蜡封）、`envelope-frame`（信封框）、`golden-star`（金星）——全部手绘 SVG，统一 `#c9a227` / `#8f2f3d` / `#4b5f4a` 三色，线条 1–2.4px。
`assets/fonts/`：Cormorant Garamond 3 个 woff2（自托管）。
所有装饰不与用户照片混放，不覆盖任何原图。

---

## 10. 响应式与可访问性

- 断点：`899px`（账本脊 → 顶栏，画布 17:9→46vh）、`640px`（相册单列、便签单列、愿望签两列）、`620px`（时间轴单列）。
- 交互元素均有 `:focus-visible` 轮廓；按钮为原生 `<button>`；装饰层 `aria-hidden` + `pointer-events:none`。
- `prefers-reduced-motion: reduce` 时全局动画/过渡降到 0.001ms。
- 正文对比度：浅色页 `#2f2a24` on `#f3e9d8`；深色页 `#f4ecdc` on `#14261d`；副标题不低于 60% 不透明度。

---

## 11. 验证基线

- 功能回归 24 项：登录 3、七页切换（含圣诞小屋）、三段外观切换与持久化、相册灯箱、成就分组/筛选、圣诞小屋 4（时间轴/挂饰/照片条/点挂饰开原图）、便签渲染、桌面与手机无横向滚动。
- 原有 266 个图片文件哈希逐一比对：变更 0、缺失 0。
- 内联脚本 7/7 语法通过；HTML 标签平衡。
- 停用弹窗验证：连续触发 15 次点击 + 每日检查，无任何可见浮层，成就数不增加。
