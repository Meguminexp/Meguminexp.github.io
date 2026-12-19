# The Little Holiday Post｜节日小邮局

> Five little seals, scattered across our little world.
> Collect them, and a special delivery will find its way to you.

一个增量加入现有情侣纪念网站的圣诞新年彩蛋：收件人在浏览已有照片、心愿、奶茶记录、成就藏品和 The Winter Ribbon 时，会偶然发现五枚小邮戳；集齐后邮册上拼出一颗完整的冬日星星，导航里安静地出现「有一封新信」。只有用户主动打开邮局，蜡封才会裂开、信封翻开、礼物券滑出。

礼物券正面是一张**逼真的烫金刮刮乐**：刮开金箔后，露出礼物暗示 **Little Christmas Tree / 小圣诞树**。这个暗示固定写在代码/数据里，不需要填写礼物配置。

没有任务列表、没有自动弹窗、没有自动播放的声音、没有每日签到，也没有改动任何原有业务数据或成就逻辑。

---

## 1. 如何配置（只改一个文件）

编辑 [`assets/holiday-post/holiday-gift.config.js`](../../assets/holiday-post/holiday-gift.config.js)：

```js
window.HOLIDAY_GIFT_CONFIG = {
  enabled: true,
  recipientId: 'her',            // 'her' 狗狗雅 或 'his' 羊羊金
  recipientName: '狗狗雅',
  senderName: '羊羊金',
  editionName: 'The Winter Gift Certificate',
  redemptionInstructions: '',    // 留空 → Present this ticket to {senderName} when you're ready to receive your gift.
  expiryText: '',                // 留空 → No expiration — redeem whenever you're ready.
  issueDate: ''                  // 留空 → 首次打开信件的日期
};
```

| 字段 | 说明 | 留空时 |
|---|---|---|
| `enabled` | 设为 `false` 可整体关闭彩蛋（导航入口、邮戳、弹层全部隐藏） | `true` |
| `recipientId` | 目标收件人身份，只能是 `'her'` 或 `'his'`；必须用该身份登录才能看到彩蛋 | `'her'` |
| `recipientName` / `senderName` | 信封、券面、背面、兑换说明中显示的名字 | 由身份映射得到 |
| `editionName` | 证书上方展示的名称（也用于 `aria-labelledby`） | `The Winter Gift Certificate` |
| `redemptionInstructions` | 背面「HOW TO REDEEM」正文 | `Present this ticket to {senderName} when you're ready to receive your gift.` |
| `expiryText` | 背面「VALID UNTIL」正文，原样显示；**不会自动生成过期日期** | `No expiration — redeem whenever you're ready.` |
| `issueDate` | 「ISSUED」日期，原样显示（会以大写展示） | 首次发券日期（如 `19 DECEMBER 2026`） |

当前仓库里的配置保持通用默认值：**没有具体礼物、金额、折扣或使用条件**。礼物内容只以固定暗示 `Little Christmas Tree / 小圣诞树` 出现在刮刮乐下面（定义在 `holiday-stamps.js` 的 `GIFT_HINT` 中）。已经签发的编号不会因为修改文案而变化。

---

## 2. 五枚邮戳在哪里

| ID | 名称 | 放置位置 | 依赖 / 触发条件 | 是否改动原数据 |
|---|---|---|---|---|
| `memory` | A Little Memory | 打开任意一张已有照片时，照片右下角的小邮戳 | 打开照片详情即可看到 | 否 |
| `wish` | A Little Wish | 许愿页 Wish Conservatory 封面右下角 | 仅当已存在至少一条心愿时出现；无心愿时安静地不存在 | 否 |
| `ritual` | A Little Ritual | 打开任意一条已有奶茶记录时，品鉴单底部的杯垫邮戳 | 打开奶茶详情即可看到 | 否 |
| `keepsake` | A Little Treasure | 「成就花园」Keepsake Atlas 封面右下角 | 当成就列表非空时出现 | 否 |
| `melody` | A Little Melody | The Winter Ribbon（第 06 章）乐谱标题区旁 | 进入乐谱场景即可看到 | 否 |

实现细节：

- **Memory**：`#hpPhotoMount` 位于 `.pm-left` 内，以绝对定位钉在照片右下角；不会挡住标题或关闭按钮，也避开了移动端底部悬浮按钮。
- **Wish**：`#hpWishMount` 位于 `.wish-cover-art` 内；`MutationObserver` 监听 `#wishList` 重绘，判断 `window.appData.wishes.length > 0` 才显示。
- **Ritual**：`#hpMilkTeaMount` 位于奶茶详情 `.mt-modal-body` 末尾，紧随日期行之后。
- **Keepsake**：`#hpKeepsakeMount` 位于 `.atlas-cover-art` 内。
- **Melody**：模块通过 `MutationObserver` 在 `#winterRibbonRoot .wr-header` 末尾注入 `#hpMelodyMount`；没有修改 `winter-ribbon-engine.js`。

行为规则（全部由 `tools/holiday_post_test.mjs` 验证）：

