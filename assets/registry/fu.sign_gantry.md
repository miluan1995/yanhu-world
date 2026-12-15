# 门架标志 · `fu.sign_gantry`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | main 上 flag 后（默认关） (`live_flag`) |
| main 上版本 | v3 |
| 分支 / 提交 | main / da3de30 |
| 开关 | ?sl=1&bgrade=1 (默认关, stab-1) |
| 面数 hi / lo | 400 / 40 |
| draws | 2 |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"span": [20, 40], "clr": 5.5} |
| 变体 | guideG |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 补作者与贴图来源；用户审片后再决定是否默认开 |

## 源文件
- `app/public/models/furniture/fu_sign_gantry_rig.glb` — Gantry_Frame, Gantry_TrussSpan, SignBoard_L, SignBoard_R
- `app/src/modules/bgrade_interact.js` — makeRoadSignTexture, initBGradeInteract

## 纹理
- — · slot canvas · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- GB 5768.2 【估 span】

## 已知缺口
- 来源：Blender 3.4 程序化（Khronos Blender I/O v3.4.50，多部件命名网格），作者待核、贴图来源待核、许可待作者确认（asset-audit-1213）
- 待按全城主干道路口表批量布设

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | b2f8558 | B档动态换字龙门架入库：保留镀锌立柱、重做干净桁架、拆分独立SignBoard_L/R并接入CanvasTexture换字脚本 |
| v3 | 2026-12-13 | da3de30 | da3de30 换入的 v2 做旧版（Blender 3.4 程序化，md5 = Drive weathered_glb）；stab-1 更正登记：来源为 Blender 3.4 程序化，作者待核，flag 后默认关 |
