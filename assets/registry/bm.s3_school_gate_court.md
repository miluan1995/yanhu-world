# S3 校门与门前广场 · `bm.s3_school_gate_court`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v3 |
| 分支 / 提交 | fix/completed-quality-pass-1217 / c8799e9 |
| 开关 | 默认开 (?s3=0 关，?s3tex=0 退回灰素模) |
| 面数 hi / lo | 732 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 前后对比图经用户批准后合入 main |

## 源文件
- `app/public/models/s3/s3_school_gate_court.glb` 
- `app/src/modules/s3campus.js` 

## 纹理
- app/public/models/s3/s3_school_gate_court.glb · slot — · — · 18896 B · 许可 本项目自建 Blender 写实 PBR 资产（CREDITS 登记 MIT；G任务9A 交付）
- app/public/tex/campus_atlas_c.webp · slot campus_atlas_4x4 · 1024x1024 · 35206 B · 许可 本项目自研程序化 PBR（tex.campus_pbr_atlas，MIT）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:272 · 本项目自建 Blender 写实 PBR 资产（CREDITS 登记 MIT；G任务9A 交付）

## 已知缺口
- 【待核】仓库无原始 .blend/生成脚本，“自建”无法复核
- 面数为 GLB accessor 实测（未计实例化），仓库无记载

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-13 | 18f7fe2 | 随 18f7fe2 入 main（当时对玩家默认开）；2026-12-13 stab-1 补登记，flag 改为默认关 |
| v2 | 2026-12-13 | 33eb572 | tex.s3_trim 撤出：去掉 GLB 内嵌的 3 张 38 B 同名占位图（仅 JSON 块，几何不变，tris 实测不变）；运行时材质改为无贴图程序化顶点色 |
| v3 | 2026-12-17 | c8799e9 | 接入自研 tex.campus_pbr_atlas (4×4 albedo/normal/MR WebP)，告别灰素模并补齐 2060S 前后对比实拍 |
