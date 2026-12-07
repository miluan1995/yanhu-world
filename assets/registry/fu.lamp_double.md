# 双挑路灯(中央分隔带) · `fu.lamp_double`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | kit-2 / d3fac3d |
| 开关 | ?kitv=2 (默认关; merge-train-8) |
| 面数 hi / lo | 892 / 52 |
| draws | 2 |
| LOD 距离 (m) | [140, 2600] |
| 尺寸 | {"h": [10, 12], "arm": 2.45} |
| 变体 | h10, h12 |
| 研究 | — |
| 报告 | ws:work/kit-2/REPORT.md |
| 下一步 | — |

## 源文件
- `app/src/modules/furniture.js` — cobraLamp({double:true})

## 纹理
- — · slot material colour · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: f1eye_noon, f1air_noon, street_noon, street2_noon, street3_noon
- 最新运行: H 47654204992 (e4fa925, 结果未下载 【待确认】)
- 图: ws:work/kit-2/shots/G/f1eye_noon.png (G @76432bf; H 待下载)

## 真实规格/参照
- CJJ 45 中心对称 for 两幅/四幅

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | 118ba18 (rebased from 76432bf) | kit-2: 双挑 (镜像臂+灯头) 中央分隔带 h12 每 31 m (F1 129 盏) |
