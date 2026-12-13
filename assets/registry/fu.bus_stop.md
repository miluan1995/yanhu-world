# 公交站亭 · `fu.bus_stop`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | 1200 / 40 |
| draws | 2 |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"l": [6, 12], "h": 2.6} |
| 变体 | shelter_6, shelter_12 |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

## 源文件
- `app/public/models/furniture/fu_bus_stop_yuncheng_pbr.glb` — fu_bus_stop_yuncheng_pbr

## 纹理
- — · slot trim · — · 0 B · 许可 【待确认】

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 【估】 (OSM bus_stop: 2 nodes in bbox)

## 已知缺口
- stab-1 撤出：v2 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | 834ad7d | 运城公交站亭 PBR 成品入库上线 (fu_bus_stop_yuncheng_pbr.glb) |
| v3 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
