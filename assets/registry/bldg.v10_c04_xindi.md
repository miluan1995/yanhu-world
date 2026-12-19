# V10试点·鑫地理想城24栋（Kit_03简欧真石漆） · `bldg.v10_c04_xindi`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/v10-batch29-estates / 85a5734 |
| 开关 | 默认开 (?v10=0 关; 需 ?sl=1) |
| 面数 hi / lo | 118748 / 45172 |
| draws | 共享 1 份 PBR+Emissive 材质挂于 V10EstatesRoot（流式 2600m / LOD1 420m / 剔除 2400m） |
| LOD 距离 (m) | [420, 2400] |
| 尺寸 | {"w": 454, "d": 345, "h": 62} |
| 尺寸来源 | tools/v10/convert_v10_community.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | 随 feat/v10-batch29-estates 停在合并门禁待用户拍板上线量化版 |

## 源文件
- `app/public/models/v10_estates/v10_c04_xindi_lod0.glb` 
- `app/public/models/v10_estates/v10_c04_xindi_lod1.glb` 
- `app/public/data/v10_estates_pack.json` 
- `tools/v10/convert_v10_community.py` 
- `tools/v10/build_v10_kit_textures.py` 
- `app/src/modules/v10estates.js` — initV10Estates

## 纹理
- app/public/tex/v10_kit03_c.webp · slot albedo · 2048x2048 · 118724 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_n.webp · slot normal · 1024x1024 · 35506 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_mr.webp · slot metalnessRoughness · 1024x1024 · 7178 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/v10_kit03_e.webp · slot emissive · 1024x1024 · 3550 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: v10_01_c04_aerial_day, v10_02_c04_closeup_s4dedup_day, v10_03_c04_aerial_night
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 batch29 night regression (em=0.989, err=0, failReq=0)
- 图: ws:v10_53_communities/batch_29/sheet_v10_batch29_6kits_before_after.png

## 真实规格/参照
- 无损剔除隐藏面 + 4x4 PBR/Emissive 单材质 + 自动去重重叠 S4

## 已知缺口
- V10 源楼高普遍低于 city_p/tower_heights 约 10-30%，需确认是否保留源高度

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | ee1e61a | 完成 id 04 鑫地·理想城 24 栋无损转模、Kit_03 去白重上色、自动去重 s4hr-044/064 与 RTX 2060 SUPER 3 组日夜实拍 |
| v2 | 2026-12-19 | 38f5f95 | 精修暖驼砂岩/深古铜配色、屋顶重映射深灰防水卷材、初夜发光曲线提至 0.989、无损锐边共享顶点压降 LOD0 至 6.35 MB（118,748 tris）并通过 3 组 RTX 2060 SUPER 重拍 |
| v3 | 2026-12-19 | 85a5734 | gltfpack 无损浮点 UV 量化压缩（LOD0 6.35 MB→2.26 MB、LOD1 2.30 MB→0.89 MB，-64%），初夜回归 em=0.989 零回退（线上仍为已合入的 v2 @ 38f5f95） |
