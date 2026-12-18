# 运城出租 比亚迪秦EV(上一版PBR外观) · `veh.taxi_pbr_v1`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/batch2-gulou-bus-taxi-pbr / 652d2ab |
| 开关 | 默认开 (?vehstatic=0 关) |
| 面数 hi / lo | 10000 / ? |
| draws | 12 |
| LOD 距离 (m) | [35, 220] |
| 尺寸 | {"L": 4.68, "W": 1.77, "H": 1.5} |
| 尺寸来源 | 工信部第330批 BYD7005BEVA4 (秦EV) 同 veh.taxi |
| 变体 | pbr_clean_static |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片前后对比图通过后合入 main |

## 源文件
- `app/public/models/vehicles/veh_taxi_qinev_b_grade.glb` — Body_Shell, Glass_Windows, Interior_Root
- `tools/assets/build_taxi_b_grade.py` 
- `tools/assets/make_bgrade_textures.py` 
- `app/src/modules/bgrade_interact.js` — spawnSlopeVehicle, clampVehicleToCarriageway

## 纹理
- embedded PBR (reused veh_taxi_qinev_b_grade.glb) · slot baseColor/ORM/normal · embedded · 253488 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: task6_pbr_clean
- 图: —

## 真实规格/参照
- 上一版 Task6 PBR 清理外观单壳，单 draw-call 适合远景/静态停放复用；近景可上车交互请用 veh.taxi v2

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR 清理外观比亚迪秦EV出租车入库登记，供静态/远景复用 |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
| v3 | 2026-12-18 | 652d2ab | 静态坡道槽位改以 1:1 复用自研 B 档比亚迪秦 EV 出租车 GLB 并补齐 Blender 5.3 原脚本溯源，接入车行道边界钳位，填补 stab-1 撤出缺口 |
