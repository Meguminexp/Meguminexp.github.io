# The Little Holiday Post｜节日小邮局

一个安静藏在站点里的圣诞新年私人礼物彩蛋：五枚光身小邮戳分别藏在真实内容的小机关里；集齐后只在导航里悄悄出现「有一封新信」，由用户主动打开邮局、拆开信封，得到一张可刮开的礼物券。

界面以中文为主；英文只保留品牌题字、曲名、`A Gift for You`、`Little Christmas Tree` 及邮戳/票根/金箔上的美术装饰字。没有任务列表、自动弹窗、自动跳转、自动声音或每日签到。

---

## 1. 配置（只需改一个文件）

编辑 [`assets/holiday-post/holiday-gift.config.js`](../../assets/holiday-post/holiday-gift.config.js)：

```js
window.HOLIDAY_GIFT_CONFIG = {
  enabled: true,
  recipientId: 'her',            // 'her' 狗狗雅 或 'his' 羊羊金；默认 'her'
  recipientName: '狗狗雅',
  senderName: '羊羊金',
  editionName: '冬日礼物券',
  redemptionInstructions: '',    // 留空 → 准备好领取礼物时，把这张券交给羊羊金。
  expiryText: '',                // 留空 → 长期有效，准备好了随时兑换。
  issueDate: ''                  // 留空 → 首次打开信件的日期（中文年月日，如 2026年12月19日）；填写则原样显示
};
```

| 字段 | 说明 | 留空 / 默认 |
|---|---|---|
| `enabled` | `false` 时整体隐藏入口、邮戳与弹层 | `true` |
| `recipientId` | 唯一可见该彩蛋的收件人身份；赠送人看不到任何内容 | `'her'` |
| `recipientName` / `senderName` | 信封、证书、兑换说明中的姓名 | 按身份映射 |
| `editionName` | 证书顶栏中间的名称 | `冬日礼物券` |
| `redemptionInstructions` | 券背「如何兑换」 | `准备好领取礼物时，把这张券交给{senderName}。` |
| `expiryText` | 券背「有效期」，原样显示 | `长期有效，准备好了随时兑换。` |
| `issueDate` | 券面/券背「签发」，原样显示 | 首次发券日期的中文年月日 |

礼物提示固定为 `小圣诞树` / `Little Christmas Tree`（`holiday-stamps.js` 的 `GIFT_HINT`），无需也不读取礼物配置。修改文案不会重新生成已签发的编号。

---

## 2. 五处轻机关

| ID | 邮戳 | 藏在哪里 | 轻机关 | 依赖 / 触发 |
|---|---|---|---|---|
| `memory` | A Little Memory（记忆） | 照片详情左侧照片 | 照片右下角翘起相纸角 → 点击只翻照片本身到背面纸面，右侧信息不动；背面只显示一枚光身邮戳可点击收集 | 仅标题包含「互相的礼物」的照片；多张只取最早一张；无则不出现 |
| `wish` | A Little Wish（心愿） | 许愿页温室明信片左下标签 | `WISH CONSERVATORY · 种子与压花` 标签做成可翻纸签（微翘折角）→ 翻到背面小纸，只显示光身邮戳 | 至少一条心愿时可翻；无心愿时标签仍在但禁用、无邮戳 |
| `ritual` | A Little Ritual（日常） | 奶茶品鉴单弹窗底部边缘 | 圆形杯垫压在弹窗底部，只露一小段弧边 → 点击抽出杯垫，正面只显示光身邮戳 | 打开任意已有奶茶记录；不改品鉴单行/删除按钮 |
| `keepsake` | A Little Treasure（珍藏） | 成就图鉴封面画框右上 | 画框背后只露出一小截齿孔邮票边 → 点击抽出，只显示光身邮戳 | 成就列表非空；不遮挡封面插画 |
| `melody` | A Little Melody（旋律） | The Winter Ribbon 音乐页「曲目册」 | 曲目册右上纸页间夹着一小截齿孔邮票边 → 点击抽出，只显示光身邮戳 | 进入音乐页/曲目册即可；不自动播放音乐 |

实现落点：

