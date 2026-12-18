# 草坪/麦冬 · `ve.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v6** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v5 |
| 分支 / 提交 | veg-integrate / cb0331f+7b78a86 |
| 开关 | veg-integrate: ?gr5 默认开 (?veg2; ?gr5=0 关) = 8–31 m 中环草丛 + 地面拉色 (gr5gp 默认 0.6) + 观景台麦冬; 城区 ?g4=1 草坪通道 (未在 GPU 上测) |
| 面数 hi / lo | 299280 / ? |
| draws | 1 (近环) + 1 (v6 中环, ?gr5=1) |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"cut": [0.04, 0.07]} |
| 变体 | lawn_mix, maidong |
| 研究 | ws:work/veg-kit-4/RESEARCH.md |
| 报告 | ws:work/veg-kit-4/REPORT.md |
| 下一步 | 用户看对比图 (veg_kit4_groundpull.jpg) 后决定是否合并 ?gr5=1 / 拉色强度; 城区 GPU 验证 |

## 源文件
- `app/src/modules/grass.js` — grassField, coverageTexture, salineCanvas, GR2, GR5, midRing, lawnSource, groundPull
- `app/src/modules/veggrade.js` — vegGrade, vgrParams
- `app/src/city.js` — build (lawnSource on LOD0 g4 ground tiles, ?gr5=1)

## 纹理
- app/public/data/saltlake/tex/grass_col.jpg + grass_nor.jpg · slot grass · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: lookdev_g1m_noon, lookdev_g5m_noon, lookdev_g30m_noon, groundlab 1m/5m/15m/30m noon+dusk
- 最新运行: veg-kit-4 local SwiftShader 2026-12-14: 盐湖 off/on g1m 332→334 draws, 12.52M→12.58M tris; g5m 402→404, 11.79M→11.85M; g30m 403→405, 11.79M→11.85M; GL err 0; flag-off shaderdump byte-identical to main. 地面拉色 (7b78a86, sl_on2): g5m 404 / 11,847,132, g30m 405 / 11,847,262 (不变), GL err 0; 地面+叶片着色器 flag 关时与 main 字节一致
- 图: ws:work/veg-kit-4/veg_kit4_cmp.jpg (+ veg_kit4_g30m_zoom.jpg, veg_kit4_groundpull.jpg)

## 真实规格/参照
- work/ref-grass-2/GRASS2.md (D1/13 视高照片 b* +37)
- work/veg-kit-4/RESEARCH.md: 运城 草坪 冷季混播 早熟禾:高羊茅:黑麦草 7:2:1, 修剪 4–7 cm; 播种密度 1–2 万株/m² (山西省风景园林协会 团标) → 中环读作覆盖而非叶片

## 已知缺口
- v6 中环在盐湖镜头中几乎不可见 (草带稀疏, 只多出零星小簇); 6–30 m 地面拉色已做 (7b78a86), 效果轻微: 远草带偏橄榄绿, 仍读作偏干草带
- 城区路径 (?gr5=1&g4=1) 未测, 需 GPU; g4 本身 opt-in
- R1b 干草丛 (dryT .85 straw) 概率未调
- grass-2 gate 结论 【待确认】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | deaad12 (grass-1 merged, gr2 默认开) | grass-1: 盐湖草带 GR2 叶片环 + veg-grade 调色 (live main) |
| v3 | 2026-12-06 | 2b985fa+7eeeaa3+06c76a8 | grass-2: 视高 ≤16 m 黄绿草 (F1–F6: 高光削减, 三频斑驳, 叶片根暗尖亮, 干草场 fBm); 未合并 |
| v4 | 2026-12-07 | 436b20f+9a69f5e+83e6a62 | det-grass-1 R0 带亮度 (?gr4=1) + R1b 成簇草丛 opt-in &gr4b=1 (0.24 m 簇, 有空隙, 根 .38→尖 1.05); 合并默认关 (含 grass-2 ?gr3=1 代码) |
| v5 | 2026-12-07 | b5918ab | gr4+gr4b 默认开 (用户 12-07 18:29 批准, on/off 对比后); &gr4b=0 恢复旧默认 |
| v6 | 2026-12-14 | cb0331f | veg-kit-4: 8–31 m 中环草丛 (?gr5=1, 默认关; 2 级网格 .3/.6 m, 3 tris/簇, 颜色收敛到地面) + 城区 g4 草坪源; 仅分支, flag 关时着色器与 main 字节一致 |
| v6 | 2026-12-14 | 7b78a86 | veg-kit-4 地面拉色 (?gr5=1 下): 草带/路肩草地 6→9 m 渐入, 24→32 m 渐出, 地面反照率拉向叶片绿 (r/g .5, 亮度 ×.7, 强度 .6); 苗床/堤路地面不动; 无新 draw/三角形; flag 关时着色器与 main 字节一致 · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