- 只有配置的收件人身份登录时才渲染邮戳、导航入口和邮册；赠送人身份看不到任何痕迹。
- 点击（或键盘 Enter / Space）邮戳本身才收集；未收集的邮戳绝不自动计数。
- 每枚邮戳只计一次；已收集的按钮保留 `aria-disabled="true"`，再次点击不会改变时间戳或进度。
- 收集反馈只有：邮戳轻微下压、酒红色印泥圆环扩散、按钮变成 `Seal collected ✓`、导航数字更新、`aria-live` 公告。**不会自动打开邮册、不会跳转页面、不会出现弹窗。**
- 第一枚收集后，导航入口显示 `1 / 5`；之后依次 `2 / 5` … `4 / 5`。

---

## 3. 体验流程与状态

### 3.1 导航入口状态

| 条件 | 标签 | 图标 / 标记 | 点击后 |
|---|---|---|---|
| 未收集 | 节日邮局 | 线稿信封（不显示数字） | 打开节日邮册 |
| 1–4 枚 | 节日邮局 + `n / 5` | 线稿信封 + 金色计数 | 打开节日邮册 |
| 5 / 5 且未发券（`ready`） | 有一封新信 | 金箔感密封信封 + 金色小圆点 | 直接打开邮局（信封） |
| 已发券（`issued`） | 节日邮局 | 密封信封（金色描边） | 打开邮局重看/重开信封 |

### 3.2 节日邮册 The Holiday Passport

- 深松绿布面书壳 + 两页奶油纸，中央有装订压痕；窄屏（≤ 860px）自动变为单页纵向展开。
- 左页：五枚邮票槽位。未收集是低对比度压印轮廓 + 虚线占位；已收集呈现完整原创插画，带轻微倾斜和纸面投影。
- 每枚邮戳旁有固定短句：
  - Memory — A moment worth keeping.
  - Wish — A little hope for tomorrow.
  - Ritual — The small things we repeat.
  - Keepsake — Something we made together.
  - Melody — A song for winter nights.
- 右页：**The Winter Star** 星图。五枚邮戳对应五边形顶点 `01–05`；每收集一枚，就会点亮一条金色星线（`i → i+2`，每枚恰好对应一条线）。3 / 5 时能看到三条线逐渐拼合；5 / 5 时五条线闭合为完整五角星，中心星形变成金色并出现柔和光晕。
- 5 / 5 时右页出现：`Your little collection is complete.` 与按钮 `Go to the little post office →`。不会自动跳转。
- 底部同步说明如实展示当前持久化层：在线 / 连接中 / 离线（`Kept on this device — the post office is offline…`）。

### 3.3 邮局与信封 The Little Post Office

- 未打开的信封在深松绿背景中央，标题 `A Special Delivery`、副标题 `For someone special.`；奶油色信封上有酒红蜡封、松枝与冬青；收件人名字与 `from {senderName}` 印在封舌下方。底部按钮 `Open your letter` 与次级链接 `← Look inside the passport`。
- 点击 `Open your letter` 后（约 1.4 秒；`prefers-reduced-motion` 下约 140ms 淡入）：
  1. 蜡封沿锯齿裂缝分成两半、旋转淡出（`wax-seal-left.svg` / `wax-seal-right.svg`）；
  2. 封舌绕上边缘 3D 翻开，露出酒红印花内衬（`envelope-flap-inner.svg`）；
  3. 标题与次级链接淡出，信封下移让出空间；
  4. 一张印着 `A Gift for You · for {recipientName}` 的奶油信纸从信封里升起并盖到封舌前方；
  5. 礼物券以轻微上浮 + 缩放淡入（`hpCertArrive`）。
- 没有金币、粒子、礼花或转场特效。

### 3.4 礼物券 The Winter Gift Certificate

**正面**（桌面横向明信片，约 1.62:1；窄于 640px 容器时自动改为竖向 `0.672:1`）：

- 奶油色纸面（内嵌 SVG 纸纹）、左侧深松绿书脊细条、顶部浅色松枝水印、双线压纹边框。
- 顶部：`✦ THE LITTLE HOLIDAY POST` / `SPECIAL DELIVERY · NO. 001`。
- 标题：`A Gift for You`，副标题 `CHRISTMAS & NEW YEAR GIFT CERTIFICATE`。
- 左列：`PRESENTED TO` + 收件人；`FROM` + 赠送人；页内文字链 `See redemption details ↻`（移动端隐藏，底部工具栏仍可切换）。
- 深松绿礼物区（亚麻织纹 + 冬青插画 + 暗金双线）：`YOUR LITTLE SURPRISE` + **烫金刮刮乐** + 提示说明 + `✦ A little something, especially for you.`，右下角一枚压纹金箔徽章 `foil-seal.svg`。

#### 烫金刮刮乐（礼物暗示）

- **未刮开**：一张横向香槟金金属箔卡（桌面约 2.62:1，移动端约 2.16:1），完全盖住下面的提示。金属箔由 Canvas 2D 现场绘制，而不是一张平涂渐变：
  - 多段斜向金属底光 + 左上/右下柔和高光与暗角；
  - 数百条细密拉丝纹与 `overlay` 颗粒噪点；
  - 上下装饰带的斜排微缩防伪字 `THE LITTLE HOLIDAY POST · SCRATCH TO REVEAL ·`（中央留出干净压印区）；
  - 细金双线压纹边框、虚线内框、四角菱形铆钉与细小暗纹星点；
  - 中央压印文字 `SCRATCH TO REVEAL` 与 `RUB THE GOLD TO PEEK AT YOUR HINT`（暗金阴刻 + 下缘 1px 亮金高光），下方小字 `THE LITTLE HOLIDAY POST`；
  - 轻微自然磨损划痕与顶部/底部暗角，边缘保留高光线。
