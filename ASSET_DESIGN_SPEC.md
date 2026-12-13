# 素材规范

## 目录（已建）
`assets/tree-of-us/{environment,tree,ornaments,decorations,memories,tea,letters,materials}`

## 尺寸与格式
| 类别 | viewBox | 格式 | 上限 |
|---|---|---|---|
| 背景/雪 | 1440×900 | webp | 180KB |
| 树层（后/中/前） | 720×1040 | svg | 60KB/层 |
| 树干+根 | 720×1040 | svg | 40KB |
| 树顶星 | 200×200 | svg | 12KB |
| 灯串/灯泡 | 720×1040 / 24×24 | svg | 20KB |
| 挂饰框 | 120–240 宽 | svg | 8KB/个 |
| 丝带/蝴蝶结 | 160×260 | svg | 10KB |
| 茶具/信/礼盒 | 200–320 | svg | 12KB |

## 每条挂饰必须分层
```
frame.svg（框+吊环+吊绳）
  ← HTML 照片层（object-fit:cover，可点击）
  ← 高光层（玻璃球才需要）
  ← 阴影（落在树叶上）
```

## 树的三层结构
- `tree-back` z:1（最暗，opacity .85）
- `tree-middle` z:3
- `tree-front` z:7（遮住部分挂饰下缘，制造前后关系）
- 挂饰 z:4–6（夹在中层与前层之间）
- 灯串 z:8（最前，形成光晕）

## 规则
- 不把照片烘焙进 SVG/背景图
- 不生成带文字的大图；文字全部 HTML
- 同一材质不得复用同一条 `<path>` 描边样式
- 每个挂饰必须有 hook 点与树枝的视觉连接（吊绳末端落在枝缘）
