# 10A 星河/吾悦商业综合体 · `lm.10a_commercial_mall`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/s4-10a-landmarks-batch2 / 468598b |
| 开关 | 默认开启（?lm10a=0 回退） |
| 面数 hi / lo | 2016 / 402 |
| draws | — |
| LOD 距离 (m) | 0..220m LOD0 / 220..950m LOD1 (外圈 2400m 流式加载) |
| 尺寸 | {"w": 44.0, "h": 25.78, "d": 26.3} |
| 尺寸来源 | G10A manifest.json measured bbox_xyz_m |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 待用户审图批准后开 PR 合入 main |

## 源文件
- `app/public/models/lm10a/lm_commercial_mall_lod0.glb` 
- `app/public/models/lm10a/lm_commercial_mall_lod1.glb` 
- `app/public/data/lm10a_landmarks_placements.json` 
- `app/src/modules/wave1_hero_buildings.js` — mountWave1HeroBuildings

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务10A 交付（lod0 266.7 KB / lod1 249.7 KB，1 材质，+Z 正面，worldMinY=0，LOD1≈20%）

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-16 | — | 云盘 G/out 10A manifest.json 验收归档入总台账 |
| v2 | 2026-12-16 | 468598b | 完成 10A GLB 落位、-Z 正立面朝向/OBB白模清理修复与 2060S 6 机位实拍验图：吾悦广场 (-1413, -6371) 与星河新天地 (100, -3250) |
