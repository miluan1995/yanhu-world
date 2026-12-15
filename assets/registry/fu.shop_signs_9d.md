# 9D 运城分街区 200 条本土商铺招牌 · `fu.shop_signs_9d`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/city-phase2-night-commerce-skyline / efcbde7 |
| 开关 | 默认开启 |
| 面数 hi / lo | 数据集 200 条（5 街区×40 条） |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 2060S 实拍验证商圈与老街招牌视觉差异 |

## 源文件
- `app/src/modules/storefronts.js` — classifyCorridor, pickCorridorSign, init
- `app/public/data/yanhu_shop_signs_200.json` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- G任务9D 产出：67,836 B 去敏本土商铺文案与配色库

## 已知缺口
- 待 2060S p2_03 实拍核对夜间自发光色温与街区区分度

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-15 | efcbde7 | 接入 yanhu_shop_signs_200.json 与 storefronts.js 分街区选配与双行渲染 |