- **刮的过程**：一个真实的指针/触摸交互面（`touch-action: none`，自定义 SVG 金币光标）：
  - `pointerdown/move/up` 经过的位置以 `destination-out` 擦除金箔；每一下由主体圆 + 5 个随机边缘碎瓣 + 细小干刮麻点组成，沿移动方向插值并带轻微手抖，擦痕边缘是不规则碎屑状而不是规整圆孔；
  - 金箔碎屑以 DOM 颗粒形式从擦痕处飞溅、旋转下落并淡出（受 `.hp-scratch__dust` 裁切，不污染页面其他区域）；
  - 未揭开前，提示文字与圣诞树**确实画在金箔下面**：刮到哪就露出哪，不是刮开后一次性切换图片。
  - 提示内容：淡奶油纸窗 + 手绘圣诞树（`stationery/hint-tree.svg`，松绿树身、金色星星与挂饰、酒红小花盆）+ `A LITTLE HINT` + **`Little Christmas Tree`** + 小字 `小圣诞树`。
- **刮开阈值与完成**：实时抽样 Canvas alpha，刮开约 45% 时自动判定完成；剩余金箔在约半秒内淡出、轻微放大，提示区做一次 1.012 倍回弹，并有一道柔和高光扫过、两枚小星点淡入淡出，不出现夸张爆炸效果。
- **可访问性与替代操作**：刮刮乐是一个原生 `<button>`（`aria-describedby` 指向隐藏说明）。未刮开时提示区域 `aria-hidden="true"`，按钮标签为 `Scratch the gold foil to reveal your gift hint.`，隐藏说明提示可用手指/鼠标刮开或按 Enter/Space。键盘 Enter/Space 或辅助技术激活（`click.detail === 0`）会触发约 0.56 秒的自动锯齿刮开动画并完成揭示；`prefers-reduced-motion` 下直接快速淡出。揭示后按钮变为 `aria-disabled="true"`，标签变为 `Gift hint revealed: Little Christmas Tree.`，提示区域对读屏可见，说明文字更新，下方说明切换为 `A little hint of what's waiting for you.`。
- **持久化**：`scratchRevealed` 与编号一起保存在同一张 coupon 记录中（本地 + Firestore `setDoc merge`）；一旦刮开，刷新、翻转、重新开信、另一台设备恢复都会直接显示已揭示的提示，不再铺新金箔。只有**部分刮开**时，刮痕快照存于 `sessionStorage`（`love_diary_holiday_post_scratch_v1:{recipientId}`，按 couponId 校验），同一标签页刷新/暂时收起邮局后能接着刮；未完成刮开就结束整个浏览器会话时，下次会重新铺一张新金箔（已完成揭示则永久保留）。
- **印刷**：打印/PDF 只输出当前面；若已揭示则直接印出 `Little Christmas Tree / 小圣诞树`，未揭示则印出 Canvas 金箔卡（`print-color-adjust: exact`）。

**正面其余部分**：

- 页脚：`REFERENCE NO. LHP-XXXX-XXXX` 与 `ISSUED …`。
- 右侧可撕票根：虚线齿孔 + 上下半圆缺口、迷你五角星图、竖排 `THE LITTLE HOLIDAY POST`、`Winter Edition` 与重复编号。桌面在右侧竖排；移动端改为底部横排。

**背面**（同一视觉语言）：

- 顶部：`✦ THE LITTLE HOLIDAY POST` / `A LITTLE NOTE`；右上角淡淡的冬日邮戳 `postmark-winter.svg`。
- 标题 `A Little Note`、`FOR {recipientName} · FROM {senderName}`、`This little ticket is yours.`。
- `HOW TO REDEEM` + 配置的兑换说明；`VALID UNTIL` + 配置的有效期文本或 `No expiration — redeem whenever you're ready.`。
- 五枚小邮票组成的纪念行 `Five little seals · one special delivery`。
- 页脚：编号、签发日期、`STATUS Issued · not yet redeemed`；文字链 `↺ Back to front`。
- 所有动态文案（姓名、说明、有效期、日期、编号、提示）都是真实文本，没有烘焙进背景图片。

**翻转与打印**：

- 点击卡片上的 `See redemption details` / `Back to front`，或底部工具栏的 `View front` / `View redemption details`，通过 `rotateY` 翻转；隐藏的一面设置 `inert` 与 `aria-hidden="true"`，不能误聚焦；刮开的提示在翻回正面后保持可见。
- `Print / Save as PDF` 或浏览器打印（仅在证书页面）只输出**当前显示的一面**：隐藏网站导航、背景、顶栏与控件；使用 `@page { size: landscape; margin: 10mm; }`、`print-color-adjust: exact`，单页输出。`gift-certificate-front.pdf` 与 `gift-certificate-back.pdf` 均为 1 页。

