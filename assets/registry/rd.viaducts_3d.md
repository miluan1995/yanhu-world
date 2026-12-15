# 运城 3D 高架桥与立交路灯系统 · `rd.viaducts_3d`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 道路 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v3 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / e66679f |
| 开关 | 默认开（?via=0 回退） |
| 面数 hi / lo | 策略 分段程序化网格流式装配 + InstancedMesh 桥灯与光斑 |
| draws | — |
| LOD 距离 (m) | 按 chunk 距离流式加载与裁剪 |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S p2_02 实拍确认桥面光斑朝向正确且草坪零漏光 |

## 源文件
- `app/src/modules/viaducts.js` — initViaducts
- `app/src/modules/lightpool.js` — addLampPool
- `app/public/data/viaducts.json` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- app/public/data/viaducts.json：盐湖区核心高架与立交矢量走廊
- Phase 2 (e66679f)：左右护栏灯臂均向内悬挑至桥面，光斑宽度钳制在 sp.w-1.2 m 内且强度 k=1.35

## 已知缺口
- 2060S p2_02 补拍复核左侧草坪零漏光与桥面照明

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | 8cbb5d9 | PR #38 合入 3D 高架桥几何、匝道连接与护栏性能优化 |
| v2 | 2026-12-15 | efcbde7 | Phase 2 将高架桥路灯接入 lightpool.js 夜间地面/桥面光斑 |
| v3 | 2026-12-16 | e66679f | 修正右侧灯臂与 addLampPool 180° 反向问题并将光斑横向直径严格锁死在沥青桥面宽度内 |
