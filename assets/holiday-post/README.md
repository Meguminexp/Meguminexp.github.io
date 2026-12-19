# assets/holiday-post

The Little Holiday Post｜节日小邮局 — 独立的隐藏圣诞新年礼物彩蛋资源与模块。

## Files

| File | Purpose |
|---|---|
| `holiday-gift.config.js` | **唯一需要编辑的配置文件**（收件人/赠送人、证书名、兑换说明、有效期、签发日）。在模块之前以经典脚本加载，定义 `window.HOLIDAY_GIFT_CONFIG`。 |
| `holiday-stamps.js` | ES module：五枚邮戳 `HOLIDAY_STAMPS`（含 `zh` 中文名）、`STAMP_IDS`、`STAMP_MAP`、`STAMP_TOTAL`，以及固定的 `GIFT_HINT`（`小圣诞树` / `Little Christmas Tree`）。 |
| `holiday-post.js` | ES module：身份隔离、Firestore + localStorage 持久化、五处轻机关发现、邮戳收集、节日邮册、信封揭晓、礼物券翻转、**Canvas 烫金刮刮乐**、打印与无障碍。 |
| `holiday-post.css` | 全部 `.hp-` / `#hp` / `#holidayPostRoot` 样式：光身邮戳、翻照片/翻纸签、杯垫、齿孔露边、邮册、信封、证书、刮刮乐、容器查询、减少动效与打印规则。 |
| `stamps/*.svg` | 五枚原创齿孔邮戳（240×300）：`memory`、`wish`、`ritual`、`keepsake`、`melody`。 |
| `stationery/*.svg` | 信封（正背面/封舌/内衬）、蜡封与裂开两半、金箔徽章、冬日邮戳、松枝与冬青、刮开后的小圣诞树 `hint-tree.svg`。 |
| `textures/*.svg` | 可平铺纸纹 `paper-grain.svg`、松绿亚麻纹 `pine-linen.svg`。 |

## 五处轻机关（不改原数据/原逻辑）

- **Memory（记忆）**：只对标题包含「互相的礼物」的照片生效；多张时只取最早一张。照片右下角露出翘起的相纸角，点击/键盘只翻照片本身到背面纸面，右侧信息保持不动；背面只有一枚 `A Little Memory` 光身邮戳，点击收集。
- **Wish（心愿）**：许愿页温室明信片左下 `WISH CONSERVATORY · 种子与压花` 标签是可翻纸签（带微翘折角）；点击翻到小纸背，只显示 `A Little Wish` 邮戳。仅当至少有一条心愿时可翻；无心愿时标签保留但禁用。
- **Ritual（日常）**：奶茶品鉴单弹窗底部边缘压着一枚圆形杯垫，只露一小段弧边；点击弧边抽出后，杯垫正面只有 `A Little Ritual` 邮戳。不改品鉴单行与删除按钮。
- **Keepsake（珍藏）**：成就图鉴封面画框右上角背后只露出一小截齿孔邮票边；点击抽出后只有 `A Little Treasure` 邮戳，不盖封面插画。
- **Melody（旋律）**：The Winter Ribbon 音乐页「曲目册」右上纸页间夹着一小截齿孔邮票边；点击抽出后只有 `A Little Melody` 邮戳。

收集规则：每枚邮戳只计一次；只有配置的收件人身份可见/可收集；无自动弹窗、无自动跳转、无自动声音；已收集保留 `is-collected` 与 `aria-disabled="true"`。

## Scratch-off hint（固定，无需配置）

礼物券正面是一张由 Canvas 现场绘制的香槟金烫金箔：金属底光、拉丝、颗粒噪点、微缩防伪底纹、压印边框与星点、中央压印 `刮开看看` / `SCRATCH TO REVEAL`、底部极小 `THE LITTLE HOLIDAY POST`。金箔下面预先画好 `stationery/hint-tree.svg` 小树与 `小圣诞树` / `Little Christmas Tree`。

指针/触摸拖动沿轨迹擦除金箔并掉落碎屑，清除约 45% 自动完成揭示；键盘/辅助技术按 Enter/Space 触发自动锯齿刮开；减少动效下直接快速淡出。部分刮开的 Canvas 快照保存在 `sessionStorage`，完成后删除；`scratchRevealed: true` 合并写回同一张 coupon（不重发券）。

## Persistence at a glance

```text
Firestore:
  holiday_post/{recipientId}/stamps/{stampId}
    { stampId, recipientId, collectedAt, collectedAtMs }
  holiday_post/{recipientId}/coupons/winter-gift
    { couponId, referenceNumber, recipientId, issuedAt, status, scratchRevealed }

localStorage:
  love_diary_holiday_post_v1:{recipientId}
    { stamps: { [stampId]: ms }, coupon, updatedAt }

sessionStorage (partial scratch only):
  love_diary_holiday_post_scratch_v1:{recipientId}
    { couponId, dataUrl }
```

- 仅 `HOLIDAY_GIFT_CONFIG.recipientId`（默认 `'her'`）可见五枚邮戳、邮册与礼物信；赠送人/其他人无入口无数据。
- 默认证书名 `冬日礼物券`；默认兑换说明 `准备好领取礼物时，把这张券交给{赠送人}。`；默认有效期 `长期有效，准备好了随时兑换。`；默认签发日期按中文年月日显示，配置 `issueDate` 时原样显示。
- 券状态保持 `issued`；查看、翻转、打印、刮开都不会变成 `redeemed`。

## Generate / regenerate artwork

```bash
python3 tools/build_holiday_post_assets.py
```

素材全部为原创 SVG/Canvas 绘制，无第三方下载图片。完整说明、验证与截图见 `docs/holiday-post/README.md`。
