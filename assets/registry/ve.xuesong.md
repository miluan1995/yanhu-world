# 雪松 (Cedrus deodara, 广场/机关前庭/陵园常绿) · `ve.xuesong`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / 9c6f603 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.xuesong 槽 (公园组团, mature, 近景 ≤38 m); ?v2cedar=1 = v2 灰蓝绿 (aba1a94); ?veg2=0 = 备份; lab: trees6lab.html?sp=xuesong |
| 面数 hi / lo | 11614 / 6 |
| draws | 每树种池 3 (近景树皮 1 + 近景叶 1 + 替身 1); lab 整帧 8–9 (含地面/路/水 + 阴影 pass) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"young": {"dbh": 0.11, "skirt": 0.5, "height": 5.5, "crown": 3.0}, "mature": {"dbh": 0.45, "skirt": 2.2, "height": 15, "crown": 9.2}} |
| 尺寸来源 | RESEARCH.md (ws:work/veg-trees6/RESEARCH.md) 规格表, 多为【估】; 实测 bbox (node probe) young 3.42×5.48×3.45 m, mature v2 11.78×15.01×11.82 m (98% 冠径 10.4 m) |
| 变体 | young, mature |
| 研究 | ws:work/veg-trees6/RESEARCH.md |
| 报告 | ws:work/veg-trees6/REPORT.md |
| 下一步 | 用户审片后: 接入烈士陵园/机关前庭 (flag); 如需更修长的喜马拉雅雪松感可再减层宽/增层数; 补 L1 中景 |

## 源文件
- `app/src/modules/trees6.js` — TREES6, TREES6_INFO, trees6Geo, xuesong, xuesongShelf, atlasXuesong, leafMat6, bakeMat6, barkBake6, barkMat6, trees6Far, TREES6_FAR_GAIN, TREES6_WIND, trees6Tree, TREES6_FAR
- `app/src/modules/species.js` — SPECIES.xuesong, speciesTree
- `app/src/modules/fartree.js` — bakeImpostor (N.barkBakeMat / N.coverageMips opt-in), coverageMips, ditherNear, ditherFar
- `app/src/modules/fatong.js` — CROWN_LIGHT, MIP_ALPHA
- `app/src/trees6lab.js` — lookdev bench
- `app/trees6lab.html` — lookdev page
- `tools/shots/_trees6_shots.mjs` — lab shots
- `app/src/modules/vegflags.js` — CEDAR_V3

## 纹理
- (运行时 canvas) atlasXuesong 雪松针叶 2×2: 平展喷枝板(俯视, 针束团 ≥50% 不透明) ×2 + 下垂小枝(侧视) ×2 · slot crown card atlas · [512, 512] · 0 B · 许可 own-procedural
- (GLSL) 深灰细鳞片 树皮噪声 · slot bark · — · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: v3: mature n10, d45, s120 (noon) 对比 ?v2cedar=1; 公园 n0park (Colab T4, vi_20261217d)
- 最新运行: local SwiftShader 2026-12-17 (ws:work/veg-integrate/lab_park/), GL 0 / JS 0; lab n10 冠层均值色相 162° → 128°, s120 134° → 104°
- 图: ws:work/veg-integrate/lab_park/lab_park_mont.jpg; ws:work/veg-integrate/cmp_park_gpu4.jpg

## 真实规格/参照
- 运城行道树调查 2017 (高志英等, 16 种中唯一常绿为雪松); 东高速口绿化含雪松 (中华商报 2022-08-25) — ws:work/veg-trees6/RESEARCH.md §0–1
- "枝平展、微斜展或微下垂 … 小枝常下垂", "树冠尖塔形，大枝平展" (南京大学 / 云南大学 植物介绍)
- 新植 "疏除树干 50 厘米以下所有主枝" (湖南省林业局) → young 枝下高 0.5 m; 绛县苗圃 3–5 / 6–12 m, 冠幅 2–8 m
- mature H15 W9 枝下高 1.2 m DBH 45 cm【估】 (南京中山陵 50 a: 18 m / 93 cm, 运城更干冷)

## 已知缺口
- 已接入公园 pv2 雪松槽 (veg-integrate); 烈士陵园/机关前庭未接
- 120 m 低机位侧看层台条带感很强 (近景树在同机位同样如此, 替身与近景一致), 像黎巴嫩雪松多于修长的喜马拉雅雪松
- 远景替身比近景略偏绿少蓝 (s120 冠层均值 B 38 vs 47)
- 幼树远景替身因 coverage mips 有轻微变化 (0.4% 像素, 略暗)
- 无风
- 阴影用同一几何 (无简化投影体)
- v3 调色只在 lab (SwiftShader) 与一张 T4 n0park 上核对

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | 4636663 | veg-trees6: 程序化雪松 young/mature; 运行时图集 0 B; 3 draws/池; lab only |
| v2 | 2026-12-15 | d034cb2 | veg-trees6 fix: mature 老雪松层台形 (宽平不对称层+层间空隙, 低层枝端下垂, 顶部小层+点头主梢, 柔和灰蓝绿), 11,614 tris; 远景 coverage mips + 增益 [0.80, 0.68] (实测 s120 远/近); young 不变 · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
| v3 | 2026-12-17 | 9c6f603 | veg-integrate 公园调色: n0park 里雪松偏蓝 → mature 色板从 ~164° 灰蓝绿转到 ~135° 灰绿 (明度/饱和度不变, 外缘新梢偏黄绿), 针叶图集去蓝偏; 几何/面数/draws 不变; ?v2cedar=1 = v2 |
