# 垂柳 (Salix babylonica, 水岸/公园, 旧行道树) · `ve.chuiliu`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / d034cb2 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.chuiliu 槽 (公园 + 盐湖东岸 ≤12, mature, 近景 ≤38 m); lab: trees6lab.html?sp=chuiliu |
| 面数 hi / lo | 14444 / 6 |
| draws | 每树种池 3 (近景树皮 1 + 近景叶 1 + 替身 1); lab 整帧 8–9 (含地面/路/水 + 阴影 pass) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"young": {"dbh": 0.13, "branch_point": 2.2, "height": 5.5, "crown": 4.0, "curtain_bottom": 1.0}, "mature": {"dbh": 0.45, "branch_point": 2.3, "height": 11, "crown": 11, "curtain_bottom": 0.5}} |
| 尺寸来源 | RESEARCH.md (ws:work/veg-trees6/RESEARCH.md) 规格表, 多为【估】; 实测 bbox (node probe) young 4.01×5.35×3.76 m, mature v2 11.17×11.03×11.95 m |
| 变体 | young, mature, summer, autumn |
| 研究 | ws:work/veg-trees6/RESEARCH.md |
| 报告 | ws:work/veg-trees6/REPORT.md |
| 下一步 | 用户审片后: 接入禹都湖/涑水河岸 (flag); 秋季替身复测; 补 L1 中景 |

## 源文件
- `app/src/modules/trees6.js` — TREES6, TREES6_INFO, trees6Geo, chuiliu, atlasChuiliu, leafMat6, bakeMat6, barkBake6, barkMat6, trees6Far, TREES6_FAR_GAIN, TREES6_WIND, trees6Tree, TREES6_FAR
- `app/src/modules/species.js` — SPECIES.chuiliu, speciesTree
- `app/src/modules/fartree.js` — bakeImpostor (N.barkBakeMat / N.coverageMips opt-in), coverageMips, ditherNear, ditherFar
- `app/src/modules/fatong.js` — CROWN_LIGHT, MIP_ALPHA
- `app/src/trees6lab.js` — lookdev bench
- `app/trees6lab.html` — lookdev page
- `tools/shots/_trees6_shots.mjs` — lab shots

## 纹理
- (运行时 canvas) atlasChuiliu 垂柳 4 条竖条 (128×512): 下垂细枝 + 互生狭披针叶 (向枝梢渐小) · slot crown card atlas · [512, 512] · 0 B · 许可 own-procedural
- (GLSL) 灰黑深纵裂 树皮噪声 · slot bark · — · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: v2: mature n10, s30 (含 54–66 m dither), s120, a70 (noon)
- 最新运行: local SwiftShader 2026-12-15 (ws:work/veg-trees6/shots_fix/stats.json), GL 0 / JS 0; s120 远/全近 (?ftnear=300) 冠层均值 RGB 84/95/54 vs 79/90/51
- 图: ws:work/veg-trees6/veg_trees6_fix_cmp.jpg (before 1796d5b vs after)

## 真实规格/参照
- 盐湖堤埝/涑水河/禹都湖 垂柳 (山西日报 2025-04-06, 运城新闻网 2022-06-14, 运城文明网 2025-10-31); 凤凰路/红旗街/文明街 行道树 (2017 调查); 1975 主次干道植垂柳 (城乡建设志) — ws:work/veg-trees6/RESEARCH.md §2
- 《中国植物志》20(2): 高 12–18 m, 树冠开展而疏散, 枝细下垂, 叶狭披针形 9–16 × 0.5–1.5 cm
- young H5.5 W4 分枝点 2.2【估】 (参照 2024 金枝柳招标 胸径 15/分枝点 3 m/冠 3 m); mature H11 W11【估】

## 已知缺口
- 未接入场景 (lab only)
- 近看大枝在冠顶呈数个"帐篷"
- 远景替身顶部仍略圆、色相比近景略灰; 航拍时近景与替身都呈"风车"状 (柳丝竖直, 俯视看不到)
- 远景增益 [0.42, 0.40] 偏离其他树种 (帘状渐变/crown light 抵消), 只对此 lab 光照实测
- 柳丝摆动仅近景 (替身/阴影不摆)
- 叶带纹理按长度拉伸 (>2.4 m 的丝叶片变长)
- 成年树 14.4k tris 接近 15k 上限
- 秋季替身未复测
- 未在真 GPU 上复核

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | 4636663 | veg-trees6: 程序化垂柳 young/mature × summer/autumn; 运行时图集 0 B; 3 draws/池; lab only |
| v2 | 2026-12-15 | d034cb2 | veg-trees6 fix: 专用远景替身 (coverage mips + 帘状法线 + mip bias + 下暗上亮, 增益实测) 保留垂帘轮廓; 成年树高 9.6→11.0 m, 14,444 tris · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
