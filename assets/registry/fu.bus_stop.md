# 公交站亭 · `fu.bus_stop`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v1.1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1.1 |
| 分支 / 提交 | main / 58c0301 |
| 开关 | ?busst=1 (默认关; &busauto=1 干道每 450 m 自动布点, 上限 85) |
| 面数 hi / lo | shelter_6 172, shelter_6+totem 236, shelter_12 196, shelter_12+totem 260 |
| draws | — |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"l": [6, 12], "h": 2.65} |
| 变体 | shelter_6, shelter_12, totem |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 实测 tris/draws; ?busauto=1 干道自动布点验收; 清掉 bus_stops_hand.json 里的 paused 字样 |

## 源文件
- `app/src/modules/busstop.js` 
- `app/src/main.js` 
- `app/public/data/bus_stops_hand.json` 
- `tools/geo/bus_stops_hand.json` 

## 纹理
- app/public/tex/city/yuncheng_bus_shelter_trim_1024_ai.png · slot trimMetal,trimStone · 1024 · 1316819 B · 许可 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） · CREDITS.md:199
- (程序化 512×256 canvas 灯箱, makeLightboxTexture) · slot lightbox · — · 0 B · 许可 本项目自写代码

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- shelter_6 / shelter_12: len 6.0 / 12.0 m, roofH 2.65 m (busstop.js buildShelter)
- 【估】 (OSM bus_stop: 2 nodes in bbox)

## 已知缺口
- tris 为按 busstop.js 几何体清点的【推断】值, 仓库未实测
- 候车亭未合批: 每亭约 14-17 次 draw【推断】
- bus_stops_hand.json 的 about 仍写 "(gap-bus-stop, paused)"

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v1.1 | 2026-12-09 | 58c0301 | gap → live_main: 58c0301 起 main 上有 ?busst=1 程序化候车亭 (eaffc9d 补 await, 41a1bd4 清注释) |
