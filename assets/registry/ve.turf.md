# 草坪/麦冬 · `ve.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v4** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v2 |
| 分支 / 提交 | det-grass-1 / 9daf07a (R0; base grass-2 06c76a8) |
| 开关 | ?gr4=1&gr4b=0 (gr4lb 1.8 default; R1 blades off) |
| 面数 hi / lo | 187452 / ? |
| draws | 1 |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"cut": [0.04, 0.07]} |
| 变体 | lawn_mix, maidong |
| 研究 | ws:work/det-grass-1/RESEARCH.md |
| 报告 | ws:work/det-grass-1/REPORT.md |
| 下一步 | R1 返工: 叶片弯曲+成丛 (clump 中心+弯曲贝塞尔), 地面色往绿偏; eye_noon belts ≤ base+.002 未测 |

## 源文件
- `app/src/modules/grass.js` — grassField, coverageTexture, salineCanvas, GR2
- `app/src/modules/veggrade.js` — vegGrade, vgrParams

## 纹理
- app/public/data/saltlake/tex/grass_col.jpg + grass_nor.jpg · slot grass · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: lookdev_g1m_noon, lookdev_g5m_noon, lookdev_g30m_noon, lookdev_grass_noon, eye_noon
- 最新运行: L25 gate 2026-12-07 00:55: R0_after(lb1.8) 47661528424 belt L* 39.8/−7.3/+13.1 (target 38; lb2.5 45.3; before 22.7), g1m 39.5, g5m 47.8, g30m 36.3, ΔE D1/13 31.6→24.7, GL 0 ×5. R1_after 47661718219 L* 39.5 GL 0 but eye FAIL
- 图: ws:work/det-grass-1/cmp/sbs_lookdev_grass_noon.jpg + sbs_lookdev_g1m_noon.jpg

## 真实规格/参照
- work/ref-grass-2/GRASS2.md (D1/13 视高照片 b* +37)

## 已知缺口
- R1 (5fcbd5e) 返工: 1 m 处新增叶片为均匀散布的浅色短刺, 不弯不成丛; tris +112k
- 地面纹理仍偏干草黄, 深绿叶丛 vs 浅地面 明度反差大 (eye)
- 7.8 m 环外无叶片; 城区无草层【推断】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | deaad12 (grass-1 merged, gr2 默认开) | grass-1: 盐湖草带 GR2 叶片环 + veg-grade 调色 (live main) |
| v3 | 2026-12-06 | 2b985fa+7eeeaa3+06c76a8 | grass-2: 视高 ≤16 m 黄绿草 (F1–F6: 高光削减, 三频斑驳, 叶片根暗尖亮, 干草场 fBm); 未合并 |
| v4 | 2026-12-07 | 9daf07a (det-grass-1 R0) | det-grass-1 R0: 草带地面提亮 gr4lb 1.8 (L* 22.7→39.8, 目标 38), gr3near 1.0; GL 0; R1 叶片未通过不含 |