- Memory：`index.html` 中 `#hpPhotoStage`（`.pm-left`）内的 `#hpPhotoFlip` 翘角、`#hpPhotoBack` 背面纸与 `#hpPhotoMount`；右侧 `.pm-right` 永远不动。
- Wish：`#hpWishFlip` 本身是标签按钮（`.wish-cover-plate.hp-wish-tag`），`#hpWishBack` 内含 `#hpWishMount` 与折回按钮 `#hpWishFlipBack`。
- Ritual：`#hpMilkTeaMount` 是 `.mt-modal-box` 的直接子元素（底部 `bottom:-24px`）；引擎生成 `.hp-coaster`、弧边拉钮与邮戳层。
- Keepsake：`#hpKeepsakeMount` 位于 `.atlas-cover-art` 内。
- Melody：`#hpMelodyMount` 由音乐页引擎渲染在 `.wr-program`（曲目册）内，位于 `.wr-program` 右上。

行为规则：

- 五枚均为真实 `<button>`，带中文 `aria-label`（如 `收集记忆邮戳`、`抽出杯垫`、`翻到照片背面`）；已收集标记 `aria-disabled="true"` 与 `aria-label="…邮戳已收集"`，重复点击不重复计数。
- 收集需要用户主动点击/回车；点击后有轻微邮戳下压与印泥圆环。无自动弹层/跳转；`aria-live="polite"` 只播报简短中文状态。
- 导航入口：未收集/已发券显示 `节日邮局`；1–4 枚显示 `节日邮局` + `n / 5`；5 枚且未拆信显示 `有一封新信` + 金色密封信封标记；拆信发券后恢复 `节日邮局`。

---

## 3. 节日邮册

- 外框：深松绿布面书壳 + 两页奶油纸；顶部小字 `THE LITTLE HOLIDAY POST`，标题 `节日邮册`；窄屏 ≤ 860px 变单页纵向。
- 左页：五枚槽位。未收集只有压印轮廓与小号 `01`–`05`；已收集显示邮戳插画与 `01 记忆`、`02 心愿`、`03 日常`、`04 珍藏`、`05 旋律`。无英文短句。
- 右页：小字 `THE WINTER STAR`，标题 `冬日星图`，角落小号进度 `n / 5`；五边形星图每收集一枚点亮一条金线（`i → i+2`），5 / 5 闭合为完整五角星，中心星形变金。
- 5 / 5 时仅显示 `集齐了。` 与按钮 `去邮局 →`（不自动跳转）；删除旧的英文完成句/副标题/页脚句。
- 同步状态缩为右下角小角标：`已同步` / `本机保存` / `同步中…`；较长说明只放在 `title` / `aria-label`。

---

## 4. 邮局、信封与礼物券

### 4.1 信封

- 顶部小字 `THE LITTLE HOLIDAY POST` + 标题 `有一封新信`。
- 奶油色信封、酒红蜡封、松枝与冬青；地址 `给 狗狗雅`、`羊羊金 寄`（随配置变化）。
- 封内信纸只显示徽章 + `A Gift for You`。
- 主按钮 `拆信`（拆封动画期间禁用并变淡，不改字）；次级链接 `← 翻翻邮册`。
- 点击 `拆信` 后约 1.4 秒（减少动效约 140ms）完成蜡封裂开、封舌翻开、信纸升起；首次拆信才生成并持久化 coupon 编号。无金币/礼花等花哨特效。

### 4.2 证书与翻转

- 顶栏：左 `← 回到信封`，中间 `editionName`（默认 `冬日礼物券`），无右侧长句。
- 正反面通过 `rotateY` 翻转；隐藏面设置 `inert` + `aria-hidden`；底部工具栏为 `看正面` / `看兑换说明` 与 `打印 / 存为 PDF`。

**正面**：

- 顶部 `✦ THE LITTLE HOLIDAY POST`；标题 `A Gift for You`，下方中文小字 `圣诞 · 新年礼物券`。
- 姓名列：`赠予` / `来自`；页内文字链 `看兑换说明 ↻`（手机窄版隐藏，工具栏保留）。
- 礼物区标签 `你的小惊喜`，其下为烫金刮刮乐与右下角金箔徽章；无额外英文说明。
- 页脚：`编号 LHP-XXXX-XXXX`、`签发 2026年12月19日`（配置原样显示）。
- 右侧竖排票根：星图小饰、竖排 `THE LITTLE HOLIDAY POST`、`冬日限定` 与编号；无 `FIVE SEALS` / `Winter Edition`。

**背面**：

