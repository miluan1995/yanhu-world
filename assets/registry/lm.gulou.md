# 运城鼓楼 · `lm.gulou`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v2** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/lm-1/RESEARCH.md §C (gj-kit 11 件) |
| 报告 | ws:work/lm-1/REPORT.md |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

## 源文件
- `app/public/models/landmarks/lm_gulou_yuncheng_pbr.glb` — lm_gulou_yuncheng_pbr

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- zh.wikipedia 运城鼓楼
- 清式斗口规则 (梁思成 卷二十八 等, 摘要)
- 大同鼓楼 (比例参照)

## 已知缺口
- stab-1 撤出：v1 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — | lm-1 研究+规格 (无代码) |
| v1 | 2026-12-10 | 834ad7d | 运城鼓楼 PBR 地标成品入库上线 (lm_gulou_yuncheng_pbr.glb) |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载；鼓楼回落到 7af3c03 程序化模型 |
