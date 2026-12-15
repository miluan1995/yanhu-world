# 10E 脱敏清洗公园/小区/雨棚/车棚 625 处锚点包 · `bm.s3_10e_anchors`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / efcbde7 |
| 开关 | 默认开启 |
| 面数 hi / lo | 总锚点 625（原 266 + 10E 359） |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 实拍验图核对围墙、雨棚与公园亭贴地情况 |

## 源文件
- `app/src/modules/s3campus.js` — initS3Campus
- `app/public/data/s3_campus_pack.json` 
- `tools/city/merge_10e_anchors.mjs` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 分布：estate_gate 96 / park_pavilion_set 26 / ebike_shed 61 / unit_canopy 61 / estate_wall_4m 362 / school_gate_court 19

## 已知缺口
- 待 2060S p2_04 实拍复核小区大门/围墙地面贴合

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | efcbde7 | 运行 merge_10e_anchors.mjs 合并清洗后 359 处 10E 锚点并通过 s3campus.test.js 5/5 测试 |
