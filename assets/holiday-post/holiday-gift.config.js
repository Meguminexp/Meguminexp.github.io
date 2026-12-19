/**
 * The Little Holiday Post — 私人礼物配置
 * ---------------------------------------------------------------------------
 * 这是唯一需要改动的地方。修改后刷新网页即可生效；不要改动下面的键名。
 *
 * 礼物提示是固定的「Little Christmas Tree / 小圣诞树」，以刮刮乐形式藏在
 * 礼物券正面的烫金箔下面，不需要在此配置。
 *
 * 收件人 / 赠送人
 *   recipientId   'her'（狗狗雅）或 'his'（羊羊金）——必须与登录身份一致。
 *                 只有这个身份登录后才会看到邮戳、邮册和礼物信；
 *                 另一位登录时整个彩蛋不会出现。
 *   recipientName / senderName  券面和信封上显示的名字。
 *
 * 兑换说明（留空则使用自然的通用表达，不会编造金额、折扣或条件）
 *   redemptionInstructions 如何兑换（例如 "Tell me a date and I'll arrange everything."）
 *   expiryText             有效期，原样显示；留空 = 永不过期
 *   issueDate              签发日期，原样显示；留空 = 首次打开信件的日期
 *   editionName            证书名称（显示在礼物券上方）
 *
 * 持久化说明
 *   目标收件人的进度保存在 Firestore：holiday_post/{recipientId}/stamps/{stampId}
 *   与 holiday_post/{recipientId}/coupons/winter-gift（复用网站已有的 Firebase 项目）。
 *   同时保留一份 localStorage 备份；若 Firestore 暂时不可用，进度仍保存在当前设备，
 *   并在邮册底部如实标明。详见 docs/holiday-post/README.md。
 */
window.HOLIDAY_GIFT_CONFIG = {
  enabled: true,

  recipientId: 'her',
  recipientName: '狗狗雅',
  senderName: '羊羊金',

  editionName: 'The Winter Gift Certificate',

  redemptionInstructions: '',
  expiryText: '',
  issueDate: ''
};
