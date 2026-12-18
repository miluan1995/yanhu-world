# 运城盐湖游禽（大天鹅/绿头鸭/灰雁/骨顶鸡等，MIT animaJS far 关节包） · `bio.wildlife_waterbirds_far`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 生态 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/weather-wildlife-phase1 / 73ce5bd |
| 开关 | 默认开 (?wildlife=0 关闭; 需 ?sl=1) |
| 面数 hi / lo | 2118 / 1092 |
| draws | 按物种 InstancedMesh 分批提交（1–6 draws/群落） |
| LOD 距离 (m) | [280, None] |
| 尺寸 | {"mute_swan_span": 2.28, "mallard_span": 0.88} |
| 尺寸来源 | maxliebscher/animaJS v0.5.0 metric species metadata (scenes[].extras) |
| 变体 | mute-swan, mallard |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片同意后随 feat/weather-wildlife-phase1 并入 main |

## 源文件
- `app/public/models/wildlife/animals-waterbirds-far.glb` — mute-swan, mallard

## 纹理
- 无

## Lookdev
- 镜头: ww_03_plaza_birds, ww_04_saltlake_waterbirds, ww_05_park_fireflies_night
- 最新运行: RTX 2060 SUPER 2026-12-18 (err=0, failReq=0)
- 图: ws:weather_wildlife_before_after/sheet_weather_wildlife_before_after.png

## 真实规格/参照
- MIT License (maxliebscher/animaJS v0.5.0); 文件大小 433264 B; 运城盐湖观景平台外侧开阔镜面水域 (water_level -44.25 m)：大天鹅与绿头鸭贴水游弋及倒影

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-18 | 73ce5bd | 接入 MIT animaJS far 关节包 (animals-waterbirds-far.glb, 433264 B) 并完成 RTX 2060 SUPER 改前/改后实拍验收 |
