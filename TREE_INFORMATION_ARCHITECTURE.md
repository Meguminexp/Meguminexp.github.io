# 树的信息架构

## 分区与命中区
| 区域 | 视觉对象 | 点击进入 | 数据 |
|---|---|---|---|
| 树顶 | 星形灯饰 | 回到顶部 / 主树 | — |
| 树冠 上 1/3 | 4–6 个照片挂饰 | Memory Canopy | photosData 最新 6 |
| 中层 1/3 | 4–6 枚纪念章 | Keepsake Cabinet | achievements 抽 6 |
| 下层 1/3 | 5–7 张吊牌/丝带 | Wish Ribbons | wishes 抽 7 |
| 树干 | 金色时间纹 | 无（纯装饰） | 有真实日期才显示 |
| 树下 | 茶桌+杯+信+礼盒 | Tea Hearth / Letter Nook | milktea / messages |

## 主树页结构（单屏为主）
```
<header>  极简：Love Diary / 返回 / 季节
<section class=stage>   左：标题+四章索引+提示；右：整棵树（含挂饰层）
<footer>  Follow the lights ↓
```
桌面：树占视口 ≥ 55%，左侧文字列 ≤ 360px。
移动：树在上（全宽、高度 ≤ 62vh），章节列表在下，点击后进入章节。

## 章节场景（独立构图，非浮层）
1. Memory Canopy — 枝条近景 + 5 种挂饰
2. Keepsake Cabinet — 深绿陈列柜
3. Wish Ribbons — 垂坠丝带廊
4. Tea Hearth — 树下茶桌近景
5. Letter Nook — 半开信封 + 蜡封

每章：标题 / 主体场景 / 返回主树 / 进入原功能页。

## 状态
- 悬停：挂饰亮度 +18%，吊绳反光，右侧浮出章节名（非弹窗）
- 选中：该挂饰轻微下沉 2px，其余降亮 25%
- 键盘：Tab 依次聚焦挂饰，焦点环 2px `#E9BF7A`
