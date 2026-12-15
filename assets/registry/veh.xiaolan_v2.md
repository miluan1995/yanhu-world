# 共享电驴 小蓝 v2 · `veh.xiaolan_v2`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/viaducts-and-10b-mobility / fd6083f |
| 开关 | 默认开（?npc10b=0 回退） |
| 面数 hi / lo | 1428 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |

## 源文件
- `app/public/models/veh/veh_xiaolan_v2.glb` 
- `app/src/modules/mobility_npc.js` — initMobilityNpc
- `app/src/veh/interact.js` — useRealisticKit

## 纹理
- app/public/models/veh/veh_xiaolan_v2.glb · slot — · — · 133624 B · 许可 本项目自研程序化 Blender PBR 资产（MIT / 无第三方限制；对齐 app/src/veh/presets.js）

## Lookdev
- 镜头: 02_ebike, 02b_ebike_side
- 最新运行: 2060-local
- 图: —

## 真实规格/参照
- CREDITS.md · 对齐 app/src/veh/presets.js 尺寸，含前后轮旋转节点（MIT，G任务10B）
- 面数为 veh_xiaolan_v2.glb accessor 实测

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | fd6083f | 接入 10B 共享电驴「小蓝」v2 实车模型并替换玩家座驾与停靠点实例 |
