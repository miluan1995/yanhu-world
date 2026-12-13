# S3 校门与门前广场 · `bm.s3_school_gate_court`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1** |
| 状态 | main 上 flag 后（默认关） (`live_flag`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / 18f7fe2 |
| 开关 | ?s3=1 (默认关, stab-1) |
| 面数 hi / lo | 732 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片/渲染门禁通过后再决定是否默认开 |

## 源文件
- `app/public/models/s3/s3_school_gate_court.glb` 
- `app/src/modules/s3campus.js` 

## 纹理
- app/public/models/s3/s3_school_gate_court.glb · slot — · — · 19692 B · 许可 本项目自建 Blender 写实 PBR 资产（CREDITS 登记 MIT；G任务9A 交付）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:272 · 本项目自建 Blender 写实 PBR 资产（CREDITS 登记 MIT；G任务9A 交付）

## 已知缺口
- 【待核】仓库无原始 .blend/生成脚本，“自建”无法复核
- S3 小区/校园属 12-11 用户定序中的后段（地面→街道→小区），未审片
- 面数为 GLB accessor 实测（未计实例化），仓库无记载

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-13 | 18f7fe2 | 随 18f7fe2 入 main（当时对玩家默认开）；2026-12-13 stab-1 补登记，flag 改为默认关 |
