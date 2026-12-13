# 实施计划（依赖顺序）

## 阶段
1. **主树资产**：tree-back/middle/front、trunk、star、lights（6 个 SVG）
2. **挂饰框**：glass-bauble / oval-locket / star-frame / polaroid / wish-tag（5 个）
3. **主树场景**：stage 布局 + 挂饰层 + 章节索引
4. **Memory Canopy**：枝条近景 + 5 种挂饰
5. **Keepsake Cabinet**：陈列柜 + 6 类
6. **Wish Ribbons**：垂坠吊牌
7. **Tea Hearth / Letter Nook**：树下小场景
8. **回归**：七页 / 三档 / 24 项

## 每阶段的验收
- 截图（1440 / 768 / 390）
- 自评分（构图/插画/统一/细节/动效/响应）
- < 8 分必须列出原因与下一步

## 风险
- 树三层 SVG 文件体积 → 分文件、按需加载
- 挂饰与树枝对位 → 钩位坐标表（见 ASSET_DESIGN_SPEC）
- 移动端 → 独立构图，不缩放桌面树
- 回归 → 每阶段跑 24/24，失败先回滚该阶段

## 现状基线
- 成就图鉴 8.0（已接入）
- 许愿 7.7 / 奶茶 7.65 / 圣诞（旧版）7.7
- 本轮起以树为核心重做圣诞页
