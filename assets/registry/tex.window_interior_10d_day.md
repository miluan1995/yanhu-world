# 10D 运城昼间 4x4 室内视差窗景备份图集 (住宅+商圈) · `tex.window_interior_10d_day`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 纹理图集 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / — |
| 开关 | ?iwin10d=0 关闭 |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 按白昼反光效果决定是否将 atlasesDay 联动进白天视差渲染通道 |

## 源文件
- `app/public/tex/windows/res_interior_day.webp` 
- `app/public/tex/windows/comm_interior_day.webp` 
- `app/src/windows.js` — window10dConfig

## 纹理
- app/public/tex/windows/res_interior_day.webp · slot interior_day_4x4 · 1024 · 149812 B · 许可 MIT (G10-10D project asset)
- app/public/tex/windows/comm_interior_day.webp · slot interior_day_4x4 · 1024 · 206180 B · 许可 MIT (G10-10D project asset)

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- res_interior_day.webp (149,812 B) + comm_interior_day.webp (206,180 B)
- 与夜间版 res_interior_night.webp / comm_interior_night.webp 格位像素级严丝合缝

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-16 | — | 云盘 G/out 10D 昼间 4x4 图集补录归档 |
| v1 | 2026-12-21 | main | 合入主线并配置 window10dConfig().atlasesDay，测试与构建通过 |
