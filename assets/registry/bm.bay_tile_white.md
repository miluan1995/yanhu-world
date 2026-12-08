# 2000s 白瓷砖住宅 · `bm.bay_tile_white`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v8** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v5 |
| 分支 / 提交 | det-bldg-5 / 5376db4 |
| 开关 | ?bldg2=1 (默认关; R3 &bage=1, R4 &bage=2, R5 &bage=3) |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | facade_detail_px |
| 尺寸 | {"tile": [0.045, 0.095]} |
| 变体 | white, cream |
| 研究 | ws:work/det-bldg-1/RESEARCH.md |
| 报告 | ws:work/det-bldg-1/REPORT.md |
| 下一步 | R5d lookdev 目检 → 用户裁定 |

## 源文件
- `app/src/bldgkit.js` — KIT_GLSL2 (kitFacade tile), BLDG2
- `app/src/facades.js` — map_fragment prelude (KIT_PX_GLSL)

## 纹理
- — · slot analytic tile (KIT_GLSL2) · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_bldg_2m_noon, lookdev_bldg_15m_noon, lookdev_bldg_80m_noon, lookdev_bldg_noon, lookdev_bldg_lo_noon, streetk_noon, lookdev_bldg_night_night, lookdev_bldg_15o_noon
- 最新运行: R5d: B5d_off / B5d_on — run ids in REPORT §R5d
- 图: ws:work/det-bldg-1/cmp/r5d/

## 真实规格/参照
- JGJ 126-2015 外墙饰面砖 (缝宽/伸缩缝)
- skill B5 tile formats

## 已知缺口
- R2 摩尔纹修复待 lookdev 目检 (15 m 掠射 / 80 m)
- kit-1 标记 partial
- R4 杂物为着色器平面贴花(防盗笼/晾衣/管线无几何), 2 m 近看无体积; 夜间亮窗不被防盗笼/衣物遮挡 (windows.js 未改)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: partial; impl = main 现有代码 |
| v2 | 2026-12-06 | 642c6c2 (rebased from 4e51b34) | det-bldg-1 R1: 200×100 暗缝 → 45×95 浅灰缝 5.5 mm 半砖错缝 + 20 mm 伸缩缝; 0 tris 0 B; gate PASS (80 m 均值 +1…+4 RGB, 不变暗; GL 0) |
| v3 | 2026-12-07 | 507c688 | det-bldg-1 R2: 砖缝按轴盒滤波 + 各自 fwidth 淡出到均值 (竖缝/砖色差随行高淡出), 消掠射摩尔纹; 0 tris 0 B |
| v4 | 2026-12-07 | 839da28 | det-bldg-1 R3 (&bage=1): 面砖墙流痕短而成条 (按砖缝断开), 涂料墙长而散; 0 tris 0 B |
| v5 | 2026-12-08 | 520c202 | det-bldg-1 R4 (&bage=2): 明显做旧(不保均值) + 逐楼色调 + 檐下冲刷带/墙根泛碱泛黄/补刷色块 + 防盗笼/晾衣/管线/加空调; 0 tex B 0 draw; off/bldg2/bage=1 sha1 不变 |
| v6 | 2026-12-08 | 2f7693d (R5 1ba0ed6 + R5b) | det-bldg-1 R5 (&bage=3): 面砖墙按砖墙做旧(×.65)：逐块色差/掉砖露水泥、灰缝脏、窗下烟熏、雨水竖痕、墙根污带+盐霜、补丁; R4 色族只换色相(不拉亮度)，老楼 L* 目标 −3…−8; off/bage=2 sha1 不变 |
| v7 | 2026-12-08 | cf0bb7e | R5c: same base-band softening (bage=3); non-kit white-tile atlas styles (school 9 / hospital 10 / civic 12 …): joint grime + ±5 % tile tone + dirty terracotta band + sill run-off (dirt 70 % / rust 30 %), base band .70→.35 |
| v8 | 2026-12-08 | 5376db4 (R5d 47be710 + R5d.1) | R5d: base camo source located (bdbg lo renders: kitAge3 I whitewash = hard 0.3×0.2 m noise-cut blobs ≤2 m) → soft ground-rising gradient, 0.5 m soft top, α .22→.12, no threshold; barcode soot softened (rain-wash meander + soft profile −18 %, window soot soft sides, R3/R4 sill-end streaks soft profile + .62→.42, R4 eave noise 0.6 m period); atlas white-tile school sill run-off 55 % / 1–3 m / −40 %, band ×.76 — bage=3 only; R5d.1: cement patches lin .30→.19 weathered grey, 85 % cover (read as pale paper) |
