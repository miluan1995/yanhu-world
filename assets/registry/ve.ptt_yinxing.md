# ProcThreeTree v2.20.0 银杏试点 · `ve.ptt_yinxing`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/procthreetree-pilot / 9764027 |
| 开关 | 默认开 (?ptt=0 回退 trees6.js) |
| 面数 hi / lo | 6742 / ? |
| draws | 2 |
| LOD 距离 (m) | 26 |
| 尺寸 | "H 8.5 m (preset target_height_m)" |
| 变体 | 1,  , s, e, e, d,  , (, s, e, e, d, =, 1, 0, 8, ,,  , s, u, m, m, e, r,  , g, r, e, e, n, ,,  , b, r, a, n, c, h, C, a, r, d, s, =, c, r, o, s, s, e, d, ) |
| 研究 | https://github.com/SamG-Coder/ProcThreeTree |
| 报告 | — |
| 下一步 | 目视审片通过后合入 main |

## 源文件
- `app/public/models/veg_ptt/ptt_yinxing.glb` 
- `app/src/modules/veg2.js` — preloadPttSpecies, pttGlbKit

## 纹理
- app/public/models/veg_ptt/ptt_yinxing.glb · slot albedo+alpha · 512 · 244156 B · 许可 SamG-Coder/ProcThreeTree v2.20.0 (MIT License, commit 3f0e5cf6)

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md · ProcThreeTree v2.20.0 MIT Ginkgo (Ginkgo biloba), autumn=0 summer override, gltfpack -noq -c -kn

## 已知缺口
- 等待用户目视审批改前后对比图后合入 main

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-21 | feat/procthreetree-pilot | 试点导出 Meshopt GLB 并接入 veg2.js（?ptt=0 可回退） |
