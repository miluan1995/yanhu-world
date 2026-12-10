# 运城出租 比亚迪秦EV(上一版PBR外观) · `veh.taxi_pbr_v1`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/b-grade-interactive-assets-1210 / b2f8558 |
| 开关 | ?sl=1 |
| 面数 hi / lo | 38000 / ? |
| draws | 1 |
| LOD 距离 (m) | [35, 220] |
| 尺寸 | {"L": 4.68, "W": 1.77, "H": 1.5} |
| 尺寸来源 | 工信部第330批 BYD7005BEVA4 (秦EV) 同 veh.taxi |
| 变体 | pbr_clean_static |
| 研究 | — |
| 报告 | — |
| 下一步 | 按需挂接远景车流或静态停放点 |

## 源文件
- `app/public/models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb` — veh_taxi_qinev_yuncheng_pbr

## 纹理
- embedded PBR · slot baseColor/ORM/normal · 1024x1024 · 4049203 B · 许可 own-generated

## Lookdev
- 镜头: —
- 最新运行: task6_pbr_clean
- 图: —

## 真实规格/参照
- 上一版 Task6 PBR 清理外观单壳，单 draw-call 适合远景/静态停放复用；近景可上车交互请用 veh.taxi v2

## 已知缺口
- 单壳无内饰/不可开门（已由 veh.taxi v2 补齐）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR 清理外观比亚迪秦EV出租车入库登记，供静态/远景复用 |
