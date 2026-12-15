# 10F 盐湖区核心高层真层数天际线校准 · `bm.highrise_skyline_10f`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / efcbde7 |
| 开关 | 默认开启（?hr10f=0 回退） |
| 面数 hi / lo | 校准栋数 N0 12 栋 + 外圈 87 栋高层 |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 验证 p2_05 天际线提升与 p2_06 钟楼画面差异 <2% |

## 源文件
- `app/src/modules/highrise_skyline.js` — isHighrise10fEnabled, initHighriseSkyline
- `app/public/data/highrise_skyline_10f.json` 
- `tools/city/calibrate_highrise_10f.mjs` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务10F 双轨表校准；钟楼 200 m 范围内严格过滤以保护门禁基准视角

## 已知缺口
- 待 2060S p2_05 实拍城市天际线与 p2_06 钟楼零偏移验图

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | efcbde7 | 生成 highrise_skyline_10f.json 并接入 HighriseSkylineRoot 与 FarLOD 隔离 |
