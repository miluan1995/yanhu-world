# M4 充电站低模（CC0） · `fu.charge_station`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | city-landmarks-glb-1209 / 5a526bf |
| 开关 | ?glbkit=1 (默认关) |
| 面数 hi / lo | 636 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 跑渲染门禁后合 main; 补 glbkit SPECS 条目或从 CREDITS 撤下 |

## 源文件
- `app/src/modules/glbkit.js` 
- `app/public/models/m4/posto_recarga_opt.glb` 

## 纹理
- app/public/models/m4/posto_recarga_opt.glb · slot 无贴图 · — · 46660 B · 许可 kayquer/kit-cidade-lowpoly CC0-1.0（经 tools/blender/blender_m4_optimize_glb.py 归底优化）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:215-222 · kayquer/kit-cidade-lowpoly CC0-1.0（经 tools/blender/blender_m4_optimize_glb.py 归底优化）

## 已知缺口
- 分支未合 main, 渲染门禁未跑
- 面数为 GLB accessor 实测, 仓库无记载
- glbkit 无 SPECS 条目 → 从不挂载

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-09 | 5a526bf | 随 5a526bf 挂载到 city-landmarks-glb-1209 (未合 main) |
