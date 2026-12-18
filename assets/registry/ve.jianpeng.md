# 碱蓬(盐地碱蓬 红 / 碱蓬 绿, 盐湖盐生植物) · `ve.jianpeng`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / 4c9248f+03d4ba1 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.jianpeng 点与 yctex AI 碱蓬卡 (?yctex=1&sl=1), 共享一个 saltmarsh 实例 (3 draws), 默认秋季; lab: saltmarshlab.html |
| 面数 hi / lo | 182 / 6 |
| draws | 2 |
| LOD 距离 (m) | [4.5, 12, 420] |
| 尺寸 | {"h_inland_m": 0.48, "h_brine_m": 0.24, "leaf_len_m": [0.018, 0.055], "leaf_w_drawn_mm": [4.2, 5.5]} |
| 尺寸来源 | work/veg-saltmarsh/RESEARCH.md: FOC S. salsa 20–80 cm, 叶 1–2.5 cm × 1–2 mm; 潮间带生态型 20–30 cm 红紫; S. glauca ≤1 m, 叶 1.5–5 cm; 预设高度与绘制叶宽为【估】 |
| 变体 | inland_green (S. glauca / 潮上型), brine_red (盐地碱蓬 潮间型), season summer/autumn/winter |
| 研究 | ws:work/veg-saltmarsh/RESEARCH.md |
| 报告 | ws:work/veg-saltmarsh/REPORT.md |
| 下一步 | 用户确认后: 盐湖落位 (卤水边红碱蓬带 / 堤埝内绿碱蓬斑块) 并接入地面 tint; Colab GPU 复核 |

## 源文件
- `app/src/modules/saltmarsh.js` — makeSaltmarsh, scatterJianpeng, paintGroundTint, JP_BODY, bakeAtlas, SM
- `app/src/saltmarshlab.js` — lab: brine pool, red carpet / green patches, cams

## 纹理
- (无文件) 运行时图集 1024² (烘焙 + canvas) · slot card atlas (共享 ve.luwei) · 1024 · 0 B · 许可 own-procedural

## Lookdev
- 镜头: saltmarshlab n2_noon, n2_dusk, m10_noon, m10_dusk, m30_noon, m30_dusk, f120_noon, f120_dusk, a70_noon, a70_dusk, n2_noon_winter, m10_noon_winter, m10_noon_summer
- 最新运行: veg-saltmarsh local SwiftShader 2026-12-14 r6 (03d4ba1, autumn noon, GL err 0): asset draws n2 +4 / m10 +2 / m30 +2; asset tris n2 521k (芦苇近景半径 8→6 m; 之前 644k) / m10 302k / m30 129k (碱蓬+芦苇+卡片 combined)
- 图: ws:work/veg-saltmarsh/veg_saltmarsh_r6_cmp.jpg (+ veg_saltmarsh.jpg v1 全表)

## 真实规格/参照
- FOC (efloras) Suaeda salsa / S. glauca 形态; 张海燕等 2003 植物研究 23(4) 运城盐湖群落: 翅碱蓬群落 4–7 cm (5 月), 盖度 20–30 %, 1 m² 1–2 优势种
- 运城: 霜降后 由绿变黄→渐粉→转红→血红 (中国网 2017-10-30); 2026-10-07/10-18 盐湖湿地碱蓬草连片泛红 (人民网 / 运城日报)
- 高度 / 颜色 / 绘制叶宽 4–5.5 mm 为【估】(实际 1–2 mm, 放宽以读作肉质)

## 已知缺口
- 未接入盐湖场景 (落位计划在后)
- 近景 2 m 仍偏"珊瑚枝"状, 叶量少于真实植株 (预算所限)
- 秋季红色区位只按到卤水距离, 未按实测土壤盐分
- dusk 镜头整体偏暗 (lab 光照, 非资产)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-14 | 4c9248f | 新建: 程序化碱蓬 (绿/红两区位 × 三季), 近景几何 + 烘焙卡片 LOD + 抖动过渡, 0 B 贴图文件; saltmarshlab |
| v1 | 2026-12-14 | 03d4ba1 | 默认季相明确为 秋 (红盐地碱蓬; 用户批准); 共享图集中芦苇丛卡改 32 秆; 碱蓬几何/卡片不变 (n2 909 近株, m10 1,132, m30 190 不变). 仍 v1 branch_only · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
