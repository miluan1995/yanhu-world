# V10批量·Kit_05单位多层6小区（禹都/金地花苑等128栋） · `bldg.v10_kit05_estates`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / cea3c41 |
| 开关 | 默认开 (?v10=0 关; 需 ?sl=1) |
| 面数 hi / lo | communities 7, buildings 196, bytes_lod0 13639072, bytes_lod1 7268240 |
| draws | 按需加载 1 份共享 PBR+Emissive 材质挂于 V10EstatesRoot（流式 2600m / LOD1 420m / 剔除 2400m） |
| LOD 距离 (m) | [420, 2400] |
| 尺寸 | {"communities": 7, "buildings": 196} |
| 尺寸来源 | tools/v10/batch_convert_v10.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |

## 源文件
- `app/public/models/v10_estates/v10_c10_yudu_lod0.glb` 
- `app/public/models/v10_estates/v10_c10_yudu_lod1.glb` 
- `app/public/models/v10_estates/v10_c23_guanlv_lod0.glb` 
- `app/public/models/v10_estates/v10_c23_guanlv_lod1.glb` 
- `app/public/models/v10_estates/v10_c28_xinglin_lod0.glb` 
- `app/public/models/v10_estates/v10_c28_xinglin_lod1.glb` 
- `app/public/models/v10_estates/v10_c44_jindi_lod0.glb` 
- `app/public/models/v10_estates/v10_c44_jindi_lod1.glb` 
- `app/public/models/v10_estates/v10_c49_jinshui_lod0.glb` 
- `app/public/models/v10_estates/v10_c49_jinshui_lod1.glb` 
- `app/public/models/v10_estates/v10_c50_fengxi_lod0.glb` 
- `app/public/models/v10_estates/v10_c50_fengxi_lod1.glb` 
- `app/public/models/v10_estates/v10_c03_yuxiangyuan_lod0.glb` 
- `app/public/models/v10_estates/v10_c03_yuxiangyuan_lod1.glb` 
- `tools/v10/batch_convert_v10.py` 
- `tools/v10/build_v10_kit_textures.py` 
- `app/src/modules/v10estates.js` — initV10Estates

## 纹理
- app/public/tex/v10_kit05_c.webp · slot albedo · 2048x2048 · 74286 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit05_n.webp · slot normal · 1024x1024 · 28050 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit05_mr.webp · slot metalnessRoughness · 1024x1024 · 10838 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit05_e.webp · slot emissive · 1024x1024 · 3632 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: v10b_04_kit05_c44_jindi_s4_day
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 batch29 (12/12 shots, err=0, failReq=0)
- 图: ws:v10_53_communities/batch_29/sheet_v10_batch29_6kits_before_after.png

## 真实规格/参照
- 无损剔除隐藏面 + -vtf 无损浮点 UV 量化 Meshopt + 4x4 PBR/Emissive 单材质 + 自动去重重叠 S4/N0

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | 85a5734 | 批量无损量化转换 6 个小区（128 栋），通过 RTX 2060 SUPER 同机位实拍对比 |
| v1 | 2026-12-21 | cea3c41 | 补录 PR #53 新增 1 个大型小区（2 个 GLB，68 栋），全套累计 7 小区 / 196 栋 |
