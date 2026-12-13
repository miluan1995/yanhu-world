# 人行信号灯 · `fu.signal_ped`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v3** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | 80 / 16 |
| draws | 2 |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"h": 3.0} |
| 变体 | post |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

## 源文件
- `app/public/models/furniture/fu_signal_ped_rig.glb` — Signal_Body, Lamp_Countdown, Lamp_Red, Lamp_Green
- `app/src/modules/bgrade_interact.js` — initBGradeInteract

## 纹理
- — · slot material colour · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 【估】

## 已知缺口
- stab-1 撤出：v2 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定
- 待接入全城斑马线相位同步

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: gap; impl = main 现有代码 |
| v2 | 2026-12-10 | b2f8558 | B档可控亮灯行人红绿灯入库：灯罩内嵌独立倒计时/红人/绿人发光面与遮光底盘，接入43秒红绿倒计时循环 |
| v3 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
