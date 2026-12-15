# 麦冬(细叶麦冬, 树池/花坛边缘) · `ve.maidong`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 草 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / cb0331f |
| 开关 | veg-integrate: 默认开 (?veg2; ?gr5=0 关观景台花坛) — 观景台花坛边缘 + 替换 pv2 ve.maidong 点 (每点一小块簇); groundlab.html |
| 面数 hi / lo | 123534 / ? |
| draws | 2 |
| LOD 距离 (m) | [14, 40, 150] |
| 尺寸 | {"leaf_len_m": [0.16, 0.28], "leaf_w_drawn_mm": 5.4, "leaf_w_real_mm": 3, "clump_grid_m": 0.13} |
| 尺寸来源 | work/veg-kit-4/RESEARCH.md (FOC / 中国植物志 叶 1.5–3.5 mm, 49–81 丛/m² 采购清单); 绘制叶宽 5.4 mm 为用户批准的放宽 (叶更少, 读作覆盖) 【估】 |
| 变体 | pit, bed_edge |
| 研究 | ws:work/veg-kit-4/RESEARCH.md |
| 报告 | ws:work/veg-kit-4/REPORT.md |
| 下一步 | 用户确认后: 城区树池/花坛边缘接入; 盐湖观景台镜头 |

## 源文件
- `app/src/modules/maidong.js` — makeMaidong, pitClumps, edgeClumps, MD
- `app/src/saltlake.js` — build (MD_BEDS, ?gr5=1)

## 纹理
- (无) 程序化顶点色 · slot — · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: groundlab md1m_noon, pit_noon, pit_dusk, bed_noon
- 最新运行: veg-kit-4 local SwiftShader 2026-12-14: lab md1m 55→58 draws, 301,660→471,178 tris; bed 100→103, 302,382→472,512; GL err 0
- 图: ws:work/veg-kit-4/veg_kit4_cmp.jpg (行 树池麦冬 1 m / 树池 黄昏 / 花坛边缘麦冬)

## 真实规格/参照
- 运城 2024 绿化采购: 细叶麦冬 一级苗 (ccgp 公告, work/veg-kit-4/RESEARCH.md §1)
- FOC: 叶 10–50 cm × 1.5–3.5 mm; 丛高 20–30 cm (MBG/NParks)
- 种植 49–81 丛/m², 3–5 芽/丛 (采购清单)
- 用户 2026-12-14 批准: 叶宽 5.4 mm (实际 ~3 mm), 叶数减少

## 已知缺口
- 城区麦冬未做 (边缘需从 g4 草坪图导出)
- 运城街道树池多为铁箅子, 麦冬树池是否普遍 【推断】
- 盐湖 lookdev 镜头未拍到观景台花坛

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-14 | cb0331f | 新建: 程序化细叶麦冬 (树池 / 花坛边缘), 2 draws, 0 B 贴图; groundlab + 盐湖观景台 (?gr5=1) · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