---

## 4. 身份、状态与持久化

### 4.1 状态机

| 状态 | 含义 | 进入条件 | 当前实现 |
|---|---|---|---|
| `locked` | 邮戳未集齐 | 0–4 枚 | ✅ 邮册显示进度与未完成星图 |
| `ready` | 五枚集齐，可以打开礼物信 | 第 5 枚收集完成；此时尚无 coupon 文档 | ✅ 导航变为「有一封新信」；已发券前 `coupon === null` |
| `issued` | 礼物券已签发（首次点击 `Open your letter`） | 本地立即生成；云端用事务写入一次 | ✅ `status: 'issued'`，`scratchRevealed` 初始为 `false` |
| `redeemed` | 礼物实际兑换 | 目前没有可靠的线下兑换确认渠道，**不提供伪造入口** | 预留：若持久化记录中已有 `status: 'redeemed'`，界面会如实显示 `Redeemed`。当前不会自动进入该状态 |

查看、翻转、打印或刮开提示都**不会**改变 `status` 或写成 `redeemed`。

### 4.2 身份判定

- 复用网站现有身份系统：`window._currentIdentity.id`（`her` / `his`，由登录页密码进入并存于 `sessionStorage`）。
- 模块仅在 `identity.id === HOLIDAY_GIFT_CONFIG.recipientId` 时激活。不会读取 URL 参数，也不会用 `author` 字段或共享数据里的作者信息推断收件人。
- 赠送人登录时：导航无入口、五个挂载点清空、`HolidayPost.open()` 与伪造的 `.hp-seal` 点击都会被拒绝。
- 所有进度/编号/刮开状态都以 `recipientId` 为命名空间保存，不会与另一位用户的身份或现有 `love_diary_backup` 混用。
- **诚实的边界**：本站原有登录是纯前端共享密码（密码写在现有 `index.html` 里），并非支付级认证。本功能没有引入新的认证系统，因此它能防止「换错身份正常操作」「误把赠送人当收件人」，但不能防御能读取源码/操作控制台的人。编号 `LHP-XXXX-XXXX` 只是私人礼物券的识别号，不是支付凭证或防伪令牌。

### 4.3 云端 Firestore（复用现有项目，不新增配置）

主站内联模块原本已初始化 Firebase；本次只把同一个 `db` 与用到的 SDK 函数通过 `window.LoveDiaryCloud = { db, collection, doc, onSnapshot, setDoc, runTransaction }` 暴露给独立模块（`index.html` 模块顶部新增一行 `runTransaction` 导入）。

新增两个独立路径（不改动 `diary/shared_state`、`photos`、`wishes`、`milktea`、`achievements`、`messages` 等任何旧集合）：

```text
holiday_post/{recipientId}/stamps/{stampId}
  stampId:       "memory" | "wish" | "ritual" | "keepsake" | "melody"
  recipientId:   "her" | "his"
  collectedAt:   ISO 时间字符串
  collectedAtMs: 数值时间戳

holiday_post/{recipientId}/coupons/winter-gift
  couponId:        "LHP-C-…"
  referenceNumber: "LHP-XXXX-XXXX"
  recipientId:     "her" | "his"
  issuedAt:        ISO 时间字符串
  status:          "issued"（预留 "redeemed"）
  scratchRevealed: false | true   （首次刮开后由 setDoc merge 更新为 true，不会重发券）
```

- **幂等收集**：每枚邮戳是独立文档，ID 由 `recipientId + stampId` 决定；写入用 `setDoc(..., { merge: true })`。重复执行不会产生第二份记录。
- **只发一次券**：`pushCouponToCloud()` 使用 `runTransaction`：先读取 `coupons/winter-gift`，若已存在就直接采用云端记录，否则才写入本地刚生成的 coupon。并发/多设备下始终只有一份规范编号。
- **刮开状态同步**：`pushScratchRevealToCloud()` 只对同一 coupon 文档 `setDoc(..., { merge: true })` 写 `scratchRevealed: true`；若本地已刮开而云端副本还没有该字段，合并时会保留本地已刮开状态并补写云端。
- **两处监听**：`onSnapshot` 订阅 stamps 集合与 coupon 文档；`metadata.fromCache` 为真时不宣称已同步。
- **合并策略**：邮戳取本地与云端并集；本地未上传的邮戳在云端快照到达后自动补写；coupon 若云端已存在则**云端规范编号胜出**，状态、编号、`scratchRevealed`（与本地已揭示做逻辑或）、本地备份与可见证书同步更新。
- **写失败恢复**：写失败或断网时保留本地状态、标记为本地，并安排一次延迟重连；`online` 事件、重新打开弹层或重新登录也会重试。若规则持续拒绝，则诚实停留在本地模式。

> **部署提醒**：Firestore 安全规则不在仓库里。若现有项目把规则限制为仅旧集合可读写，新的 `holiday_post/...` 路径会被拒绝。此时功能仍可离线使用（会显示「Kept on this device」），但跨设备同步需要让规则允许该路径（例如按项目现有风格为 `match /holiday_post/{recipientId}/{document=**}` 增加许可）。本功能没有、也不应该引入管理员密钥。

