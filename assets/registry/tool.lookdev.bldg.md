# 建筑 lookdev 台 · `tool.lookdev.bldg`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 工具 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-bldg-5 / 2fda05b |
| 开关 | &bcam=2|15|80|lo (shots lookdev_bldg_*) |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-bldg-1/RESEARCH.md |
| 报告 | ws:work/det-bldg-1/REPORT.md |
| 下一步 | — |

## 源文件
- `tools/shots/shots.json` — lookdev_bldg_2m/15m/80m/night
- `app/src/main.js` — &bcam hook

## 纹理
- 无

## Lookdev
- 镜头: lookdev_bldg_2m_noon, lookdev_bldg_15m_noon, lookdev_bldg_80m_noon, lookdev_bldg_night_night
- 最新运行: B0_before 47661467244 / B1_after 47661477784
- 图: ws:work/det-bldg-1/cmp/sbs_lookdev_bldg_80m_noon.jpg

## 真实规格/参照
- 【待确认】

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 642c6c2 (rebased from 4e51b34) | det-bldg-1 R0: lookdev_bldg 2m/15m/80m/night + fscore.py; all 4 cams hit target (gate 23:25) |
| v2 | 2026-12-08 | 2fda05b (R5 ebc0d4f + R5b) | R5: + lookdev_bldg_lo (&bcam=lo, 12 m eye level, low row LD5–LD7); lreg.py region/changed-pixel L* |
