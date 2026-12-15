# 芦苇(含芦花, 盐湖湿地芦苇荡) · `ve.luwei`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / 4c9248f+03d4ba1 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.luwei 点与 yctex AI 芦苇卡, 共享 saltmarsh 实例, 默认秋季; lab: saltmarshlab.html |
| 面数 hi / lo | 76 / 6 |
| draws | 2 |
| LOD 距离 (m) | [6, 400, 600] |
| 尺寸 | {"culm_h_m": [1.0, 2.2], "culm_d_mm": 6, "leaf_len_m": [0.22, 0.48], "leaf_w_m": [0.012, 0.022], "plume_h_m": [0.26, 0.3], "density_culms_m2": 45} |
| 尺寸来源 | work/veg-saltmarsh/RESEARCH.md: FOC 秆 ≥2 m Ø~6 mm, 叶 ≤50 × 1–3 cm, 圆锥花序 20–50 × ~10 cm; 运城 2003: 芦苇群落 60–100 cm (5 月) 盖度 60–80 %; 盐生芦苇 21–310 秆/m² 文献范围; 预设值【估】 |
| 变体 | season summer (绿叶, 紫褐幼穗) / autumn (黄绿叶, 银褐芦花) / winter (金黄秆叶, 灰白芦花) |
| 研究 | ws:work/veg-saltmarsh/RESEARCH.md |
| 报告 | ws:work/veg-saltmarsh/REPORT.md |
| 下一步 | 用户确认后: 盐湖落位 (卤水边/畦沟/鸭子池芦苇带); Colab GPU 复核阴影与性能 |

## 源文件
- `app/src/modules/saltmarsh.js` — makeSaltmarsh, scatterLuwei, LW_BODY, plumeCanvas, bakeAtlas, smCulm, SM
- `app/src/saltmarshlab.js` — lab: reed belt along the brine edge + 畦沟 line

## 纹理
- (无文件) 运行时图集 1024² (烘焙 + canvas 芦花) · slot card atlas (共享 ve.jianpeng) · 1024 · 0 B · 许可 own-procedural

## Lookdev
- 镜头: saltmarshlab n2_noon, n2_dusk, m10_noon, m10_dusk, m30_noon, m30_dusk, f120_noon, f120_dusk, a70_noon, a70_dusk, n2_noon_winter, m10_noon_winter, m10_noon_summer
- 最新运行: veg-saltmarsh local SwiftShader 2026-12-14 r6 (03d4ba1, autumn noon, GL err 0): asset draws n2 +4 / m10 +2 / m30 +2; asset tris n2 521k (之前 644k) / m10 302k / m30 129k; 其余镜头 (f120/a70/dusk/winter/summer) 见 v1 运行
- 图: ws:work/veg-saltmarsh/veg_saltmarsh_r6_cmp.jpg (+ veg_saltmarsh.jpg v1 全表)

## 真实规格/参照
- FOC (efloras) Phragmites australis; 中国植物志 芦苇 秆 1–3(8) m, 叶 30×2 cm, 圆锥花序 20–40 cm
- 运城: 鸭子池 8 万 m² 芦苇表流湿地 (运城文明网 2024-05-08); 18 号堤埝以东畦沟野生芦苇保留 (2022-03-08); 2026-12-09 盐湖湿地 金黄的芦苇 (运城晚报)
- 密度 45 秆/m² 与高度为【估】(预算所限, 文献 21–570 秆/m²)

## 已知缺口
- 未接入盐湖场景
- 近景 2 m 视角 521k tris (含阴影; 之前 644k), 仍超 300k 目标; 10/30 m 视角在预算内
- "中银大道 芦苇" 未找到来源, 落位待用户确认
- 6–7.8 m 丛卡区有轻微像素颗粒 (alpha-test + 抖动), 丛卡不投影 → 6 m 外无芦苇阴影

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-14 | 4c9248f | 新建: 程序化芦苇 + 芦花 (三季), 近景秆几何 + 投影, 烘焙丛卡 LOD + 抖动, 0 B 贴图文件; saltmarshlab |
| v1 | 2026-12-14 | 03d4ba1 | 近景半径 8→6 m (过渡带 1.6→1.8 m, ?smlb), 近景/芦花淡出改用丛中心距离与丛卡一致, 丛卡烘焙 20→32 秆 → 边界无密度台阶; 默认季相 秋. n2 资产 644k→521k tris, draws 4 不变; m10/m30 不变 (302k/129k). 仍 v1 branch_only · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