### 4.4 本地备份（离线 / 规则不可用时的真实降级路径）

- `localStorage` 键：`love_diary_holiday_post_v1:{recipientId}`，值为 `{ stamps: { [id]: ms }, coupon: { …, scratchRevealed }, updatedAt }`。按收件人隔离。
- `sessionStorage` 键：`love_diary_holiday_post_scratch_v1:{recipientId}`，仅在提示尚未完全刮开时保存当前金箔 Canvas 的 PNG 快照，用于同一标签页刷新/重新打开证书时继续刮；揭示完成后立即删除。
- 每次收集/发券/刮开先同步写本地，再尝试云端；即使 Firestore 被阻断、超时或规则拒绝，当前浏览器也能完整走通「收集 → 邮册 → 信封 → 礼物券 → 刮刮乐 → 打印」。
- 局限（界面与文档均明确）：本地模式下进度只在当前浏览器/设备；恢复网络（或规则可用）并重新打开页面后，会补写并合并到云端。
- 同一浏览器多标签页通过 `storage` 事件合并新收集的邮戳、coupon 与 `scratchRevealed`；不重复计数。
- 编号在首次点击 `Open your letter` 时生成并持久化；之后无论刷新、重开信封、修改配置文案还是云端规范化编号，都不会再次随机生成。

### 4.5 验证边界（重要）

- 为了不污染两个人真实的 Firestore 数据，自动化测试**没有**向线上项目写入任何数据；所有测试都阻断 Firestore/Cloudinary 网络，离线持久化走真实的 `localStorage` 路径。
- 云端读写/事务/多设备合并逻辑在测试中通过一个**页面内假 Firestore 适配器**（实现模块实际调用的 `doc/collection/onSnapshot/setDoc/runTransaction` 表面）完整跑通：收集写独立文档、五枚集齐前不建 coupon、首次开信只写一份 coupon 且 `scratchRevealed:false`、键盘刮开后通过 merge 更新同一 coupon、云端规范编号胜出时同时保留已刮开的提示、清空本地后的“第二台设备”从云端恢复全部邮戳、同一编号与已揭示的提示。
- 真实线上环境上线后建议用收件人身份手动走一次并检查浏览器 Network / Firestore 控制台；若规则拒绝，会按 4.3/4.4 的降级路径工作。

---

## 5. 新增 / 修改的文件

```text
assets/holiday-post/
  holiday-gift.config.js       # 唯一需要编辑的配置（收件人/赠送人/兑换说明/有效期/证书名）
  holiday-stamps.js            # 五枚邮戳的 ID、名称、短句、资源路径、强调色 + 固定 GIFT_HINT
  holiday-post.js              # 独立 ES 模块：同步、收集、邮册、邮局、证书、刮刮乐 Canvas、打印、无障碍
  holiday-post.css             # 所有 .hp- / #hp / #holidayPostRoot 样式（含容器查询、打印、减少动效）
  README.md                    # 资源清单与生成说明
  stamps/
    memory.svg  wish.svg  ritual.svg  keepsake.svg  melody.svg
  stationery/
    envelope-pocket.svg  envelope-flap.svg  envelope-flap-inner.svg
    wax-seal.svg  wax-seal-left.svg  wax-seal-right.svg
    foil-seal.svg  postmark-winter.svg  sprig-pine.svg  sprig-holly.svg
    hint-tree.svg              # 刮刮乐下面露出的手绘小圣诞树
  textures/
    paper-grain.svg  pine-linen.svg

tools/
  build_holiday_post_assets.py # 可复现地生成以上全部原创 SVG（无第三方库）
  holiday_post_test.mjs        # 125 项 CDP 真实浏览器验证 + 截图 + PDF

docs/holiday-post/
  README.md                    # 本文件
  screenshots/                 # 桌面 / 移动端截图、PDF 与 holiday-post-report.json
```

对既有文件的改动只有 `index.html` 中的少量「挂钩」，没有触碰原有未提交的 Winter Ribbon / Tree of Us 改动：

1. `<head>` 引入 `holiday-post.css`。
2. `.nav-menu` 末尾新增 `#hpNavEntry`（初始 `hidden`）。
3. 在 `.pm-left`、`.wish-cover-art`、`.atlas-cover-art`、`.mt-modal-body` 内各加一个空的 `.hp-mount` 挂载点。
4. Firebase 导入增加 `runTransaction`，并暴露 `window.LoveDiaryCloud`、派发 `love:cloud-ready`。
5. 在 `submitLogin` / `logoutUser` / `updateNavIdentity` 派发 `love:identity`；在 `showPage` 派发 `love:page`；在 `openPhotoModal` / `openMtDetail` 派发同名事件。
6. `</body>` 前追加 `#holidayPostRoot`、配置脚本和模块脚本。

照片、心愿、奶茶、成就、便签、The Tree of Us、Winter Ribbon 的数据结构、统计、解锁逻辑、音乐引擎与原有样式文件均未修改。

---

## 6. 视觉系统与资源

