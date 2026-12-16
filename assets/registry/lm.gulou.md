# 运城鼓楼 · `lm.gulou`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v3 |
| 分支 / 提交 | main / f3bbfec |
| 开关 | 默认开（?glb=0 回退程序化） |
| 面数 hi / lo | 7232 / ? |
| draws | 13 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 14.0, "W": 14.0, "H": 24.0} |
| 尺寸来源 | app/public/data/landmarks.json LM02（通高 24 m 官方，城台 14×6 m【估】） |
| 变体 | — |
| 研究 | ws:work/lm-1/RESEARCH.md §C (gj-kit 11 件) |
| 报告 | ws:work/lm-1/REPORT.md |
| 下一步 | — |

## 源文件
- `app/public/models/landmarks/lm_gulou_yuncheng_pbr.glb` — lm_gulou_yuncheng_pbr
- `app/src/landmarks.js` — buildLandmarks
- `tools/assets/build_gap_glbs.py` — build_gulou

## 纹理
- embedded PBR · slot baseColor(brick/tile/jianbian/lattice/dougong) · 256x256 · 869888 B · 许可 own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- zh.wikipedia 运城鼓楼
- 清式斗口规则 (梁思成 卷二十八 等, 摘要)
- 大同鼓楼 (比例参照)

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — | lm-1 研究+规格 (无代码) |
| v1 | 2026-12-10 | 834ad7d | 运城鼓楼 PBR 地标成品入库上线 (lm_gulou_yuncheng_pbr.glb) |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载；鼓楼回落到 7af3c03 程序化模型 |
| v3 | 2026-12-16 | f3bbfec | 自研无第三方许可程序化 PBR 鼓楼 GLB 重建上线（tools/assets/build_gap_glbs.py + landmarks.js），gap 清零 |
