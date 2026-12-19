# 2010s 真石漆公建化高层 19F（S4自研MIT） · `bldg.s4_hr_stonepaint_slab`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v3 |
| 分支 / 提交 | main / 5831a82 |
| 开关 | 默认开 (?s4hr=0 关; 需 ?sl=1) |
| 面数 hi / lo | 5648 / 228 |
| draws | 共享 1 份 PBR+Emissive 材质挂于 S4HighrisesRoot（流式 2400m / LOD1 380m / 剔除 2200m） |
| LOD 距离 (m) | [380, 2200] |
| 尺寸 | {"w": 28, "d": 16, "h": 60} |
| 尺寸来源 | tools/s4/build_s4_highrise_models.py |
| 变体 | lod0, lod1 |
| 研究 | — |
| 报告 | — |
| 下一步 | —（已通过 RTX 2060 SUPER LOD0 4 组实拍门禁并合入 main） |

## 源文件
- `app/public/models/s4_highrises/s4_hr_stonepaint_slab_lod0.glb` 
- `app/public/models/s4_highrises/s4_hr_stonepaint_slab_lod1.glb` 
- `tools/s4/build_s4_highrise_models.py` 
- `app/src/modules/s4highrises.js` — initS4Highrises
- `tools/s4/build_s4_from_footprints.py` 

## 纹理
- app/public/tex/s4_highrise_c.webp · slot albedo · 2048x2048 · 125350 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/s4_highrise_n.webp · slot normal · 1024x1024 · 59008 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/s4_highrise_mr.webp · slot metalnessRoughness · 1024x1024 · 19356 B · 许可 MIT (self-authored NumPy+Pillow)
- app/public/tex/s4_highrise_e.webp · slot emissive · 1024x1024 · 18178 B · 许可 MIT (self-authored NumPy+Pillow)

## Lookdev
- 镜头: s4_01_p6_curtain_slab_lod0_day, s4_02_p5_stonepaint_tile_lod0_day, s4_03_p4_civic_brick_lod0_day, s4_04_p6_night_lod0_emissive
- 最新运行: RTX 2060 SUPER LOD0 2026-12-19 (4 pairs, err=0, failReq=0)
- 图: ws:s4_highrise_before_after/sheet_s4_highrises_before_after.png

## 真实规格/参照
- MIT Blender 5.3 自研（<= 6000 tris, <= 500 KB, true LOD1, 8/8 qa_check pass）

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-19 | pending | Blender 5.3 确定性生成 stonepaint_slab LOD0/LOD1 并通过 8/8 qa_check 及 7/7 空间零冲突校验 |
| v3 | 2026-12-19 | pending | 替换为真实 OSM/GloBFP 足迹 1:1 锁位包（本类 55 / 全包 165 栋），接入 city-l2 程序化窗格与 region-ready 自动贴地 |