- **色板**：深松绿 `#152C24 / #1D3B2F / #2A4C3D`、奶油纸 `#F6EEDF / #EFE3CE / #FBF6EC`、酒红 `#7A323C / #5E232D`、暗金 `#C3A164 / #96743F / #E4C88F`、墨色 `#2B2A24`、柔墨 `#6E6455`。
- **字体**：全部复用站点已有字体——自托管 Cormorant Garamond、Songti SC / Noto Serif SC、Kaiti SC、PingFang SC；Canvas 上的金箔压印字也使用 `Cormorant Garamond`（加载完成后会重绘一次确保字形清晰），没有引入外部字体或下载素材。
- **原创 SVG**：五枚齿孔邮票由同一套模板生成；信封、蜡封与裂开两半、金箔徽章、邮戳、松枝与冬青、纸纹与松绿亚麻纹、刮刮乐下的小圣诞树均由 `tools/build_holiday_post_assets.py` 生成。
- **材质手法**：SVG `feTurbulence` 纸纹叠加（低透明度）、多层渐变与内阴影、`drop-shadow` 纸张厚度、细金线与压纹边；金箔使用 Canvas 渐变/拉丝/噪点/微缩防伪字/压印字组合，避免大面积明亮渐变和持续闪烁；刮开后只有一次柔和高光扫过。
- **重新生成素材**：`python3 tools/build_holiday_post_assets.py`（会覆盖 `assets/holiday-post/{stamps,stationery,textures}` 下的同名文件）。

---

## 7. 响应式、无障碍与动效

- **桌面**（≥ 900px）：左侧 244px 导航不变；邮册双页摊开；证书横向明信片；信封居中。
- **窄屏 / 平板**（≤ 860px）：邮册改为单页纵向；证书在容器 ≤ 640px 时改为竖向，票根滚到下方横排，页内翻转文字链隐藏但工具栏按钮保留；刮刮乐保持横向比例（约 2.16:1）并适配为触控尺寸。
- **移动端 390×844（DPR 2、触摸）**：五枚邮戳均可点按；邮册、信封、证书、控件无横向溢出；触屏刮开通过 `touch-action: none` 不带动页面滚动；证书关键文本（含提示标题与说明）逐项核对位于纸面内、无裁切；主按钮高度 ≥ 42–46px。
- **容器查询**：证书排版以 `.hp-cert-wrap` 为容器（`container-type: inline-size`），打印时仍保留容器上下文以维持桌面级清晰版式。
- **键盘与读屏**：
  - 每个邮戳是真实 `<button>`，带描述性 `aria-label`；已收集使用 `aria-disabled="true"` 且仍可聚焦阅读。
  - 刮刮乐是真实 `<button>`，Tab 可聚焦，Enter/Space 自动刮开；未揭示时提示内容 `aria-hidden`，不会提前泄露给读屏；揭示后更新 `aria-label` 与说明文本。
  - 弹层 `role="dialog" aria-modal="true"`、`aria-labelledby` 随阶段切换；打开时聚焦对话框容器，Tab 在弹层内循环，Escape 关闭，关闭后焦点回到打开前元素（通常是导航入口）。
  - 证书翻转后隐藏面设置 `inert` + `aria-hidden`，`aria-pressed` 同步；收集/发券/开信/提示揭示/翻面通过 `aria-live="polite"` 区域播报。
  - 装饰 SVG / 图片与 Canvas 均 `aria-hidden` 或空 `alt`；星图容器提供 `role="img"` 与动态 `aria-label`。
  - 焦点环使用金色 `outline`，状态变化同时有文字（`Seal collected ✓`、`有一封新信`、`STATUS Issued · not yet redeemed`、`Gift hint revealed…`）。
- **减少动效** `prefers-reduced-motion: reduce`：取消翻页与证书入场过渡；邮戳仅保留 160ms 轻微透明度反馈；信封揭晓缩短为约 140ms 后淡入；键盘刮开直接快速淡出金箔（无扫光/星点动画）；触屏指针刮开仍可正常使用，但金箔淡出与提示回弹立即完成。

---

## 8. 验证结果

运行方式（本地需在项目根目录启动静态服务器，例如 `python3 -m http.server 8000 --bind 127.0.0.1`）：

```bash
node tools/holiday_post_test.mjs
# 可选参数： node tools/holiday_post_test.mjs <输出目录> <站点URL>
```

最新结果：**125 / 125 项检查通过**，0 个未捕获异常，0 个非预期 console 错误/警告。报告见 [`screenshots/holiday-post-report.json`](screenshots/holiday-post-report.json)。

覆盖要点：

