# 建筑 lookdev 台 · `tool.lookdev.bldg`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 工具 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-bldg-5 / cf0bb7e |
| 开关 | &bcam=2|15|15o|80|lo (shots lookdev_bldg_*) |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-bldg-1/RESEARCH.md |
| 报告 | ws:work/det-bldg-1/REPORT.md |
| 下一步 | R5c lookdev 目检 → 用户裁定 |

## 源文件
- `tools/shots/shots.json` — lookdev_bldg_2m/15m/80m/night
- `app/src/main.js` — &bcam hook

## 纹理
- 无

## Lookdev
- 镜头: lookdev_bldg_15m_noon, lookdev_bldg_15o_noon, lookdev_bldg_2m_noon, lookdev_bldg_80m_noon, lookdev_bldg_lo_noon, lookdev_bldg_night_night, lookdev_bldg_noon, streetk_noon
- 最新运行: R5c: B5c_off / B5c_on — run ids in REPORT §R5c
- 图: ws:work/det-bldg-1/cmp/r5c/

## 真实规格/参照
- 【待确认】

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 642c6c2 (rebased from 4e51b34) | det-bldg-1 R0: lookdev_bldg 2m/15m/80m/night + fscore.py; all 4 cams hit target (gate 23:25) |
| v2 | 2026-12-08 | 2f7693d (R5 1ba0ed6 + R5b) | R5: + lookdev_bldg_lo (&bcam=lo, 12 m eye level, low row LD5–LD7); lreg.py region/changed-pixel L* |
| v3 | 2026-12-08 | cf0bb7e | R5c: + lookdev_bldg_15o (&bcam=15o, 15 m framing on LD2 6 F 1990s tile walk-up; LD1 is in the 22 % renovated group) |
