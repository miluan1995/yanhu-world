# 板楼标准开间 · `bm.bay_slab`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / f887184 |
| 开关 | 默认 |
| 面数 hi / lo | per_bay 0 |
| draws | 0 |
| LOD 距离 (m) | facade_detail_px |
| 尺寸 | {"bay": "grid.bays", "storey": "grid.storey_res"} |
| 变体 | paint, tile_45x95, tile_45x145, mosaic_25 |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | — |

## 源文件
- `app/src/bldgkit.js` 

## 纹理
- — · slot analytic (bldgkit KIT_GLSL) → trim rows (kit-3) · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- skill realistic-buildings-webgl B5 tile formats

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
