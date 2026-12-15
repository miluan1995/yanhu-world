# 大叶女贞(常绿乔木) · `ve.nvzhen_tree`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-kit-1 / b1b4fab |
| 开关 | lab only: specieslab.html?sp=nvzhen&ft=1 (未接入场景, 默认关) |
| 面数 hi / lo | ? / 6 |
| draws | lab 6 → 8 (近景) / 4 (远景) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"dbh": 0.1, "clear_stem": 2.2, "crown": 3.0, "height": 5.4} |
| 变体 | single, multi_stem |
| 研究 | ws:work/veg-kit-2/RESEARCH.md |
| 报告 | ws:work/veg-kit-2/REPORT.md |
| 下一步 | 用户确认后接入魏风街等路段或 pv2 槽位 (flag) |

## 源文件
- `app/src/modules/species.js` — SPECIES.nvzhen, speciesTree, ellipticCard
- `app/src/modules/fartree.js` — bakeImpostor, ditherNear, ditherFar
- `app/src/specieslab.js` — lookdev bench

## 纹理
- (运行时 canvas) ellipticCard 128² · slot crown card · [128, 128] · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: specieslab n10, s30, s120, a70
- 最新运行: local SwiftShader 2026-12-14
- 图: ws:work/veg-kit-2/veg_kit2_old_vs_new.jpg

## 真实规格/参照
- 运城城管局 2024-10-14 补栽: 大叶女贞树、红叶石楠树…
- 运城学院学报 2011 Ligustrum lucidum
- 运城 2025 补栽采购: 大叶女贞 胸径6cm 分枝点2.2m 冠幅1.5–2m
- 大叶女贞 胸径10cm 高4.5–5m 冠幅2.2–2.5m 分枝点2.0–2.5m

## 已知缺口
- 未接入城区/公园场景 (下一步按用户指定位置替换)
- 枝下干略细长
- 未做涂白树干 (运城常见, 可选)
- 白花序/冬果未做

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-14 | b1b4fab | 程序化大叶女贞(常绿乔木) + 共用远景替身套件; lab 新旧对比 |
