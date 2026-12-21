# V10批量·Kit_02新中式禅意3小区（御溪苑等108栋） · `bldg.v10_kit02_estates`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / cea3c41 |
| 开关 | 默认开 (?v10=0 关; 需 ?sl=1) |
| 面数 hi / lo | communities 11, buildings 432, bytes_lod0 57239996, bytes_lod1 21241232 |
| draws | 按需加载 1 份共享 PBR+Emissive 材质挂于 V10EstatesRoot（流式 2600m / LOD1 420m / 剔除 2400m） |
| LOD 距离 (m) | [420, 2400] |
| 尺寸 | {"communities": 11, "buildings": 432} |
| 尺寸来源 | tools/v10/batch_convert_v10.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |

## 源文件
- `app/public/models/v10_estates/v10_c20_yuxi_lod0.glb` 
- `app/public/models/v10_estates/v10_c20_yuxi_lod1.glb` 
- `app/public/models/v10_estates/v10_c34_yuze_lod0.glb` 
- `app/public/models/v10_estates/v10_c34_yuze_lod1.glb` 
- `app/public/models/v10_estates/v10_c37_hanlin_lod0.glb` 
- `app/public/models/v10_estates/v10_c37_hanlin_lod1.glb` 
- `app/public/models/v10_estates/v10_c00_huangjinshuian_lod0.glb` 
- `app/public/models/v10_estates/v10_c00_huangjinshuian_lod1.glb` 
- `app/public/models/v10_estates/v10_c14_xinhemingdu_lod0.glb` 
- `app/public/models/v10_estates/v10_c14_xinhemingdu_lod1.glb` 
- `app/public/models/v10_estates/v10_c25_yuqinyuan_lod0.glb` 
- `app/public/models/v10_estates/v10_c25_yuqinyuan_lod1.glb` 
- `app/public/models/v10_estates/v10_c27_ziwei_lod0.glb` 
- `app/public/models/v10_estates/v10_c27_ziwei_lod1.glb` 
- `app/public/models/v10_estates/v10_c30_yayuan_d_lod0.glb` 
- `app/public/models/v10_estates/v10_c30_yayuan_d_lod1.glb` 
- `app/public/models/v10_estates/v10_c32_chunyuan_a_lod0.glb` 
- `app/public/models/v10_estates/v10_c32_chunyuan_a_lod1.glb` 
- `app/public/models/v10_estates/v10_c33_junyuan_c_lod0.glb` 
- `app/public/models/v10_estates/v10_c33_junyuan_c_lod1.glb` 
- `app/public/models/v10_estates/v10_c35_xiuyuan_b_lod0.glb` 
- `app/public/models/v10_estates/v10_c35_xiuyuan_b_lod1.glb` 
- `tools/v10/batch_convert_v10.py` 
- `tools/v10/build_v10_kit_textures.py` 
- `app/src/modules/v10estates.js` — initV10Estates

## 纹理
- app/public/tex/v10_kit02_c.webp · slot albedo · 2048x2048 · 121308 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit02_n.webp · slot normal · 1024x1024 · 36332 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit02_mr.webp · slot metalnessRoughness · 1024x1024 · 7732 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit02_e.webp · slot emissive · 1024x1024 · 3460 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: v10b_02_kit02_c20_yuxi_day
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 batch29 (12/12 shots, err=0, failReq=0)
- 图: ws:v10_53_communities/batch_29/sheet_v10_batch29_6kits_before_after.png

## 真实规格/参照
- 无损剔除隐藏面 + -vtf 无损浮点 UV 量化 Meshopt + 4x4 PBR/Emissive 单材质 + 自动去重重叠 S4/N0

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | 85a5734 | 批量无损量化转换 3 个小区（108 栋），通过 RTX 2060 SUPER 同机位实拍对比 |
| v1 | 2026-12-21 | cea3c41 | 补录 PR #53 新增 8 个大型小区（16 个 GLB，324 栋），全套累计 11 小区 / 432 栋 |
