# 运城公交 大运纯电客车(上一版PBR外观) · `veh.bus_pbr_v1`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/batch2-gulou-bus-taxi-pbr / 652d2ab |
| 开关 | 默认开 (?vehstatic=0 关) |
| 面数 hi / lo | 12000 / ? |
| draws | 14 |
| LOD 距离 (m) | [40, 260] |
| 尺寸 | {"L": 10.5, "W": 2.5, "H": 3.15} |
| 尺寸来源 | 工信部公告第289批 CGC6106BEV1JACKJATM (2020) 同 veh.bus |
| 变体 | pbr_clean_static |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片前后对比图通过后合入 main |

## 源文件
- `app/public/models/vehicles/veh_bus_dayun_b_grade.glb` — Body_Shell, Glass_Windows, Interior_Root
- `tools/assets/build_bus_b_grade.py` 
- `tools/assets/make_bgrade_textures.py` 
- `app/src/modules/bgrade_interact.js` — spawnSlopeVehicle, clampVehicleToCarriageway

## 纹理
- embedded PBR (reused veh_bus_dayun_b_grade.glb) · slot baseColor/ORM/normal · embedded · 243336 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: task6_pbr_clean
- 图: —

## 真实规格/参照
- 上一版 Task6 PBR 清理外观单壳，单 draw-call 适合远景/静态车队复用；近景可上车交互请用 veh.bus v2

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR 清理外观大运公交入库登记，供静态/远景复用 |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载 |
| v3 | 2026-12-18 | 652d2ab | 静态坡道槽位改以 1:1 复用自研 B 档大运纯电公交 GLB 并补齐 Blender 5.3 原脚本溯源，接入车行道边界钳位防骑牙，填补 stab-1 撤出缺口 |
