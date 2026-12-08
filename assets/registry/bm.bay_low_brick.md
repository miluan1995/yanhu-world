# 老式红砖/青砖低层 · `bm.bay_low_brick`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v4** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-bldg-5 / 5376db4 |
| 开关 | ?bldg2=1&bage=3 (默认关) |
| 面数 hi / lo | per_bay 0 |
| draws | 0 |
| LOD 距离 (m) | facade_detail_px |
| 尺寸 | {"floors": [1, 4]} |
| 变体 | red_brick, grey_brick, render |
| 研究 | ws:work/det-bldg-1/RESEARCH.md |
| 报告 | ws:work/det-bldg-1/REPORT.md |
| 下一步 | R5d lookdev 目检 → 用户裁定 |

## 源文件
- `app/src/bldgkit.js` — KIT_GLSL1 low branch (brick grid), KIT_GLSL5 kitAge3 (R5 brick weathering)

## 纹理
- — · slot analytic → trim rows brick_red/brick_grey · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_bldg_2m_noon, lookdev_bldg_15m_noon, lookdev_bldg_80m_noon, lookdev_bldg_noon, lookdev_bldg_lo_noon, streetk_noon, lookdev_bldg_night_night, lookdev_bldg_15o_noon
- 最新运行: R5d: B5d_off / B5d_on — run ids in REPORT §R5d
- 图: ws:work/det-bldg-1/cmp/r5d/

## 真实规格/参照
- KIT_PAL.low (k-means of local photos)
- Dorsey/Pedersen/Hanrahan SIGGRAPH 1996 (flow streaks, method only)
- GB/T 5101 烧结普通砖 240×115×53 mm

## 已知缺口
- 砖色/盐霜/补丁比例【估】，未与本地照片逐项比色
- per-brick 细节 >1 px/砖 时才见（约 ≤8 m）；15 m 靠成团污渍/流痕/基座带读出
- 标语残迹未做（R5 抽象笔画读成红色方块，R5b 去掉）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-08 | 2f7693d (R5 1ba0ed6 + R5b) | det-bldg-1 R5 (&bage=3): 砖逐行/逐块色差+过火/浅色/剥落砖、灰缝变黑+侵蚀阴影、窗下烟熏/窗头炉烟、雨水竖向冲刷、墙根 0.8–1.2 m 污带、泛碱盐霜、水泥补丁、剥落、旧白灰残迹(标语 R5b 去掉); 0 tex B 0 draw; off/bage=2 sha1 不变 |
| v3 | 2026-12-08 | cf0bb7e | R5c: base 0–1 m camo fixed (grime band .80→.45 soft top, efflorescence α .32→.20 gradient, spalling .80–.95 / 0.18 m / ×.85, R4 salt-crust line off, tide ×.6, splash noise lower-freq) — bage=3 only |
| v4 | 2026-12-08 | 5376db4 (R5d 47be710 + R5d.1) | R5d: base camo source located (bdbg lo renders: kitAge3 I whitewash = hard 0.3×0.2 m noise-cut blobs ≤2 m) → soft ground-rising gradient, 0.5 m soft top, α .22→.12, no threshold; barcode soot softened (rain-wash meander + soft profile −18 %, window soot soft sides, R3/R4 sill-end streaks soft profile + .62→.42, R4 eave noise 0.6 m period); atlas white-tile school sill run-off 55 % / 1–3 m / −40 %, band ×.76 — bage=3 only; R5d.1: cement patches lin .30→.19 weathered grey, 85 % cover (read as pale paper) |
