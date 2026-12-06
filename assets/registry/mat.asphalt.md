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
| 下一步 | D1/D2 shots → gate |

## 源文件
- `app/src/modules/road.js` — RD2, rd2Material, rd2AggGLSL, rd2DetailGLSL
- `app/src/modules/roadbake.js` — bakeAsphalt
- `app/src/saltlake.js` — rd4 hooks

## 纹理
- app/public/tex/asphalt_02_Diffuse.jpg / _arm / _nor_gl · slot asphalt (rd4 下停用) · 【待确认】 · 1068740 B · 许可 CC0 Poly Haven 【待确认】
- (运行时 GPU bake 2 m tile) · slot albedo+height / slope+rough · 1024² 手机 / 2048² 桌面 · ? B · 许可 own-procedural (method after night-street MIT)

## Lookdev
- 镜头: lookdev_road_2m_noon, lookdev_road_10m_noon, lookdev_road_40m_noon
- 最新运行: D2 47657194983 (D1 47657184361, DB 47657164780)
- 图: 【待下载】

## 真实规格/参照
- CJJ/T 188
- JC/T 899
- FC4 10 tx/cm (方法)

## 已知缺口
- GLSL 未本地验证 → hosted 运行待看
- lookdev_road 相机 y≈−41.0【估】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | asphalt_02 贴图路面 |
| v2 | 【待确认】 | main (RD2) | RD2 骨料/细节 shader (live) |
| v3 | 2026-12-06 | 6ef2a01 | det-road R1 GPU 烘焙 2 m 程序沥青 + R2 轮迹/曝露/裂缝封条/补丁 |
