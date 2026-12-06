# 空调外机 · `bm.ac_unit`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / f887184 |
| 开关 | 默认 |
| 面数 hi / lo | 467 / 12 |
| draws | 1 |
| LOD 距离 (m) | camera ring (KIT_R 220 m) |
| 尺寸 | {"w": [0.78, 0.95], "h": [0.54, 0.7], "d": [0.24, 0.41]} |
| 变体 | 1p, 2p, cover_box |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | — |

## 源文件
- `app/src/bldgkit.js` 
- `app/public/tex/streets/kit_props.glb` 

## 纹理
- app/public/tex/streets/kit_c.webp + kit_n.webp · slot ac · 1024 · ? B · 许可 CC0 CGBookcase/ambientCG photo tiles (CREDITS streets-2)

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- skill Chinese residential numbers
- 运城市政府令第2号(2019) §11(三) 空调外机统一样式美化遮挡 → cover_box variant (inferred)

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