- 顶部仅 `✦ THE LITTLE HOLIDAY POST` 与装饰冬日邮戳；标题 `兑换说明`。
- 两栏：`如何兑换` + 默认 `准备好领取礼物时，把这张券交给羊羊金。`；`有效期` + 默认 `长期有效，准备好了随时兑换。`。
- 保留无文字的五枚迷你邮戳装饰行；底部文字链 `翻回正面 ↺`（点击后焦点回到工具栏）。
- 页脚仅 `编号` + `签发`，无 STATUS/已兑换状态行。
- `status` 始终为 `issued`；查看、翻转、打印、刮开都不会改成 `redeemed`。

### 4.3 烫金刮刮乐

- 未刮开：Canvas 2D 现场绘制的香槟金金属箔（拉丝、噪点、微缩底纹、压印边框/星点、压印主字 `刮开看看`、小字 `SCRATCH TO REVEAL`、底部极小 `THE LITTLE HOLIDAY POST`），金币样式光标，`touch-action: none`。
- 金箔下预先绘制小树 `stationery/hint-tree.svg` 与 `小圣诞树` / `Little Christmas Tree`；未揭示时提示层对读屏 `aria-hidden="true"`，按钮 `aria-label` 为 `刮开金箔，看看你的小惊喜。`，隐藏说明提示可用手指/鼠标刮开或按回车/空格直接揭晓。
- 鼠标/触摸拖动擦除金箔并产生碎屑，清除约 45% 自动揭示；键盘/辅助技术按 Enter/Space 触发自动刮开；揭示后按钮 `aria-disabled="true"`、`aria-label="小惊喜已揭晓：小圣诞树。"`，说明更新为 `小惊喜已揭晓。`，金箔淡出移除。
- `scratchRevealed: true` 写回同一张 coupon（本地 + Firestore merge），不重发券；刷新、重开信封、另一台设备恢复、打印都保留已揭示结果。部分刮开的 PNG 快照保存在 `sessionStorage`（按 coupon 校验），揭示完成后删除。
- 打印/导出 PDF 只输出当前面；已验证正反面各 1 页，正面打印已揭示提示时不再出现金箔 Canvas。

---

## 5. The Winter Ribbon 音乐页与曲目册

- 保留标题 `The Winter Ribbon` + `冬日微光`；小字改为 `原创圣诞钢琴圆舞曲`；meta 为 `G 大调 · 6/8 · ♩ = 92 · 32 小节 · 约 1:04 · A–B–A′–Coda`。
- 删除旧的英文长副标题与整段 about 说明；页脚只留一行小字：
  `素材与许可：钢琴采样 Salamander Grand Piano V3（Alexander Holm，CC BY 3.0，已节选与移调）· 记谱 VexFlow / Bravura`。
- 控件与状态全部中文：`播放 / 暂停`、`重播`、`声音 开/关`、`音量`；状态 `点击播放` / `正在演奏` / `正在准备…` / `轻音色模式`；`第 1 / 32 小节`、`A 段 · 初见`、`G 大调 · 6/8 · 待播放`（播放后该位置显示当前和弦）。
- 播放器下方新增 `曲目册`：桌面双栏、手机单栏，六首全部展开；中文曲名为主 + 英文小字，每首附中英文背景短诗（见引擎 `PROGRAM_TRACKS`）：
  1. `01 雪景球圆舞曲 / Snowglobe Waltz`
  2. `02 黄铜胡桃夹子 / The Brass Nutcracker`
  3. `03 星光丝带 / Ribbons of Starlight`
  4. `04 肉桂与雪 / Cinnamon & Snow`
  5. `05 烛光来信 / A Letter by Candlelight`
  6. `06 冬日微光 / A Ribbon of Winterlight`
- 音乐只在 The Tree of Us 内存在：Tree 顶栏按钮 `音乐 · 开 / 关`；音乐浮条副文案 `点按静音` / `音乐关闭 · 点按播放` / `轻音色模式 · 点按静音`，曲名用中文名；01–05 章节照常自动播放，06 仍为手动播放；离开 Tree 去任何日常功能页立即停止并隐藏浮条，不自动播放。

---

## 6. 身份、持久化与云端