- **桌面 1440×900（收件人 her）**：真实登录 → 键盘 Enter 打开空邮册 → Escape 关闭并归还焦点；键盘 Enter 收集 Memory（无弹层、无跳转）→ 重复点击不计数；Wish（含无心愿时不显示的切换验证）；Little Ritual；保存 3 / 5 邮册；Keepsake；Melody（确认 `WinterRibbon.getState().status !== 'playing'`）；集齐后导航变为「有一封新信」且不自动打开任何东西；主动进入邮局、查看 5 / 5 邮册、打开未拆信封、捕获拆封中间帧、检查证书正面全部字段与“无占位符/无虚构金额”。
  - **刮刮乐（鼠标真实输入）**：核对金箔 Canvas 尺寸与位置、金币光标、`touch-action:none`、按钮标签/说明、提示内容在未刮开时 `aria-hidden="true"`；用 `Input.dispatchMouseEvent` 真实拖拽两行后，Canvas 清除比例处于部分区间（8%–45%），仍为未揭示，产生碎屑 DOM 与 `sessionStorage` 局部快照，并截图；继续多行拖拽跨过阈值后自动完成，验证提示为 `Little Christmas Tree` / `小圣诞树`、标签与 `aria-disabled`、说明文案切换、金箔隐藏、`scratchRevealed` 写入状态与 `localStorage`、快照被清除、编号与 `issued` 状态不变。
  - 翻转背面核对 `A Little Note`、兑换说明、`No expiration — redeem whenever you're ready.`、`STATUS Issued · not yet redeemed`、编号/签发日；页内与工具栏正反切换、焦点转移、翻回后刮开提示保持；打印媒体截图与 `Page.printToPDF`（正反面各 1 页，正面打印已揭示提示且不打印金箔）；刷新后 5 枚、同一编号与已刮开的提示保留（重新打开证书不再出现金箔 Canvas）。
  - 退出登录换 `his`：入口/挂载点/状态隔离，伪造点击无效；换回 `her` 恢复。配置测试：自定义 `editionName`、兑换说明、有效期、签发日原样渲染，固定提示仍为 `Little Christmas Tree`，不显示已移除的旧通用礼物标题，且不重新生成编号；`enabled:false` 关闭。
- **云端适配器模拟**（独立会话 + 页面内假 Firestore，不接触真实项目）：上线状态、每枚邮戳独立文档、集齐前不建券、开信只写一份含 `scratchRevealed:false` 的 coupon、键盘 Enter 自动刮开并同步 `scratchRevealed:true` 到同一 coupon、云端规范编号胜出并同步到状态/本地/证书且保留已刮开的提示、清空本地后“第二台设备”从云端恢复五枚邮戳、同一券号与已揭示提示（无新金箔）。
- **移动端 390×844（DPR 2、触摸模拟）**：导航入口适配、五枚邮戳可见不溢出；3 / 5 与 5 / 5 邮册单页展开；未拆信封与可点按主按钮；证书竖向排版、横向票根；**通过 `Input.dispatchTouchEvent` 真实触摸刮开**：首轮轻刮只清除局部（6%–45%）且不误触完成、不跳转滚动，随后完成揭示并截图；提示文字不裁切；前后两面所有关键文本位于纸面内、控件高度 ≥ 42px；背面对应按钮与内容正常；减少动效下重新开信快速揭示且编号不变、已揭示提示保持显示。
- **原站点回归**（逐个独立运行，沿用原有测试脚本）：
  - `node tools/winter_ribbon_test.mjs` → 退出码 0（乐谱布局、播放/暂停/续播/跳转/结束/重播、静音/音量、减少动效、移动端、样本阻断下的合成器降级、加载取消等与基线一致）。
  - `node tools/tree_carols_test.mjs` → **23 / 23** 通过（五首原创圣诞配乐、Tree 内进入章节自动播放、**日常功能页全部保持静音且不显示音乐浮条**、离开 Tree 即停止章节曲/暂停主曲、手动进入 Winter Ribbon、静音逻辑、移动端无横向溢出、降级合成器等）。
  - `node tools/tree_verify.mjs` → **23 / 23** 通过（The Tree of Us 七个视图、切换/空状态、移动端导航高度与挂饰触控尺寸等）。
  - 说明：这些测试都会在无头 Chrome 中加载真实页面；并行同时启动多个 Chrome 实例时，原有 `tree_carols_test` / `tree_verify` 出现过资源竞争导致的假失败，逐个运行均通过。`holiday_post_test.mjs` 通过 `Page.bringToFront` 与焦点仿真保证页面计时器正常运行，避免这一环境抖动。

### 8.1 截图与打印文件清单

**桌面 1440×900**

