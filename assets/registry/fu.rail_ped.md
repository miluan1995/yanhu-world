# 人行道护栏 · `fu.rail_ped`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-prop-1 / 300014c |
| 开关 | ?propd=1 (+?kitv=2 for kit 布置) |
| 面数 hi / lo | 216 / 24 |
| draws | 0 |
| LOD 距离 (m) | [90, 900] |
| 尺寸 | {"panel": 2.0, "h": 1.05, "bar": 0.16} |
| 变体 | galvanized |
| 研究 | ws:work/det-prop-1/RESEARCH.md |
| 报告 | ws:work/det-prop-1/REPORT.md |
| 下一步 | 近景验 0.13 m 栏距/磨损; kit.json bar 0.16→0.13 同步; 随 det-prop-1 R3 重拍 |

## 源文件
- `app/src/modules/furniture.js` — railBay, FurnKit.item(rail)
- `app/src/modules/kitv.js` — unifyStreetTemplates

## 纹理
- app/public/tex/streets/kit_c.webp + kit_n.webp · slot steel · 1024 · ? B · 许可 CC0 CGBookcase/ambientCG photo tiles (CREDITS streets-2)

## Lookdev
- 镜头: lookdev_furn2m_noon, lookdev_furn10m_noon, lookdev_furn10m_night, lookdev_furnkit_noon, f1eye_dusk
- 最新运行: R2_after 47656992726 / R2_kitv 47657003559 — gate L24 23:56: FIX (R1_before/R1_after hung, cancelled; R1b_before 47667702070 / R1b_after 47667712971 pending)
- 图: ws:work/det-prop-1/shots/R2_after/lookdev_furnkit_noon.png

## 真实规格/参照
- The Base Mesh (CC0)
- 深圳 SJG 166 §15.2.2
- 北京 DB11/T 500-2024 §5.1.1.4 (h≥0.9, 净距≤110 mm)

## 已知缺口
- kit.json bar 0.16【估】未同步为 0.13

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | 9a2a4d2 | kit-2: railBay kit 尺寸 h1.05 / 2 m / bar .16【估】→ 180 tris, streetkit(189)+FurnKit(228) 统一 |
| v3 | 2026-12-06 | 300014c | det-prop: 栏杆间距 .16→.13 m (净距 110 mm), 180→216 tris, 磨损 shader |
| v3 | 2026-12-06 | 300014c | gate L24 23:56 FIX (轮次): 0 GL 错误; furnkit 远景护栏正常, 110 mm 净距近景未验 |