- 身份：沿用 `window._currentIdentity.id`；仅 `identity.id === HOLIDAY_GIFT_CONFIG.recipientId` 激活。赠送人登录时无入口、无挂载内容，程序化打开/伪造点击均无效。
- 本地：`love_diary_holiday_post_v1:{recipientId}` 保存 `{ stamps, coupon, updatedAt }`；`love_diary_holiday_post_scratch_v1:{recipientId}` 只保存未完成刮痕快照。
- 云端（复用现有 Firebase 项目）：
  - `holiday_post/{recipientId}/stamps/{stampId}`：每枚邮戳独立文档，重复写入幂等。
  - `holiday_post/{recipientId}/coupons/winter-gift`：首次点击 `拆信` 时用 `runTransaction` 只签发一次；同一编号贯穿正反面/票根；`scratchRevealed` 通过 `setDoc(..., { merge: true })` 合并更新。
  - 云端快照与本地合并：邮戳取并集；云端规范 coupon 编号胜出并同步到状态、本地与可见证书；合并时保留已刮开提示。
- 连线失败或 Firestore 规则拒绝新路径时自动使用本地模式，并在邮册角标如实显示 `本机保存`，恢复后补写同步。
- 诚实的边界：站点原本使用前端共享密码，本功能没有升级认证层；`LHP-XXXX-XXXX` 是私人礼物券编号，不是支付或防伪凭证。Firestore 安全规则需允许 `holiday_post/...` 路径；自动化测试不写入真实项目数据。

---

## 7. 验证与文件

```bash
python3 -m http.server 8000 --bind 127.0.0.1   # 仓库根目录
node tools/holiday_post_test.mjs                # docs/holiday-post/screenshots
node tools/tree_carols_test.mjs
node tools/winter_ribbon_test.mjs
node tools/tree_verify.mjs http://127.0.0.1:8000/index.html
```

最新结果：

- `tools/holiday_post_test.mjs`：**149 / 149** 项通过（桌面 1440×900、云端适配器模拟、移动 390×844 DPR2 触摸），0 未捕获异常。
  - 覆盖：0/3/5 邮册；普通照片/后一张同名照片不出现 Memory 机关、最早一张「互相的礼物」翻面收集且右侧信息不变；Wish 纸签翻面与无心愿禁用；Ritual 弧边点击抽出且数据不变；Keepsake/Melody 齿孔边抽出；五枚收集导航变化且不自动弹层；信封/证书正反面全部中文文案、默认中文日期/兑换说明/有效期、无旧英文长句；真实鼠标/触摸刮开分阶段与持久化；键盘 Enter 收集与自动刮开；打印当前面与两份单页 PDF；刷新后保持；赠送人隔离与伪造点击无效；自定义配置原样渲染且不重发编号；`enabled:false` 关闭。
  - 记录与截图：`docs/holiday-post/screenshots/`（含 `holiday-post-report.json` 与两份 PDF）。
- `tools/tree_carols_test.mjs`：**23 / 23** 通过（Tree 内章节自动播放、中文曲名浮条、日常页静音且无浮条、离开 Tree 停止、Winter Ribbon 手动播放、移动端、样本降级）。
- `tools/winter_ribbon_test.mjs`：断言全部通过（含新中文文案、六首曲目册标题/中英文诗、桌面双栏/手机单栏、控件与状态中文、无旧副标题/说明、meta/页脚许可行、减少动效与合成器降级）。
- `tools/tree_verify.mjs`：**23 / 23** 通过（原 Tree 七视图与音乐开关中文状态）。

主要文件：

```text
assets/holiday-post/
  holiday-gift.config.js  holiday-stamps.js  holiday-post.js  holiday-post.css  README.md
  stamps/*.svg  stationery/*.svg  textures/*.svg
assets/winter-ribbon/
  winter-ribbon-engine.js  winter-ribbon.css   # 中文控件/状态、曲目册与六首诗、页脚许可行
assets/tree-of-us/music/                       # 原五首章节配乐数据与引擎（曲名中文映射在 index.html）
index.html                                     # 轻机关挂载点 DOM、音乐按钮/浮条中文文案、love:* 事件桥接
tools/holiday_post_test.mjs  tree_carols_test.mjs  winter_ribbon_test.mjs  tree_verify.mjs
docs/holiday-post/README.md  screenshots/
```

### 截图清单（`docs/holiday-post/screenshots/`）

**桌面 1440×900**

