# 庭院/步行街灯 · `fu.lamp_garden`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | main 上 flag 后（默认关） (`live_flag`) |
| main 上版本 | v3 |
| 分支 / 提交 | main / da3de30 |
| 开关 | ?sl=1&bgrade=1 (默认关, stab-1) |
| 面数 hi / lo | 300 / 24 |
| draws | 2 |
| LOD 距离 (m) | [140, 2600] |
| 尺寸 | {"h": [4, 6]} |
| 变体 | post_top, 仿古 |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 补作者与贴图来源；用户审片后再决定是否默认开 |

## 源文件
- `app/public/models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb` — fu_lamp_garden_yuncheng_pbr

## 纹理
- — · slot material colour · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CJJ 45 居住区人行道灯 H ≥3.5 m
- archetypes PED lamp_h 4–6

## 已知缺口
- 来源：Blender 3.4 程序化（Khronos Blender I/O v3.4.50，多部件命名网格），作者待核、贴图来源待核、许可待作者确认（asset-audit-1213）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | 834ad7d | 运城庭院/步行街灯 PBR 清理版入库上线 (fu_lamp_garden_yuncheng_pbr_clean.glb) |
| v3 | 2026-12-13 | da3de30 | da3de30 换入的 v2 做旧版（Blender 3.4 程序化，md5 = Drive weathered_glb）；stab-1 更正登记：来源为 Blender 3.4 程序化，作者待核，flag 后默认关 |
