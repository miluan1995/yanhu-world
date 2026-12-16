# 运城公交 大运纯电客车(上一版PBR外观) · `veh.bus_pbr_v1`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v2** |
| 状态 | 缺口 (`gap`) |
| main 上版本 | — |
| 分支 / 提交 | stab-1 / — |
| 开关 | —（文件已撤出） |
| 面数 hi / lo | 45000 / ? |
| draws | 1 |
| LOD 距离 (m) | [40, 260] |
| 尺寸 | {"L": 10.5, "W": 2.5, "H": 3.15} |
| 尺寸来源 | 工信部公告第289批 CGC6106BEV1JACKJATM (2020) 同 veh.bus |
| 变体 | pbr_clean_static |
| 研究 | — |
| 报告 | — |
| 下一步 | 用自研（Blender 程序化或 CC0）版本重做后再登记 |

## 源文件
- `app/public/models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb` — veh_bus_dayun_yuncheng_pbr

## 纹理
- embedded PBR · slot baseColor/ORM/normal · 1024x1024 · 5437747 B · 许可 own-generated

## Lookdev
- 镜头: —
- 最新运行: task6_pbr_clean
- 图: —

## 真实规格/参照
- 上一版 Task6 PBR 清理外观单壳，单 draw-call 适合远景/静态车队复用；近景可上车交互请用 veh.bus v2

## 已知缺口
- stab-1 撤出：v1 文件为 Hunyuan3D-2.1 产物（Muse 任务6/9 邮件为证），不符合许可规则；git 历史仍有原文件，是否改写历史由用户决定
- 单壳无内饰/不可开门（已由 veh.bus v2 补齐）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR 清理外观大运公交入库登记，供静态/远景复用 |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
