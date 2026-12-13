# 庭院/步行街灯 · `fu.lamp_garden`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | 300 / 24 |
| draws | 2 |
| LOD 距离 (m) | [140, 2600] |
| 尺寸 | {"h": [4, 6]} |
| 变体 | post_top, 仿古 |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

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
- stab-1 撤出：v2 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | 834ad7d | 运城庭院/步行街灯 PBR 清理版入库上线 (fu_lamp_garden_yuncheng_pbr_clean.glb) |
| v3 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
