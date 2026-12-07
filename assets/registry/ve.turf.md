# 草坪/麦冬 · `ve.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v5** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v5 |
| 分支 / 提交 | main / b5918ab |
| 开关 | 默认开 (defaults-on-1: R0 带亮度 + R1b 成簇草丛, 含 grass-2 视高草); 关闭 &gr4b=0 (或 ?gr4=0 / ?gr2=0) = 旧默认; ?gr4=1&gr4b=0 = 仅 R0; 旋钮 gr4ts/gr4tp/gr4br/gr4bt/gr4bl |
| 面数 hi / lo | 299280 / ? |
| draws | 1 |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"cut": [0.04, 0.07]} |
| 变体 | lawn_mix, maidong |
| 研究 | ws:work/det-grass-1/RESEARCH.md |
| 报告 | ws:work/det-grass-1/REPORT.md |
| 下一步 | 干草丛概率 under gr4b; 7.8 m 环外无草 |

## 源文件
- `app/src/modules/grass.js` — grassField, coverageTexture, salineCanvas, GR2
- `app/src/modules/veggrade.js` — vegGrade, vgrParams

## 纹理
- app/public/data/saltlake/tex/grass_col.jpg + grass_nor.jpg · slot grass · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: lookdev_g1m_noon, lookdev_g5m_noon, lookdev_g30m_noon, lookdev_grass_noon, eye_noon
- 最新运行: det-grass-1 R1b d902991→83e6a62: R1b 47702452469 (&gr4=1&gr4b=1; belt L* 38.2, GL 0, tris 299,280) / R1b_R0ref 47702449321 (L* 39.98) / R1b_bl8 47702465061 (L* 38.58); no-break flag-off byte-identical shaders, push gate 47702437322 green
- 图: ws:work/det-grass-1/shots/R1b/lookdev_g1m_noon.png (+ g5m/g30m/grass/eye in same dir; run 47702452469)

## 真实规格/参照
- work/ref-grass-2/GRASS2.md (D1/13 视高照片 b* +37)

## 已知缺口
- det-grass-1 G1–G11 余项: 7.8 m 环外无草; 城区无草层【推断】
- grass-2 gate 结论 【待确认】
- R1b 干草丛 (dryT .85 straw) 概率未调

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | deaad12 (grass-1 merged, gr2 默认开) | grass-1: 盐湖草带 GR2 叶片环 + veg-grade 调色 (live main) |
| v3 | 2026-12-06 | 2b985fa+7eeeaa3+06c76a8 | grass-2: 视高 ≤16 m 黄绿草 (F1–F6: 高光削减, 三频斑驳, 叶片根暗尖亮, 干草场 fBm); 未合并 |
| v4 | 2026-12-07 | 436b20f+9a69f5e+83e6a62 | det-grass-1 R0 带亮度 (?gr4=1) + R1b 成簇草丛 opt-in &gr4b=1 (0.24 m 簇, 有空隙, 根 .38→尖 1.05); 合并默认关 (含 grass-2 ?gr3=1 代码) |
| v5 | 2026-12-07 | b5918ab | gr4+gr4b 默认开 (用户 12-07 18:29 批准, on/off 对比后); &gr4b=0 恢复旧默认 |