- `desktop-01-passport-0of5.png`：0 / 5 空邮册（压印轮廓 + 01–05 + 星图 + 本机保存角标）
- `desktop-02-memory-corner.png` · `desktop-03-memory-back.png` · `desktop-04-memory-stamping.png`：Memory 相纸角 → 照片背面光身邮戳 → 键盘收集瞬间
- `desktop-05-wish-tag.png` · `desktop-06-wish-back.png`：可翻纸签 → 纸签背面光身邮戳
- `desktop-07-ritual-peek.png` · `desktop-08-ritual-pulled.png`：弹窗底部露弧边 → 抽出的杯垫与邮戳
- `desktop-09-passport-3of5.png`：3 / 5 邮册（`01 记忆`、`02 心愿`、`03 日常`）
- `desktop-10-keepsake-peek.png` · `desktop-11-keepsake-out.png`：画框背后齿孔边 → 抽出的珍藏邮戳
- `desktop-12-melody-peek.png` · `desktop-13-melody-out.png`：曲目册夹着的齿孔边 → 抽出的旋律邮戳（音乐仍停止）
- `desktop-14-complete-nav.png` · `desktop-15-passport-5of5.png`：集齐后的导航「有一封新信」与 5 / 5 邮册（`集齐了。` / `去邮局 →`）
- `desktop-16-envelope.png` · `desktop-17-envelope-opening.png`：未拆信封「有一封新信」与拆封中段
- `desktop-18-certificate-front-foil.png` · `desktop-19-certificate-scratching.png` · `desktop-20-certificate-hint-revealed.png`：证书正面金箔 → 鼠标刮开中段 → 刮开后 `小圣诞树 / Little Christmas Tree`
- `desktop-21-certificate-back.png`：兑换说明背面
- `desktop-22-print-front.png` · `desktop-23-print-back.png`：打印媒体截图（仅当前面）
- `desktop-24-certificate-after-reload.png`：刷新重开信（编号不变、提示保持已揭示、无新金箔）
- `desktop-25-sender-view.png`：赠送人视角（无入口/无邮戳）
- `desktop-26-custom-back.png` · `desktop-27-custom-front.png`：自定义配置后的正反面
- `gift-certificate-front.pdf` · `gift-certificate-back.pdf`：各 1 页 PDF
- `holiday-post-report.json`：检查明细

**移动端 390×844（DPR 2、触摸）**

- `mobile-01-wish-tag.png` · `mobile-02-wish-back.png`：纸签与翻面
- `mobile-03-memory-corner.png` · `mobile-04-memory-back.png`：相纸角与照片背面
- `mobile-05-ritual-peek.png` · `mobile-06-ritual-pulled.png`：杯垫弧边与抽出
- `mobile-07-passport-3of5.png` · `mobile-08-passport-3of5-full.png`：3 / 5 邮册
- `mobile-09-keepsake-peek.png` · `mobile-10-keepsake-out.png`：齿孔边与抽出
- `mobile-11-melody-peek.png` · `mobile-12-melody-out.png`：曲目册与抽出
- `mobile-13-passport-5of5-full.png` · `mobile-14-envelope.png` · `mobile-15-certificate-front-foil.png`
- `mobile-16-certificate-scratching.png` · `mobile-17-certificate-hint.png` · `mobile-18-certificate-back.png`

### 关键画面预览

![空邮册](screenshots/desktop-01-passport-0of5.png)

![照片背面邮戳](screenshots/desktop-03-memory-back.png)

![曲目册与旋律邮戳](screenshots/desktop-13-melody-out.png)

![证书正面金箔](screenshots/desktop-18-certificate-front-foil.png)

![证书背面](screenshots/desktop-21-certificate-back.png)

![移动端证书正面](screenshots/mobile-15-certificate-front-foil.png)

---

## 8. 已知边界

- **Firestore 规则**：真实云端写入未在生产项目执行；若规则拒绝新集合，会保持完整的单设备体验并显示 `本机保存`。跨设备生效前请确认允许 `holiday_post/{recipientId}/{document=**}`。
- **部分刮开**：只有达到约 45% 阈值后才会把 `scratchRevealed: true` 合并到 coupon 并跨刷新/跨设备保留；进行中的刮痕只在当前标签页 `sessionStorage` 保留。
- **兑换状态**：没有核销按钮或流程，`redeemed` 仅作为预留状态如实显示。
- **打印**：一次打印当前显示的一面；需要纸质双面时请分别切到正反面打印。
- **Memory 多图**：只对最早一张标题包含「互相的礼物」的照片启用；修改标题后按新数据实时判断。
