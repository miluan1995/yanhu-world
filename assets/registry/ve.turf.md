# 草坪/麦冬 · `ve.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v2 |
| 分支 / 提交 | grass-2 / 06c76a8 |
| 开关 | ?gr3=1 |
| 面数 hi / lo | — |
| draws | 1 |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"cut": [0.04, 0.07]} |
| 变体 | lawn_mix, maidong |
| 研究 | ws:work/det-grass-1/RESEARCH.md |
| 报告 | ws:work/grass-2/REPORT.md |
| 下一步 | L25 gate: pick gr4lb (2.5 overshoots L* 45 vs 38 → expect 1.8 or lower), R1 curved/clumped blades + GL 0, eye_noon ≤ base+.002 → v4 branch_only |

## 源文件
- `app/src/modules/grass.js` — grassField, coverageTexture, salineCanvas, GR2
- `app/src/modules/veggrade.js` — vegGrade, vgrParams

## 纹理
- app/public/data/saltlake/tex/grass_col.jpg + grass_nor.jpg · slot grass · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: eye_noon (唯一受影响)
- 最新运行: det-grass-1 R0 9daf07a / R1 5fcbd5e ?gr4=1: R0_lb25 47661539685 done (belt L* 45.3 = overshoot, GL 0, 1 m cam above turf); R0_before 47661516237 / R0_after 47661528424 / R1_after 47661718219 pending
- 图: ws:work/det-grass-1/shots/R0_lb25/lookdev_grass_noon.png (lb 2.5 only)

## 真实规格/参照
- work/ref-grass-2/GRASS2.md (D1/13 视高照片 b* +37)

## 已知缺口
- det-grass-1 G1–G11: 1 m 处 3.1 mm/texel + 5 顶点叶片; 7.8 m 环外无草; 城区无草层【推断】
- grass-2 gate 结论 【待确认】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | deaad12 (grass-1 merged, gr2 默认开) | grass-1: 盐湖草带 GR2 叶片环 + veg-grade 调色 (live main) |
| v3 | 2026-12-06 | 2b985fa+7eeeaa3+06c76a8 | grass-2: 视高 ≤16 m 黄绿草 (F1–F6: 高光削减, 三频斑驳, 叶片根暗尖亮, 干草场 fBm); 未合并 |
