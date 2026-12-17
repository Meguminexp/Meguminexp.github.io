# 交互规格 — The Tree of Us

## 1. 主树交互

- **挂饰**是真实 `<button>`，带 `aria-label`；不是覆盖整棵树的无形热区。
- **悬停 / 键盘聚焦**：
  - 该挂饰围绕吊绳顶点轻微摆动（CSS `touSway`，每组错峰时长与延迟）。
  - hover/focus 时放大 1.11、暂停摆动、叠加暖金 drop-shadow。
  - 对应 `.tou-zone` 亮起径向暖光，其他区域降亮到 52%。
  - 树旁浮出 contextual tip：`01 · The Canopy · Memory ornaments · 6 memories`（数量来自真实数据）。
- **点击挂饰 / 纪念章 / 吊牌 / 茶杯 / 信封 / 左侧章节**：调用 `touShowView(chapter)` 进入对应章节，带 0.62s 淡入上移动画。
- **点击树顶星**：标题 `The Tree of Us` 触发一次 1.1s 暖光 glint；若声音开启则播放轻铃。
- **鼠标移出 / 失焦**：清除 zone 高亮与 tip。

## 2. 章节切换

- 每章 `← Back to the tree` 返回主树；`Esc` 亦可返回。
- 进入章节自动回到顶部并将焦点移到章节标题（`tabindex=-1`，不破坏滚动位置）。
- 每个章节保留统一顶部栏：返回、`Chapter 0X — 名称`、进入原功能页入口。
- 主树视图在 `showPage('christmas')` 时重置为默认，不会停留在上一次章节。

## 3. 各章节交互

| 章节 | 可交互对象 | 行为 | 复用原函数 |
|---|---|---|---|
| Memory Canopy | 照片挂饰按钮 | 打开完整原图灯箱 | `openPhotoModal(index)` |
| Keepsake Cabinet | 纪念物卡片 / 删除按钮 / 分类筛选 | 切换完成状态、权限校验、更新日期、删除、筛选 | `toggleAchievementByTitleRaw`, `deleteAchievementByTitleRaw` |
| Wish Ribbons | 吊牌底部按钮 | 切换完成状态（无庆祝弹窗） | `toggleWish(index)` |
| Tea Hearth | 最近奶茶记录 / 主杯 / 链接 | 打开原奶茶详情或跳转原手账页 | `openMtDetail(index)`, `showPage('milktea')` |
| Letter Nook | 写信按钮 / 返回 | 跳转便签页 / 返回主树 | `showPage('messages')` |

- Keepsake Cabinet 卡片支持 `Enter / Space` 触发；删除按钮是真实 `<button>`，点击时 `stopPropagation`。
- 切换成就后原有 `loadAchievements()` 会触发 `touRefreshAll()` 重绘章节，并自动把键盘焦点恢复到同标题卡片。
- 愿望完成切换后依赖原有 Firestore `onSnapshot → loadWishes()` 刷新章节；离线/失败时沿用原函数的 alert 提示。

## 4. 可选声音（默认关闭）

- 顶部 `Sound · Off` 按钮，`aria-pressed=false`；用户首次点击后才创建 `AudioContext`，绝不自动播放。
- 开启后章节进入 / 点击星顶播放极轻的正弦双音（约 0.05 增益、0.9s 衰减）；再次点击切回关闭。
- 声音不是理解交互的必要条件。

## 5. 动效与性能

- 雪：`snowfall-texture.svg` 平铺背景 52s 线性位移，`mask-image` 向底部渐隐。
- 灯泡：CSS opacity/brightness 5.6s 交替呼吸；不使用逐帧 JS。
- 蒸汽：5.5s 轻微上升变形；星顶 6.4s 亮度呼吸；挂饰组每组 5.4–6.8s 错峰摆动。
- 章节切换动画 0.62s `cubic-bezier(.22,.61,.36,1)`；信纸进入 0.9s。
- `prefers-reduced-motion: reduce`：关闭雪、灯泡、星顶、挂饰摆动、蒸汽、章节进入、信纸升起动画，并让 `scrollTo` 变为即时。

## 6. 键盘与可访问性

- 所有主要按钮为原生 `<button>`，Tab 顺序自然；`:focus-visible` 金色描边（树内挂饰描边在内层视觉元素上）。
- 章节标题焦点管理；筛选按钮带 `role="tab" aria-selected`；成就卡 `role="button" aria-pressed`；愿望按钮 `aria-pressed` 反馈完成态。
- 触屏：`@media (max-width:899px)` 下挂饰按钮最小宽度 40px，主树宽 420px 内；愿望吊牌在树内改为显示金色星徽（不用 5px 微缩文字），真实文案进入章节阅读。
- 移动端顶部固定导航高度由 JS `ResizeObserver` 实时写入 `--tou-mobile-nav`，主树星顶与所有章节栏均不会被导航遮挡。
- 装饰性图片全部 `alt="" aria-hidden="true"`；真实内容图片 alt 使用照片标题或语义描述。

## 7. 既有功能保护

- 保留登录/身份、页面切换、相册灯箱与上传、愿望增删勾选、成就筛选/权限/删除/新增、奶茶增删/详情/表单；全局外观按最新要求固定为原色。
- 停用项保持停用：自动成就解锁、庆祝弹窗、随机猫猫气泡、随机星空文案、随机弹出层、自动音频。
- 原「外观 原色/冬日/圣诞」切换按钮已整体移除，加载时固定 `data-season="original"` 并清理 `love_diary_season` 本地键；在圣诞主题页 `body[data-active-page="christmas"]` 下，全局跟随浮层（boba mascot、猫猫触发器、悄悄话瓶、天数卡）隐藏，保持场景完整，但功能本身未被删除。
