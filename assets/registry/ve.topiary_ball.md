# 造型球(红叶石楠球/金叶女贞球/大叶黄杨毛球) · `ve.topiary_ball`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | veg-integrate / 9c6f603 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.hongye_shinan / ve.jinsen_nvzhen 单丛 (钟楼花盆 + 公园): 红叶石楠球 / 金叶女贞球, 实例化 (每种 3 draws); ?v2topi=1 = v1 暗色 (aba1a94); ?veg2=0 = 备份; lab: topiarylab.html |
| 面数 hi / lo | 2388 / 224 |
| draws | 2 近 / 1 远 每球 (lab 未合批) |
| LOD 距离 (m) | [35, None] |
| 尺寸 | {"红叶石楠球": {"d": 1.2, "h": 1.1}, "金叶女贞球": {"d": 1.2, "h": 1.1}, "大叶黄杨毛球": {"d": 0.8, "h": 0.75}} |
| 变体 | hongye_shinan, jinsen_nvzhen, ball_1m |
| 研究 | ws:work/veg-kit-3/RESEARCH.md |
| 报告 | ws:work/veg-kit-3/REPORT.md |
| 下一步 | 用户确认后合批并接入公园/路口节点 (flag) |

## 源文件
- `app/src/modules/topiary.js` — makeBall, BALLS
- `app/src/modules/hedge3.js` — leafAtlas, SPECIES
- `app/src/modules/vegflags.js` — TOPI_V2

## 纹理
- (运行时 canvas) hedge3 leafAtlas 512² · slot leaf · [512, 512] · 0 B · 许可 own-procedural

## Lookdev
- 镜头: topiarylab 15m / 15m farall=1 / 2m (noon) 对比 ?v2topi=1; 公园 n0park (Colab T4, vi_20261217d)
- 最新运行: local SwiftShader 2026-12-17 (ws:work/veg-integrate/lab_park/r5, r6), GL 0
- 图: ws:work/veg-integrate/lab_park/lab_park_mont.jpg; ws:work/veg-integrate/cmp_park_gpu4.jpg

## 真实规格/参照
- 运城 2024 中心城区补栽采购: 红叶石楠球 净球 冠幅 1.2 m / 1.0 m; 大叶黄杨毛球 冠幅 0.8 m
- 常见要求: 高≈冠幅, 球形饱满, 不脱脚, 落地起蓬

## 已知缺口
- 已接入 (veg-integrate 实例化, 每种 3 draws)
- 35 m LOD 切换: lab 中 v2 远景椭球比近景壳略亮略饱和
- v2 调色只在 lab (SwiftShader) 与一张 T4 n0park 上核对

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-14 | 16fca46 | 新建: hedge3 枝叶壳 + 球形, 3 种, lab · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
| v2 | 2026-12-17 | 9c6f603 | veg-integrate 公园调色: n0park 里造型球太暗 → 球专用夏季叶色 + 浅 AO + 远景椭球提亮; 几何/面数不变; ?v2topi=1 = v1 |
