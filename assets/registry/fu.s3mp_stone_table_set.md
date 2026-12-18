# 公园花岗岩石桌石凳组（10C自研MIT） · `fu.s3mp_stone_table_set`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 街具 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/s3-10c-microprops / 8ba7884 |
| 开关 | 默认开 (?s3mp=0 关; 需 ?s3=1) |
| 面数 hi / lo | 500 / 500 |
| draws | 按需共享 1 份 PBR 材质挂于 S3CampusRoot |
| LOD 距离 (m) | [220, None] |
| 尺寸 | {"w": 1.8, "d": 1.8, "h": 0.76} |
| 尺寸来源 | tools/s3/build_10c_microprops.py |
| 变体 | lod0 |
| 研究 | — |
| 报告 | — |
| 下一步 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |

## 源文件
- `app/public/models/s3_microprops/fu_mp_stone_table_set.glb` 
- `tools/s3/build_10c_microprops.py` 
- `app/src/modules/s3campus.js` — spawnMicroprop

## 纹理
- app/public/tex/s3_microprops_c.webp · slot albedo · 1024x1024 · 18240 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/s3_microprops_n.webp · slot normal · 1024x1024 · 32416 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/s3_microprops_mr.webp · slot metalnessRoughness · 1024x1024 · 8774 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: mp_01_estate_gate_life, mp_02_park_rest_set, mp_03_street_commercial_kit, mp_04_ebike_hydrant
- 最新运行: RTX 2060 SUPER 2026-12-18 (err=0, failReq=0)
- 图: ws:s3_10c_microprops_before_after/sheet_s3_10c_microprops_before_after.png

## 真实规格/参照
- MIT Blender 5.3 自研（<= 800 tris, <= 80 KB, worldMinY=0, 零商标）

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-18 | 8ba7884 | Blender 5.3 确定性生成 fu_mp_stone_table_set.glb (500 tris, 30136 B) |
