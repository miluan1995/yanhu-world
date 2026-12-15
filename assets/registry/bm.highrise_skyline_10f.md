# 10F 盐湖区核心高层真层数天际线校准 · `bm.highrise_skyline_10f`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / e66679f |
| 开关 | 离线数据校准（无额外合成盒子） |
| 面数 hi / lo | 校准栋数 N0 真实大底盘建筑 16 栋 |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S p2_05 与 p2_06 实拍确认画质止损与钟楼基准零回归 |

## 源文件
- `tools/city/calibrate_highrise_10f.mjs` 
- `app/public/data/buildings.json` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务10F 双轨表校准：钟楼 350 m 核心区严格跳过；候选底盘最小边 >=14 m 且最大边 >=20 m；高度受 minSide*4.2 上限钳制
- 已删除 app/src/modules/highrise_skyline.js 与 highrise_skyline_10f.json 假盒子实现

## 已知缺口
- 2060S p2_05 实拍复核外圈原 6 层楼/行道树/路灯完好无吞噬

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | efcbde7 | 生成 highrise_skyline_10f.json 并接入 HighriseSkylineRoot 与 FarLOD 隔离 |
| v2 | 2026-12-16 | e66679f | 全部下线外圈合成塑料高层盒子，改为仅校准 16 栋真实大底盘 buildings.json 建筑高程 |
