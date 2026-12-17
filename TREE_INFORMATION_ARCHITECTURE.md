# 树的信息架构与章节路由

## 1. 主树交互地图（Tree Navigation Map）

| 区域 | 视觉对象 | 位置（800×1040 树坐标系，百分比） | 点击进入 | 数据 |
|---|---|---|---|---|
| 树顶 | 星形玻璃/黄铜灯饰 | 50%, -5.2%（宽 19.5%） | 标题微光 + 可选铃声 | — |
| 上层树冠 | 6 个照片挂饰（玻璃球/拍立得/椭圆锁扣/星形框/纸质吊牌） | 见 `ASSET_DESIGN_SPEC.md` 锚点表 | Memory Canopy | `photosData` 最新 6 张 |
| 中层树枝 | 5 枚纪念章（真实成就 + 语义图案） | 锚点表 | Keepsake Cabinet | `achievements` 选 5 |
| 下层树枝 | 5 张愿望吊牌（真实文案，完成状态带金印） | 锚点表 | Wish Ribbons | `wishes` 选 5 |
| 树下左侧 | 茶盘 + 奶茶杯 + 热气 + 真实杯数徽标 | 20.5%, 94.4% | Tea Hearth | `milkteaData` |
| 树下中央 | 信封（有便签为闭合信封，无便签为半开空信封） | 54.6%, 96.6% | Letter Nook | `messages` |
| 树下右侧 | 礼物盒、松果、冬青 | 装饰性 | — | — |
| 树干 | 金色刻纹 + 真实天数 `N days of us` | 50%, 91.5% | 无 | `RELATIONSHIP_START` |

### 命中区原则
- 每个可点击对象是真实 `<button>`（真实挂饰、茶杯、信封、纪念章、吊牌），不是覆盖整棵树的无形矩形。
- 每个按钮有 `aria-label`，键盘 Tab 可达，`:focus-visible` 有金色描边。
- 悬停/聚焦：对应 `.tou-zone` 亮起、其余区域降亮 52%，并在树旁显示章节 contextual tip（编号 + 英文名 + 类型 + 真实数量）。
- 左侧五章索引 hover 也会反向点亮对应树枝区域。

## 2. 视图状态（单页内的章节路由）

`#page-christmas` 内部使用 `.tou-view[data-tou-view]` 管理 6 个视图：

```
main
 ├─ canopy   (Chapter 01 · The Memory Canopy)
 ├─ cabinet  (Chapter 02 · The Keepsake Cabinet)
 ├─ wishes   (Chapter 03 · The Wish Ribbons)
 ├─ tea      (Chapter 04 · The Tea Hearth)
 └─ letter   (Chapter 05 · The Letter Nook)
```

- `window.touShowView(name, opts)`：切换视图（隐藏/显示 + 进入动画 + 焦点移到标题 + 回到顶部）。
- `window.showPage('christmas')` 会先把视图重置为 `main`，再调用 `window.renderChristmasRoom()`。
- 每章顶部有统一 `← Back to the tree`、章节号与通往原功能页的入口；`Esc` 可从章节返回主树。
- 不使用弹窗替代章节页面；原有照片灯箱 / 奶茶详情弹窗只在「查看原图 / 原详情」时使用。

## 3. 五间枝条章节

### 01 The Memory Canopy
- 深松绿树冠近景，顶部两段冷杉花环、光束、散景、松果与冬青。
- 12 列非均匀拼贴：12 列跨度按 6 个一组变化，大小/吊绳长度/倾角不同；五种挂饰形态。
- 真实照片来自 `photosData` 最新在前；点击调用原有 `window.openPhotoModal(index)` 打开完整原图。
- 空状态：空玻璃球 + 说明 + `Open photo album →`。

### 02 The Keepsake Cabinet
- 深松木柜壁 + 顶部暖光 + 两侧丝绒帷幕（顶部 1080px 内渐隐）。
- 六个分类：Together / His / Her / Challenge / Daily / Adventure，顶部筛选 chips 实时计数。
- 展示**全部**成就，每件根据标题与提示文本确定性地映射到 16 个语义图案之一，并变换四种收藏形态：圆章 / 椭圆章 / 盾形徽章 / 纸签。
- 点击纪念物调用原有 `window.toggleAchievementByTitleRaw(title)`（保留 his/her 权限提示与日期写入逻辑）；删除按钮调用原有 `window.deleteAchievementByTitleRaw(title,event)`。
- 数据变化后通过 `loadAchievements()` 触发 `window.touRefreshAll()` 重绘并恢复键盘焦点。

### 03 The Wish Ribbons
- 深绿下层树枝场景，顶部金杆 + 26px 丝带条（酒红 / 米白 / 松绿循环；已完成变金色）。
- 非等距悬挂：`--rib-len` 与 `--tilt` 按序号交错，纸质吊牌有穿孔、金环、虚线脚注。
- 完成状态：金色圆形花印 + 金色丝带；未完成保留自然纸色。
- 最多展示 8 条（未完成/已完成均匀抽样），若超出显示 `Showing n of N wishes` 并链接原许愿页。
- 按钮调用原有 `window.toggleWish(originalIndex)`；无自动庆祝弹窗。

### 04 The Tea Hearth
- 雪地暖光小茶桌：木茶盘 SVG、原创奶茶杯、蒸汽、散落珍珠、松枝、礼物与冬青。
- 真实统计：已记录杯数、平均星级、600 杯进度百分比；主杯与链接进入 `milktea` 原页面。
- 最近 3 杯真实记录（名称、★/☆、甜度/冰度/口感标签、日期、作者）；点击调用原有 `window.openMtDetail(originalIndex)`。
- 空状态：`0 cups` + 空提示，不显示假记录。

### 05 The Letter Nook
- 画面右侧木纹树干从顶部贯穿到底部，顶部冷杉花环，半开信封 + 露出的奶油信纸 + 酒红蜡封。
- 使用 `appData.messages` 按 `createdAt` 倒序取最新一条真实便签；显示日期、作者、正文、备注。
- 无便签：空白信纸 + `No notes yet · 这一页还空着`，不编造任何内容。
- 主 CTA 进入原 `messages` 便签页；底部返回主树。

## 4. 数据刷新钩子

| 原函数 | 新增行为 |
|---|---|
| `showPage('christmas')` | 调用 `touShowView('main')` + `renderChristmasRoom()` |
| `loadWishes()` | 末尾 `window.touRefreshAll()` |
| `loadAchievements()` | 末尾 `window.touRefreshAll()` |
| `loadMilkTea()` | 空/非空两条路径末尾 `window.touRefreshAll()` |
| `loadPhotos()` | 保留原有 `renderChristmasRoom()` 调用 |
| `loadMessages()` | 改为 `window.touRefreshAll()`（避免非激活页重复重绘） |

`touRefreshAll()` 仅在 `body[data-active-page="christmas"]` 时重绘；不做轮询，不额外发起网络请求。

## 5. 三个独立功能页的层级

```
Love Diary
 ├─ 情绪星空 / 光影相册 / 便签角落（保持原功能）
 ├─ 星空许愿 → Wish Conservatory（种子袋 → 压花标本）
 ├─ 成就花园 → Keepsake Atlas（封面 → 六章 → 标本/邮票/票根装裱）
 ├─ 奶茶日志 → Boba Tasting Journal（手账封面 → 品鉴卡 → 详情报告 / 菜单式表单）
 └─ The Tree of Us（主树 → 五间 Branch Rooms）
```
