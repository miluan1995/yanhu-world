# 沥青路面材质 · `mat.asphalt`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 道路 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v2 |
| 分支 / 提交 | det-road-1 / 6ef2a01 |
| 开关 | ?rd4=1 (&rd4r2=0 关 R2) |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-road-1/RESEARCH.md |
| 报告 | ws:work/det-road-1/REPORT.md |
| 下一步 | R3: 单张打包 RGBA8 256² / 1 m tile (r 亮度 g 高度 b 粗糙 a AO) = 349 525 B ✓, 斜率由高度导数求; 删 2048²/1024² 路径; 固定 k=2.197 去 ReadPixels; 空隙密度减半, 石子 16→10–12 mm, 2 m Lsd ≤30; 补 CREDITS night-street MIT; 40 m 重拍 |

## 源文件
- `app/src/modules/road.js` — RD2, rd2Material, rd2AggGLSL, rd2DetailGLSL
- `app/src/modules/roadbake.js` — bakeAsphalt
- `app/src/saltlake.js` — rd4 hooks

## 纹理
- app/public/tex/asphalt_02_Diffuse.jpg / _arm / _nor_gl · slot asphalt (rd4 下停用) · 【待确认】 · 1068740 B · 许可 CC0 Poly Haven 【待确认】
- (运行时 GPU bake 2 m tile) · slot albedo+height / slope+rough · 1024² 手机 11 184 810 B / 2048² 桌面 44 739 242 B (2×RGBA8+mips, 实测 log 42.7 MB) · 44739242 B · 许可 own-procedural (method after night-street MIT)

## Lookdev
- 镜头: lookdev_road_2m_noon, lookdev_road_10m_noon, lookdev_road_40m_noon
- 最新运行: D2b 47657346955 (D1b 47657337316, before DB2 47657326698) — gate L23 23:52: FIX (R1 FIX, R2 pass-in-principle); 40 m re-cam DB4_40 47666954033 / D2d_40 47666964730 pending
- 图: ws:work/det-road-1/sbs_R1R2.jpg

## 真实规格/参照
- CJJ/T 188
- JC/T 899
- FC4 10 tx/cm (方法)

## 已知缺口
- lookdev_road 相机 y≈−41.0【估】
- 运行时 bake 44.7 MB (桌面) = 85× new_texture_bytes 524 288 B; 手机 21×
- R1 2 m 空隙黑点过多/石子过大 (Lsd 25.9→37.2)
- ReadPixels 均值回读 → GPU stall
- CREDITS.md 缺 night-street (MIT) 行 — 合并前必须补
- 40 m 镜头两次未对准路面 (f812eed 重拍中)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | asphalt_02 贴图路面 |
| v2 | 【待确认】 | main (RD2) | RD2 骨料/细节 shader (live) |
| v3 | 2026-12-06 | 6ef2a01 | det-road R1 GPU 烘焙 2 m 程序沥青 + R2 轮迹/曝露/裂缝封条/补丁 |
| v3 | 2026-12-06 | 6ef2a01 | gate L23 23:52 FIX: 0 GL 错误, draws/tris 不变 (363/376/378), programs +3; bake 2048² 1.7–2.7 s 44.7 MB 超预算 85×; 2 m R1 像开级配碎石 (空隙过多), 10 m R2 轮迹/补丁好 |
