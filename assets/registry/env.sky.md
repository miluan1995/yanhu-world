# 天空穹顶/大气 · `env.sky`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 天空 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | sky-1e / 0d400b5 |
| 开关 | ?sky2=1&s2apfix=1 (+s2aodv=1, s2ag=0) |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-sky-1/RESEARCH.md |
| 报告 | ws:work/sky-1e/REPORT.md |
| 下一步 | F1 s2apfix gate |

## 源文件
- `app/src/lighting.js` — skyAt, ATMO, viewOverride
- `app/src/sun.js` — sunPosition, beijingNow
- `three/addons Sky.js (main 穹顶)` 

## 纹理
- (运行时 LUT, RGBA HalfFloat) · slot transmittance/sky-view/AP · 【待确认】 · ? B · 许可 own-procedural

## Lookdev
- 镜头: causeway_noon, platform_noon, aerial_noon, aerial_haze_noon
- 最新运行: F1 47654431031 (s2apfix, 待判)
- 图: ws:work/sky-1e/shots/X1/platform_noon.png

## 真实规格/参照
- Hillaire 2020 LUT 大气 (sky-1)
- Neckel 临边昏暗系数 (det-sky-1)

## 已知缺口
- sky-1e gate FAIL (IMPOSSIBLE #47, 近地 +35–40 级) → s2apfix F1 47654431031 待判
- det-sky-1: Sky.js 日盘 2× 过大+硬边, bloom, aureole 欠采样 (S-G1–G9)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | three Sky.js + lighting.js skyAt (live) |
| v2 | 2026-12-06 | fe52f97→b2b7529/35577de/0d400b5 | sky-1 LUT 大气; sky-1e GL 修复 + AOD 上限; sky-1h AP 0.5→1.5 km 渐入 + 镜像不画穹顶 |
