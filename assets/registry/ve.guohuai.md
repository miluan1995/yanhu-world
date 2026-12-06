# 国槐(行道树) · `ve.guohuai`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-tree-1 / f148993 |
| 开关 | ?tree2=1 (&lookdev=tree&ldcam=2m|15m|80m|back) |
| 面数 hi / lo | 672 / ? |
| draws | 2 |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"dbh": 0.15, "clear_stem": 2.8, "crown": 3.0} |
| 变体 | young_dbh15, mature |
| 研究 | ws:work/det-tree-1/RESEARCH.md |
| 报告 | ws:work/det-tree-1/REPORT.md |
| 下一步 | R3b: 叶卡 alphaTest/A2C + 密度 ×2–3 (≤300 叶 tris) + 冠幅收至 ≤3.2 m → 重拍 4 镜头; 骨架 R2 可采纳 |

## 源文件
- `app/src/modules/kitv.js` — kitTrees
- `app/src/modules/vegetation.js` — treeTrunk, leafCrownLobed
- `app/src/modules/grass.js` — coverageTexture
- `app/src/modules/tree2.js` — tree2Skeleton, sprigAtlas, sprigCrown
- `app/src/modules/treelook.js` — lookdev rig

## 纹理
- — · slot M2 crown cards + bark · — · 0 B · 许可 【待确认】
- (运行时 canvas) tree2.js sprigAtlas · slot sprig · [256, 128] · 175104 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_tree_2m_noon, lookdev_tree_15m_noon, lookdev_tree_80m_noon, lookdev_tree_back_noon
- 最新运行: R3 47656791415 (before 47656480958, R2 47656625710) — gate L22 23:00: R1 PASS, R2 PASS, R3 FIX
- 图: ws:work/det-tree-1/cmp/sbs_15m.jpg (+ sbs_2m/sbs_80m/sbs_back.jpg; before|R2|R3)

## 真实规格/参照
- 运城园林绿化服务中心 2024 补栽采购(ccgp 2024-11-27): 国槐 胸径15cm 分枝点2.8m 冠幅3m
- 跨湖大道 2700 株国槐 (运城晚报 2023-04, 转载)
- 运城学院学报 2011 摘要: main street trees Sophora japonica, Platanus orientalis, Ligustrum lucidum…
- 运城 2024 行道树补栽规格 (胸径 15 cm, 分枝点 2.8 m, 冠幅 3 m)

## 已知缺口
- R3 叶卡矩形未裁切 (暗蓝方块, alphaTest/coverage) — gate FIX
- R3 冠层过稀 leafCov 0.142 (目标 ≥0.35), 15 m 看似落叶
- 冠幅 ≈4 m > 规格 3 m (卡片外伸)
- 仰视叶片近黑
- R4 着色+风 未开始
- lo/impostor LOD 未做
- kit-1 标记 partial: 仅部分场景实现

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: partial; impl = main 现有代码 |
| v2 | 2026-12-06 | e4fa925 | kit-2: 国槐 运城2024补栽规格 (胸径15cm/分枝点2.8m/冠幅3m, 308 tris) 每 6 m; e4fa925 叶卡 coverage mips 修灰边 |
| v3 | 2026-12-06 | c19f88d+c271da6+f148993 | det-tree R1 lookdev 台 + R2 骨架 376 木 tris + R3 自绘复叶 atlas 256×128 (174 763 B w/ mips) 296 叶 tris = 672; gate 23:00 R1/R2 PASS, R3 FIX (卡片未裁切/过稀/冠宽) |
