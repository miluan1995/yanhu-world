# parkveg v2 国槐 · `ve.pv2_guohuai`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / 1079a17 |
| 开关 | 默认开 (?pveg=0 关; ProcThreeTree) |
| 面数 hi / lo | 1594 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片/渲染门禁通过后再决定是否默认开 |

## 源文件
- `app/public/models/veg/ve_guohuai.glb` 
- `app/src/modules/parkveg.js` 

## 纹理
- app/public/models/veg/ve_guohuai.glb · slot — · — · 88824 B · 许可 本项目自建 3D 植物几何 + Nano Banana 3 AI 叶卡 Alpha（CREDITS 登记 MIT；G任务8C）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:264 · 本项目自建 3D 植物几何 + Nano Banana 3 AI 叶卡 Alpha（CREDITS 登记 MIT；G任务8C）

## 已知缺口
- 【待核】AI 叶卡是否用过照片做图生图输入
- 【待核】几何“自建”无原始文件
- pveg 会替换行道树原型（变相替换原树），需用户裁定
- 面数为 GLB accessor 实测（未计实例化），仓库无记载

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-12 | 466f1d8 | 随 466f1d8 入 main（当时对玩家默认开）；2026-12-13 stab-1 补登记，flag 改为默认关 |
| v1 | 2026-12-17 | veg-integrate 第六轮 | veg-integrate 分支：?veg2 下不再下载/使用（树池、公园 ve.guohuai 槽位改用我们的程序化城市国槐 veg2.ftKit，与瓦片行道树同一棵，避免两种国槐相邻）；?veg2=0 与 ?v2pvgh=1 仍用本 GLB。main 未变 |
