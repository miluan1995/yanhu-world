# 沥青路面材质 · `mat.asphalt`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 道路 |
| 最新版本 | **v4** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | main / 9b331b8 |
| 开关 | ?rd5=1 (默认关; &rd5t=iq 手机 2-tap) |
| 面数 hi / lo | — |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-road-1/RESEARCH.md |
| 报告 | ws:work/det-road-1/REPORT.md |
| 下一步 | 默认开评估 (12-shot 无破坏 + 用户眼看) ; 封条 R5+ |

## 源文件
- `app/src/modules/road.js` — RD2, rd2Material, rd2AggGLSL, rd2DetailGLSL
- `app/src/modules/roadtile.js` — rd5 packed tile, rd5HeadGLSL, rd5SurfaceGLSL, rd5RoughGLSL
- `app/src/saltlake.js` — rd5 hooks

## 纹理
- app/public/tex/asphalt_02_Diffuse.jpg / _arm / _nor_gl · slot asphalt (rd4 下停用) · 【待确认】 · 1068740 B · 许可 CC0 Poly Haven 【待确认】
- (运行时 CPU 生成 rd5 tile) · slot packed albedo/height/rough/cavity · 256² RGBA8 + mips · 349524 B · 许可 own-procedural (hex-tiling after Mikkelsen 2022 MIT)

## Lookdev
- 镜头: lookdev_road_2m_noon, lookdev_road_6m_noon, lookdev_road_15m_noon, lookdev_road_40m_noon
- 最新运行: R5off 47779945963 / R5on 47779962520 / R5iq 47779979214 (hosted) PASS: 2 m Lsd 26.7 (≤30), 6 m L50 117.6 vs 118.5, 15 m 115.6 vs 115.4, 40 m 113.6 vs 113.5, GL 0, 15/40 m 无网格; push gate 47802376562 green @9b331b8
- 图: ws:work/det-road-1/sbs_R5.jpg

## 真实规格/参照
- CJJ/T 188
- JC/T 899
- FC4 10 tx/cm (方法)

## 已知缺口
- 默认关 (?rd5=1), main 上仍为 v2 RD2
- R5on 近景比 RD2 更平 (照片裂缝/颜色在 rd5 下停用)【推断, 来自 sbs_R5】
- 封条 (seals) 本轮未加
- Heitz 方差保持混合未用 (论文未读)
- lookdev_road 相机 y≈−41.0【估】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | asphalt_02 贴图路面 |
| v2 | 【待确认】 | main (RD2) | RD2 骨料/细节 shader (live) |
| v3 | 2026-12-06 | 6ef2a01 | det-road R1 GPU 烘焙 2 m 程序沥青 + R2 轮迹/曝露/裂缝封条/补丁 |
| v3 | 2026-12-06 | 6ef2a01 | gate L23 23:52 FIX: 0 GL 错误, draws/tris 不变 (363/376/378), programs +3; bake 2048² 1.7–2.7 s 44.7 MB 超预算 85×; 2 m R1 像开级配碎石 (空隙过多), 10 m R2 轮迹/补丁好 |
| v4 | 2026-12-07 | 9b331b8 | det-road-1b R1–R4 ?rd5=1: 256² 打包 tile 349 524 B, hex-tiling/IQ, 世界色调, 补丁; R5 PASS; FF 进 main (默认关) |
