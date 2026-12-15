# 10E 脱敏清洗公园/小区/雨棚/车棚 625 处锚点包 · `bm.s3_10e_anchors`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / e66679f |
| 开关 | 默认开启 |
| 面数 hi / lo | 总锚点 531（原 266 + 10E 265） |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S p2_04 实拍验图核对小区院门开敞进深 |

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
- 分布：estate_gate 85 / park_pavilion_set 23 / ebike_shed 54 / unit_canopy 51 / estate_wall_4m 299 / school_gate_court 19
- 几何规则 (e66679f)：大门与围墙距建筑外墙 >=6 m，大门前后两侧 4.5–8.5 m 纵深均需开敞无楼体堵门

## 已知缺口
- 2060S p2_04 实拍复核开敞小区院门（润鑫佳苑）零堵门穿模

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | efcbde7 | 运行 merge_10e_anchors.mjs 合并清洗后 359 处 10E 锚点并通过 s3campus.test.js 5/5 测试 |
| v2 | 2026-12-16 | e66679f | 新增 >=6 m 退距与大门双向院落净空硬筛选（剔除 41 处贴墙商铺门口与 1 处堵门锚点，保留 265 处高质量 10E 锚点） |
