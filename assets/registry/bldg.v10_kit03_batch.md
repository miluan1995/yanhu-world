# V10批量·Kit_03简欧真石漆5小区（东郡/天茂城等89栋） · `bldg.v10_kit03_batch`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/v10-batch29-estates / 85a5734 |
| 开关 | 默认开 (?v10=0 关; 需 ?sl=1) |
| 面数 hi / lo | communities 5, buildings 89, bytes_lod0 9487880, bytes_lod1 3726656 |
| draws | 按需加载 1 份共享 PBR+Emissive 材质挂于 V10EstatesRoot（流式 2600m / LOD1 420m / 剔除 2400m） |
| LOD 距离 (m) | [420, 2400] |
| 尺寸 | {"communities": 5, "buildings": 89} |
| 尺寸来源 | tools/v10/batch_convert_v10.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | 停在 feat/v10-batch29-estates 合并门禁，待用户目视拍板后合入 main |

## 源文件
- `app/public/models/v10_estates/v10_c22_dongjun_lod0.glb` 
- `app/public/models/v10_estates/v10_c22_dongjun_lod1.glb` 
- `app/public/models/v10_estates/v10_c31_tianmaocheng_lod0.glb` 
- `app/public/models/v10_estates/v10_c31_tianmaocheng_lod1.glb` 
- `app/public/models/v10_estates/v10_c36_ouxiang_lod0.glb` 
- `app/public/models/v10_estates/v10_c36_ouxiang_lod1.glb` 
- `app/public/models/v10_estates/v10_c43_lvgu_lod0.glb` 
- `app/public/models/v10_estates/v10_c43_lvgu_lod1.glb` 
- `app/public/models/v10_estates/v10_c46_yishi_lod0.glb` 
- `app/public/models/v10_estates/v10_c46_yishi_lod1.glb` 
- `tools/v10/batch_convert_v10.py` 
- `tools/v10/build_v10_kit_textures.py` 
- `app/src/modules/v10estates.js` — initV10Estates

## 纹理
- app/public/tex/v10_kit03_c.webp · slot albedo · 2048x2048 · 118724 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_n.webp · slot normal · 1024x1024 · 35506 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_mr.webp · slot metalnessRoughness · 1024x1024 · 7178 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_e.webp · slot emissive · 1024x1024 · 3550 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: v10b_06_kit03_c04_quant_night
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 batch29 (12/12 shots, err=0, failReq=0)
- 图: ws:v10_53_communities/batch_29/sheet_v10_batch29_6kits_before_after.png

## 真实规格/参照
- 无损剔除隐藏面 + -vtf 无损浮点 UV 量化 Meshopt + 4x4 PBR/Emissive 单材质 + 自动去重重叠 S4/N0

## 已知缺口
- 保留 V10 源楼高（未按主库高度拉伸）；剩余 24 个大型小区待上传云盘

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | 85a5734 | 批量无损量化转换 5 个小区（89 栋），通过 RTX 2060 SUPER 同机位实拍对比 |
