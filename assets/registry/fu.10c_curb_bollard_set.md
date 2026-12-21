# 10C 花岗岩车止石与防撞柱组 · `fu.10c_curb_bollard_set`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / — |
| 开关 | 默认 |
| 面数 hi / lo | 616 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | {"w": 2.3, "h": 0.86, "d": 0.5} |
| 尺寸来源 | G10C manifest.json measured bbox_xyz_m |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 按路口/路沿隔离点位挂载实例化 |

## 源文件
- `app/public/models/s3_microprops/fu_mp_curb_bollard_set.glb` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务10C 交付（95.3 KB，1x Photoreal PBR Trim 共用，worldMinY=0）

## 已知缺口
- 独立嵌入式 trim 材质，待按路口/路沿点位挂载实例化

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-16 | — | 云盘 G/out 10C manifest.json 验收归档入总台账 |
| v1 | 2026-12-21 | main | 从云盘 s3_street_microprops_v1 落盘至 app/public/models/s3_microprops/ 并转正合入主线（保留自带嵌入式 WebP trim PBR 材质） |
