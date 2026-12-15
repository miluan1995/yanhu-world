# 造型球(红叶石楠球/金叶女贞球/大叶黄杨毛球) · `ve.topiary_ball`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | veg-integrate / 16fca46 |
| 开关 | veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.hongye_shinan / ve.jinsen_nvzhen 单丛 (钟楼花盆 + 公园): 红叶石楠球 / 金叶女贞球, 实例化 (每种 3 draws); lab: topiarylab.html |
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

## 纹理
- (运行时 canvas) hedge3 leafAtlas 512² · slot leaf · [512, 512] · 0 B · 许可 own-procedural

## Lookdev
- 镜头: topiarylab 2m, 15m, 80m, macro, dusk
- 最新运行: local SwiftShader 2026-12-14
- 图: ws:work/veg-kit-3/veg_kit3_balls.jpg

## 真实规格/参照
- 运城 2024 中心城区补栽采购: 红叶石楠球 净球 冠幅 1.2 m / 1.0 m; 大叶黄杨毛球 冠幅 0.8 m
- 常见要求: 高≈冠幅, 球形饱满, 不脱脚, 落地起蓬

## 已知缺口
- 每球 2 draws, 接入场景前需合批成 InstancedMesh
- 35 m LOD 切换略跳色
- 未接入场景

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-14 | 16fca46 | 新建: hedge3 枝叶壳 + 球形, 3 种, lab · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
