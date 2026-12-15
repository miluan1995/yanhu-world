# 写实骨骼行人 青年女 · `npc.rocketbox_youth_female`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 行人 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/viaducts-and-10b-mobility / fd6083f |
| 开关 | 默认开（?npc10b=0 回退） |
| 面数 hi / lo | 8732 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |

## 源文件
- `app/public/models/npc/npc_youth_female.glb` 
- `app/src/modules/mobility_npc.js` — initMobilityNpc, poseRocketboxSeated

## 纹理
- app/public/models/npc/npc_youth_female.glb · slot — · — · 483260 B · 许可 Microsoft Rocketbox Avatar Library (MIT License, Copyright (c) 2020 Microsoft, CREDITS 登记)

## Lookdev
- 镜头: 02_ebike, 10_platform
- 最新运行: 2060-local
- 图: —

## 真实规格/参照
- CREDITS.md · https://github.com/microsoft/Microsoft-Rocketbox (MIT)，观景台与街区写实行人（含 Idle/Walk 骨骼动画，G任务10B）
- 面数为 npc_youth_female.glb accessor 实测

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | fd6083f | 接入 10B Microsoft Rocketbox 写实骨骼行人 写实骨骼行人 青年女 |
