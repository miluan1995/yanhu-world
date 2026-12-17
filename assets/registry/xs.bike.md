# 非机动车道 · `xs.bike`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 道路断面 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / 62517d9 |
| 开关 | 默认开 (?xsec=0 关) |
| 面数 hi / lo | per_2m 2 |
| draws | 0 |
| LOD 距离 (m) | ribbon |
| 尺寸 | {"w": [2.5, 4.5]} |
| 变体 | asphalt_marked |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | —（已合入 main 并通过单测） |

## 源文件
- `app/src/modules/xsec_kit.js` 

## 纹理
- app/public/tex/streets/kit_c.webp + kit_n.webp · slot road · 1024 · ? B · 许可 CC0 CGBookcase/ambientCG photo tiles (CREDITS streets-2)

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CJJ 37 §5.3.3
- CJJ 193 §5.3.2

## 已知缺口
- 未实现 (gap)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v1 | 2026-12-16 | 62517d9 | 台账核验转正为 live_main（代码/模型已在 main 上线并过测） |
