# 门架标志 · `fu.sign_gantry`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | 400 / 40 |
| draws | 2 |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"span": [20, 40], "clr": 5.5} |
| 变体 | guideG |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

## 源文件
- `app/public/models/furniture/fu_sign_gantry_rig.glb` — Gantry_Frame, Gantry_TrussSpan, SignBoard_L, SignBoard_R
- `app/src/modules/bgrade_interact.js` — makeRoadSignTexture, initBGradeInteract

## 纹理
- — · slot canvas · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- GB 5768.2 【估 span】

## 已知缺口
- stab-1 撤出：v2 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定
- 待按全城主干道路口表批量布设

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | b2f8558 | B档动态换字龙门架入库：保留镀锌立柱、重做干净桁架、拆分独立SignBoard_L/R并接入CanvasTexture换字脚本 |
| v3 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