| 文件 | 内容 |
|---|---|
| `desktop-01-passport-0of5.png` | 初始 0 / 5 邮册（空槽位 + 未画完的星图） |
| `desktop-02-memory-discovery.png` | 打开已有照片，右下角的 Memory 邮戳 |
| `desktop-03-memory-stamping.png` | 键盘收集瞬间：压印与印泥反馈（无弹窗） |
| `desktop-04-wish-discovery.png` | 许愿页封面右下角的 Wish 邮戳（导航 `1 / 5`） |
| `desktop-05-ritual-discovery.png` | 奶茶品鉴单底部的 Ritual 邮戳 |
| `desktop-06-passport-3of5.png` | **3 / 5 邮册状态**（三枚邮票、三条星线） |
| `desktop-07-keepsake-discovery.png` | 成就图鉴封面上的 Keepsake 邮戳 |
| `desktop-08-melody-discovery.png` | The Winter Ribbon 乐谱旁的 Melody 邮戳（音乐保持未播放） |
| `desktop-09-complete-nav.png` | 5 / 5 后导航变为「有一封新信」，无自动弹层 |
| `desktop-10-passport-5of5.png` | **5 / 5 完整邮册**（完整五角星 + 完成提示 + 邮局按钮） |
| `desktop-11-envelope.png` | **尚未打开的礼物信封** |
| `desktop-12-envelope-opening.png` | 揭晓中段：蜡封裂开、封舌翻开、信纸升起 |
| `desktop-13-certificate-front-foil.png` | **礼物券正面（未刮开的烫金刮刮乐）** |
| `desktop-14-certificate-scratching.png` | **鼠标刮开中段**：金箔沿轨迹成片剥落，露出部分小树与提示 |
| `desktop-15-certificate-hint-revealed.png` | **刮开后：Little Christmas Tree / 小圣诞树** |
| `desktop-16-certificate-back.png` | **礼物券背面（兑换说明）** |
| `desktop-16b-certificate-after-reload.png` | 刷新后重新开信：编号不变、提示保持已揭示、无新金箔 |
| `desktop-17-print-front.png` / `desktop-18-print-back.png` | 打印媒体截图（只显示当前面；正面为已揭示提示） |
| `desktop-19-sender-view.png` | 赠送人视角（无入口、无邮戳） |
| `desktop-20-custom-back.png` / `desktop-21-custom-front.png` | 自定义副本字段后的正反面（提示固定、编号保持） |
| `gift-certificate-front.pdf` / `gift-certificate-back.pdf` | 实际打印输出：各 1 页横向 PDF |

**移动端 390×844（DPR 2）**

| 文件 | 内容 |
|---|---|
| `mobile-01-wish-discovery.png` | 移动端许愿页与 Wish 邮戳（顶部导航含「节日邮局」） |
| `mobile-02-memory-discovery.png` | 移动端照片详情与 Memory 邮戳 |
| `mobile-03-passport-3of5.png` | 移动端 3 / 5 邮册首屏 |
| `mobile-04-passport-3of5-full.png` | 移动端 3 / 5 邮册完整长图（含星图与同步说明） |
| `mobile-05-keepsake-discovery.png` | 移动端成就页上的 Keepsake 邮戳 |
| `mobile-06-melody-discovery.png` | 移动端 Winter Ribbon 标题区旁的 Melody 邮戳 |
| `mobile-07-passport-5of5-full.png` | 移动端 5 / 5 完整邮册长图 |
| `mobile-08-envelope.png` | 移动端未拆信封 |
| `mobile-09-certificate-front-foil.png` | **移动端礼物券正面：未刮开的金箔卡** |
| `mobile-10-certificate-scratching.png` | **移动端真实触摸刮开中段** |
| `mobile-11-certificate-hint.png` | **移动端刮开后：Little Christmas Tree / 小圣诞树** |
| `mobile-12-certificate-back.png` | **移动端礼物券背面** |

#### 关键画面预览

![3 / 5 邮册](screenshots/desktop-06-passport-3of5.png)

![5 / 5 邮册](screenshots/desktop-10-passport-5of5.png)

![未打开的信封](screenshots/desktop-11-envelope.png)

![礼物券正面：未刮开的烫金刮刮乐](screenshots/desktop-13-certificate-front-foil.png)

![礼物券正面：刮开后的小圣诞树提示](screenshots/desktop-15-certificate-hint-revealed.png)

![礼物券背面](screenshots/desktop-16-certificate-back.png)

![移动端礼物券正面：未刮开](screenshots/mobile-09-certificate-front-foil.png)

![移动端礼物券触屏刮开中](screenshots/mobile-10-certificate-scratching.png)

![移动端刮开后的提示](screenshots/mobile-11-certificate-hint.png)

![移动端礼物券背面](screenshots/mobile-12-certificate-back.png)

---

## 9. 已知边界与后续可选项

- **线上 Firestore 规则**：真实云端写入未在生产项目上执行；若规则拒绝新集合，功能自动降级为单设备并如实提示。跨设备生效前请确认规则允许 `holiday_post/...`。
- **部分刮开的持久化**：只有刮开达到阈值（约 45%）后才把 `scratchRevealed: true` 写入 coupon 并跨刷新/跨设备保留；刮到一半的 Canvas 快照保存在 `sessionStorage`（同一标签页刷新/重开可继续，关闭整个浏览器会话后未完成的刮痕不保留，下次重新铺金箔）。这是为了不把大体积图片写进 Firestore 文档。
- **兑换状态**：没有实现「标记已兑换」按钮或核销流程，因为当前没有可靠的线下确认机制；`redeemed` 仅作为预留状态如实显示。
- **打印**：`Print / Save as PDF` 只打印当前显示的一面；需要双面纸质券时请分别切到正反面各打印一次。已验证的是已刮开状态下的正面 PDF；未刮开的金箔 Canvas 也会随当前面一起打印（打印预览中可见）。
- **礼物暗示**：固定为 `Little Christmas Tree / 小圣诞树`，不读取旧版 `giftTitle` / `giftDescription` 配置（这两个字段已从配置中移除）；如需更换提示语，修改 `assets/holiday-post/holiday-stamps.js` 里的 `GIFT_HINT` 与 `stationery/hint-tree.svg` 即可。
- **身份安全**：沿用站点原有的前端密码登录；如果未来需要真正的双人账户安全，应升级整个站点的认证层，而不是只为本彩蛋添加伪安全措施。
