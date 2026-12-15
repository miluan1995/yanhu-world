# 雪松 (Cedrus deodara, 广场/机关前庭/陵园常绿) · `ve.xuesong`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-trees6 / 4636663 |
| 开关 | lab only: trees6lab.html?sp=xuesong&age=young|mature&cam=n10|s30|s120|a70|bk&t=noon|dusk (未接入场景; 不使用 ve.pv2_* AI 卡片树) |
| 面数 hi / lo | 11418 / 6 |
| draws | 每树种池 3 (近景树皮 1 + 近景叶 1 + 替身 1); lab 整帧 8–9 (含地面/路/水 + 阴影 pass) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"young": {"dbh": 0.11, "skirt": 0.5, "height": 5.5, "crown": 3.0}, "mature": {"dbh": 0.45, "skirt": 1.2, "height": 15, "crown": 9.0}} |
| 尺寸来源 | RESEARCH.md (ws:work/veg-trees6/RESEARCH.md) 规格表, 多为【估】; 实测 bbox (node probe) young 3.42×5.48×3.45 m, mature 9.14×14.97×9.50 m |
| 变体 | young, mature |
| 研究 | ws:work/veg-trees6/RESEARCH.md |
| 报告 | ws:work/veg-trees6/REPORT.md |
| 下一步 | 用户审片后: 选定场景 (雪松→烈士陵园/机关前庭, 垂柳→禹都湖/涑水河岸, 银杏→西高速口/人民北路) 接入池 (flag); 补 L1 中景与更好的远景替身 |

## 源文件
- `app/src/modules/trees6.js` — TREES6, TREES6_INFO, trees6Geo, xuesong, atlasXuesong, leafMat6, bakeMat6, barkBake6, barkMat6, trees6Far, TREES6_FAR_GAIN, TREES6_WIND, trees6Tree
- `app/src/modules/species.js` — SPECIES.xuesong, speciesTree
- `app/src/modules/fartree.js` — bakeImpostor (N.barkBakeMat opt-in), ditherNear, ditherFar
- `app/src/modules/fatong.js` — CROWN_LIGHT, MIP_ALPHA
- `app/src/trees6lab.js` — lookdev bench
- `app/trees6lab.html` — lookdev page
- `tools/shots/_trees6_shots.mjs` — lab shots

## 纹理
- (运行时 canvas) atlasXuesong 雪松针叶 2×2: 平展喷枝板(俯视, 针束团 ≥50% 不透明) ×2 + 下垂小枝(侧视) ×2 · slot crown card atlas · [512, 512] · 0 B · 许可 own-procedural
- (GLSL) 深灰细鳞片 树皮噪声 · slot bark · — · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: young/mature n10, s30, s120, a70 (noon); mature n10 + bk (dusk)
- 最新运行: local SwiftShader 2026-12-15 (ws:work/veg-trees6/shots/stats.json), GL 0 / JS 0
- 图: ws:work/veg-trees6/veg_trees6.jpg

## 真实规格/参照
- 运城行道树调查 2017 (高志英等, 16 种中唯一常绿为雪松); 东高速口绿化含雪松 (中华商报 2022-08-25) — ws:work/veg-trees6/RESEARCH.md §0–1
- "枝平展、微斜展或微下垂 … 小枝常下垂", "树冠尖塔形，大枝平展" (南京大学 / 云南大学 植物介绍)
- 新植 "疏除树干 50 厘米以下所有主枝" (湖南省林业局) → young 枝下高 0.5 m; 绛县苗圃 3–5 / 6–12 m, 冠幅 2–8 m
- mature H15 W9 枝下高 1.2 m DBH 45 cm【估】 (南京中山陵 50 a: 18 m / 93 cm, 运城更干冷)

## 已知缺口
- 未接入场景 (lab only)
- 成年树近看仍偏"云杉/冷杉"感: 层次可读但冠形偏规则锥形, 缺雪松老树宽平、层间大空隙的"塔"感
- 点头主梢在远景/替身中不可见
- 无风
- 阴影用同一几何 (无简化投影体)
- 未在真 GPU 上复核

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | 4636663 | veg-trees6: 程序化雪松 young/mature; 运行时图集 0 B; 3 draws/池; lab only |
