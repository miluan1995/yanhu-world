# 板楼标准开间 · `bm.bay_slab`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-bldg-1 / c14b116 |
| 开关 | ?bldg2=1 |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | facade_detail_px |
| 尺寸 | {"bay": "grid.bays", "storey": "grid.storey_res"} |
| 变体 | paint, tile_45x95, tile_45x145, mosaic_25 |
| 研究 | ws:work/det-bldg-1/RESEARCH.md |
| 报告 | ws:work/det-bldg-1/REPORT.md |
| 下一步 | R2 lookdev 目检 → 合 main (?bldg2=1 默认关); 之后 R3 阳台/防盗网 |

## 源文件
- `app/src/bldgkit.js` — KIT_GLSL2 (window recess, sill), ST storey table
- `app/src/facades.js` — KIT_PX_GLSL view-ray parallax

## 纹理
- — · slot analytic (bldgkit KIT_GLSL) → trim rows (kit-3) · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_bldg_2m_noon, lookdev_bldg_15m_noon, lookdev_bldg_80m_noon, lookdev_bldg_night_night
- 最新运行: R2: B2_off / B2_on dispatched 2026-12-07 (run ids in REPORT §R2) — unscored; R1 B1_after 47661477784 PASS
- 图: ws:work/det-bldg-1/cmp/sbs_lookdev_bldg_15m_noon.jpg (+2m/80m/night)

## 真实规格/参照
- GB 50096-2011 5.8.1 (窗台 ≥0.90)
- GB 50096-2011 5.5.1 (层高 2.80)
- Olsen GDC2015 trim
- skill realistic-buildings-webgl

## 已知缺口
- R2 reveal 加强待 lookdev 目检 (2 m / 15 m)
- 进深 0.12 m 无国标出处【估】
- 阴影方向固定为'太阳在上' (非真实太阳方向)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | 30538bf (rebased from 4e51b34) | det-bldg-1 R1: 窗台 ≥0.90 m + 0.12 m 窗洞视差 + 0.06 m 窗台/阴影; 0 tris 0 B; gate PASS (reveal 偏弱) |
| v3 | 2026-12-07 | c14b116 | det-bldg-1 R2: 窗洞侧壁/顶壁按视线出射深度着色 + 头部阴影 0.18 m + 接触 AO, 仅近景 (80 m 同 R1); 0 tris 0 B; off sha1 cf5ab7dc4d9d 不变 |
