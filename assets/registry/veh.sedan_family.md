# 家用三厢轿车 · `veh.sedan_family`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/viaducts-and-10b-mobility / fd6083f |
| 开关 | 默认开（?npc10b=0 回退） |
| 面数 hi / lo | 3640 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |

## 源文件
- `app/public/models/veh/veh_sedan_family.glb` 
- `app/src/modules/mobility_npc.js` — initMobilityNpc

## 纹理
- app/public/models/veh/veh_sedan_family.glb · slot — · — · 188448 B · 许可 CC0-1.0 Universal（Scitizia Rally Fleet 64 stock shell，经本项目民用汽车重制，CREDITS 登记）

## Lookdev
- 镜头: 12_car_college
- 最新运行: 2060-local
- 图: —

## 真实规格/参照
- CREDITS.md · Scitizia Rally Fleet 64 stock shell（CC0-1.0）民用清漆 PBR 重制版，含 4 个独立旋转车轮（G任务10B）
- 面数为 veh_sedan_family.glb accessor 实测

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | fd6083f | 接入 10B 家用三厢轿车替换玩家汽车模式方块白盒 |
