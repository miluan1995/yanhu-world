# 银杏 (Ginkgo biloba, 行道树/公园, 实生雄株) · `ve.yinxing`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / 4636663 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.yinxing 槽 (公园组团, mature, 近景 ≤38 m); lab: trees6lab.html?sp=yinxing |
| 面数 hi / lo | 11516 / 6 |
| draws | 每树种池 3 (近景树皮 1 + 近景叶 1 + 替身 1); lab 整帧 8–9 (含地面/路/水 + 阴影 pass) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"young": {"dbh": 0.11, "clear_stem": 2.2, "height": 6.5, "crown": 2.8}, "mature": {"dbh": 0.36, "clear_stem": 2.8, "height": 13, "crown": 8.0}} |
| 尺寸来源 | RESEARCH.md (ws:work/veg-trees6/RESEARCH.md) 规格表, 多为【估】; 实测 bbox (node probe) young 2.80×6.36×2.68 m, mature 8.11×13.77×10.08 m |
| 变体 | young, mature, summer, autumn |
| 研究 | ws:work/veg-trees6/RESEARCH.md |
| 报告 | ws:work/veg-trees6/REPORT.md |
| 下一步 | 用户审片后: 选定场景 (雪松→烈士陵园/机关前庭, 垂柳→禹都湖/涑水河岸, 银杏→西高速口/人民北路) 接入池 (flag); 补 L1 中景与更好的远景替身 |

## 源文件
- `app/src/modules/trees6.js` — TREES6, TREES6_INFO, trees6Geo, yinxing, atlasYinxing, leafMat6, bakeMat6, barkBake6, barkMat6, trees6Far, TREES6_FAR_GAIN, TREES6_WIND, trees6Tree
- `app/src/modules/species.js` — SPECIES.yinxing, speciesTree
- `app/src/modules/fartree.js` — bakeImpostor (N.barkBakeMat opt-in), ditherNear, ditherFar
- `app/src/modules/fatong.js` — CROWN_LIGHT, MIP_ALPHA
- `app/src/trees6lab.js` — lookdev bench
- `app/trees6lab.html` — lookdev page
- `tools/shots/_trees6_shots.mjs` — lab shots

## 纹理
- (运行时 canvas) atlasYinxing 银杏短枝簇 2×2: 小枝 + 2–3 个短枝, 每枝 4–7 片扇形叶 (长柄, 部分顶端缺刻, 放射叶脉) · slot crown card atlas · [512, 512] · 0 B · 许可 own-procedural
- (GLSL) 灰褐纵裂 树皮噪声 · slot bark · — · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: young/mature n10 (summer+autumn), s30, s120, a70 (noon); mature autumn bk (dusk)
- 最新运行: local SwiftShader 2026-12-15 (ws:work/veg-trees6/shots/stats.json), GL 0 / JS 0
- 图: ws:work/veg-trees6/veg_trees6.jpg

## 真实规格/参照
- 运城西高速口银杏大道 (运城晚报 2026-11-04); 禹都公园银杏园; 人民北路; 2024 运城园林招标 银杏 胸径 10 cm 冠幅 2.5–3 m 实生雄株 178 株 (ccgp) — ws:work/veg-trees6/RESEARCH.md §3
- 《中国植物志》: 幼年及壮年树冠圆锥形, 老则广卵形; 枝近轮生, 斜上伸展; 短枝上 3–8 叶簇生; 秋季变黄
- young H6.5【估】; mature H13 W8 clear 2.8 DBH 35【估】 (阜宁 92 a: 11 m / 冠 8.1 m)

## 已知缺口
- 未接入场景 (lab only)
- 骨架仍偏规则 ("鱼骨"感), 成年冠近看略稀
- 成年树高实测 13.8 m (目标 13【估】)
- 秋景无落叶/地面黄叶
- 无风
- 未在真 GPU 上复核

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | 4636663 | veg-trees6: 程序化银杏 young/mature × summer/autumn; 运行时图集 0 B; 3 draws/池; lab only · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
