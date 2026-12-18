# S3 校园/小区自研程序化 4×4 PBR 贴图集 · `tex.campus_pbr_atlas`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 贴图图集 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | fix/completed-quality-pass-1217 / c8799e9 |
| 开关 | 默认开启（?s3tex=0 回退纯顶点色） |
| 面数 hi / lo | — |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 同机位前后对比图审阅通过后随分支合入 main |

## 源文件
- `tools/assets/build_campus_pbr_atlas.py` — main
- `app/src/modules/s3campus.js` — initS3Campus

## 纹理
- app/public/tex/campus_atlas_c.webp · slot albedo · 1024x1024 · 35206 B · 许可 本项目自研 Python NumPy/Pillow 纯程序化生成（MIT / 零 AI 生图、零外部照片）
- app/public/tex/campus_atlas_n.webp · slot normal · 1024x1024 · 57664 B · 许可 本项目自研 Python NumPy/Pillow 纯程序化生成（MIT / 零 AI 生图、零外部照片）
- app/public/tex/campus_atlas_mr.webp · slot metalness_roughness · 1024x1024 · 15616 B · 许可 本项目自研 Python NumPy/Pillow 纯程序化生成（MIT / 零 AI 生图、零外部照片）

## Lookdev
- 镜头: qp_01_s3_school_gate, qp_02_s3_park_pavilion
- 最新运行: —
- 图: —

## 真实规格/参照
- 1024x1024 WebP x3 (105.9 KB total), flipY=false, 16 cells aligned with S3 GLB TEXCOORD_0

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-17 | c8799e9 | 纯程序化生成 4×4 砖石/瓦片/木柱/球场/玻璃/烤漆 PBR 图集替换 S3 无贴图灰素模 |
