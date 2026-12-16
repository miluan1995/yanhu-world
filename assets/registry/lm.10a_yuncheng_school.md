# 10A 运城/康杰中学主教学楼 · `lm.10a_yuncheng_school`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/s4-10a-landmarks-batch2 / a56bb98 |
| 开关 | 默认开启（?lm10a=0 回退） |
| 面数 hi / lo | 4224 / 844 |
| draws | — |
| LOD 距离 (m) | 0..110m LOD0 / 110..950m LOD1 (外圈 2400m 流式加载) |
| 尺寸 | {"w": 42.0, "h": 27.02, "d": 20.6} |
| 尺寸来源 | G10A manifest.json measured bbox_xyz_m |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 6 机位实拍验图通过后推 PR 并入 main |

## 源文件
- `app/public/models/lm10a/lm_yuncheng_school_lod0.glb` 
- `app/public/models/lm10a/lm_yuncheng_school_lod1.glb` 
- `app/public/data/lm10a_landmarks_placements.json` 
- `app/src/modules/wave1_hero_buildings.js` — mountWave1HeroBuildings

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务10A 交付（lod0 300.7 KB / lod1 262.7 KB，1 材质，+Z 正面，worldMinY=0，LOD1≈20%）

## 已知缺口
- 待 2060S 同机位前后对比验图

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-16 | — | 云盘 G/out 10A manifest.json 验收归档入总台账 |
| v2 | 2026-12-16 | a56bb98 | 从云盘 G/out 拉取 LOD0/LOD1 GLB 并完成路网/盐湖岸线零碰撞落位：运城中学 (2779, -2834) 与康杰中学 (4010, -9575) |
