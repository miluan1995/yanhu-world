# 通用近景真树+远景替身套件 · `ve.tree_kit`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | veg-integrate / e66be75 |
| 开关 | veg-integrate: ?slimp / ?ftree2 默认开 (?veg2; =0 关) — 盐湖大道 4 排国槐替身 + 城区瓦片国槐近景池/替身; 另给 pv2 国槐 glb 套替身 (公园/城区) |
| 面数 hi / lo | ? / 6 |
| draws | cwroad +7 (399→406), aerial −7 (315→308) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"dbh": 0.15, "clear_stem": 2.8, "crown": 3.0} |
| 变体 | saltlake_guohuai |
| 研究 | ws:work/veg-kit-1/RESEARCH.md |
| 报告 | ws:work/veg-kit-1/REPORT.md |
| 下一步 | 用户确认后: 套到法桐/其它树种; GPU 实景复核 |

## 源文件
- `app/src/modules/fartree.js` — bakeImpostor, attachPool, ditherNear, ditherFar, ungate
- `app/src/saltlake.js` — trees (slimp block)

## 纹理
- (运行时烘焙) 3 视图图集 · slot impostor atlas · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: cwroad_noon, eye_noon, aerial_noon
- 最新运行: local SwiftShader 2026-12-13
- 图: ws:work/veg-kit-1/cmp_cwroad_noon.jpg

## 真实规格/参照
- 跨湖大道 2700 株国槐 (运城晚报 2023-04)
- 运城 2024 补栽采购: 国槐 胸径15cm 分枝点2.8m 冠幅3m

## 已知缺口
- cwroad draws +7 略超 T3 的 ≤+6 (aerial −7)
- GPU 实景未拍(Colab 无 GPU WebGL)
- eye 机位基线在 SwiftShader 下树冠不出(27 GL 错误),新旧都受影响
- 基线问题(非本改动): 远处树冠卡片 alpha mip 消失, 远看像光杆; 开启后由替身补上

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-13 | e66be75 | ftree2 抽成通用套件, 套到盐湖大道国槐 ?slimp=1 · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
