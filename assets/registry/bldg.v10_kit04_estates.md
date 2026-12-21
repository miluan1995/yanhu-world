# V10批量·Kit_04现代简约双色7小区（荟萃/现代城等144栋） · `bldg.v10_kit04_estates`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / cea3c41 |
| 开关 | 默认开 (?v10=0 关; 需 ?sl=1) |
| 面数 hi / lo | communities 12, buildings 283, bytes_lod0 41893092, bytes_lod1 16047860 |
| draws | 按需加载 1 份共享 PBR+Emissive 材质挂于 V10EstatesRoot（流式 2600m / LOD1 420m / 剔除 2400m） |
| LOD 距离 (m) | [420, 2400] |
| 尺寸 | {"communities": 12, "buildings": 283} |
| 尺寸来源 | tools/v10/batch_convert_v10.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |

## 源文件
- `app/public/models/v10_estates/v10_c15_huicui_n_lod0.glb` 
- `app/public/models/v10_estates/v10_c15_huicui_n_lod1.glb` 
- `app/public/models/v10_estates/v10_c24_huicui_s_lod0.glb` 
- `app/public/models/v10_estates/v10_c24_huicui_s_lod1.glb` 
- `app/public/models/v10_estates/v10_c26_xiandaicheng_lod0.glb` 
- `app/public/models/v10_estates/v10_c26_xiandaicheng_lod1.glb` 
- `app/public/models/v10_estates/v10_c40_zhongxin_lod0.glb` 
- `app/public/models/v10_estates/v10_c40_zhongxin_lod1.glb` 
- `app/public/models/v10_estates/v10_c41_qinshui_lod0.glb` 
- `app/public/models/v10_estates/v10_c41_qinshui_lod1.glb` 
- `app/public/models/v10_estates/v10_c45_xinrui_lod0.glb` 
- `app/public/models/v10_estates/v10_c45_xinrui_lod1.glb` 
- `app/public/models/v10_estates/v10_c48_cuilin_lod0.glb` 
- `app/public/models/v10_estates/v10_c48_cuilin_lod1.glb` 
- `app/public/models/v10_estates/v10_c09_jinxiu_s_lod0.glb` 
- `app/public/models/v10_estates/v10_c09_jinxiu_s_lod1.glb` 
- `app/public/models/v10_estates/v10_c11_chunmuyuan_lod0.glb` 
- `app/public/models/v10_estates/v10_c11_chunmuyuan_lod1.glb` 
- `app/public/models/v10_estates/v10_c12_haitian_lod0.glb` 
- `app/public/models/v10_estates/v10_c12_haitian_lod1.glb` 
- `app/public/models/v10_estates/v10_c13_jinxiu_n_lod0.glb` 
- `app/public/models/v10_estates/v10_c13_jinxiu_n_lod1.glb` 
- `app/public/models/v10_estates/v10_c42_yanhuyayuan_lod0.glb` 
- `app/public/models/v10_estates/v10_c42_yanhuyayuan_lod1.glb` 
- `tools/v10/batch_convert_v10.py` 
- `tools/v10/build_v10_kit_textures.py` 
- `app/src/modules/v10estates.js` — initV10Estates

## 纹理
- app/public/tex/v10_kit04_c.webp · slot albedo · 2048x2048 · 117638 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit04_n.webp · slot normal · 1024x1024 · 36164 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit04_mr.webp · slot metalnessRoughness · 1024x1024 · 6740 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit04_e.webp · slot emissive · 1024x1024 · 3592 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: v10b_03_kit04_c26_xiandai_day
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 batch29 (12/12 shots, err=0, failReq=0)
- 图: ws:v10_53_communities/batch_29/sheet_v10_batch29_6kits_before_after.png

## 真实规格/参照
- 无损剔除隐藏面 + -vtf 无损浮点 UV 量化 Meshopt + 4x4 PBR/Emissive 单材质 + 自动去重重叠 S4/N0

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | 85a5734 | 批量无损量化转换 7 个小区（144 栋），通过 RTX 2060 SUPER 同机位实拍对比 |
| v1 | 2026-12-21 | cea3c41 | 补录 PR #53 新增 5 个大型小区（10 个 GLB，139 栋），全套累计 12 小区 / 283 栋 |
