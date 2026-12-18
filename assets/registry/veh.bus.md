# 运城公交 大运纯电动城市客车 · `veh.bus`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v2.1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/batch2-gulou-bus-taxi-pbr / 652d2ab |
| 开关 | 默认开 (?bgrade=0 关) |
| 面数 hi / lo | 12000 / ? |
| draws | 14 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 10.5, "W": 2.5, "H": [3.05, 3.2], "wb": 6.1, "oh_f": 2.225, "oh_r": 2.175, "track_f": [2.097, 2.115], "track_r": [1.86, 1.885], "tyre": "275/70R22.5", "turn_circle_m": [22, 25]} |
| 变体 | CGC6106BEV1JACKJATM (最可能), CGC6106BEV1PAQHJATM |
| 研究 | ws:work/det-veh-1/INTERACT2.md |
| 报告 | ws:work/det-veh-1/REF.md |
| 下一步 | 合并 main 并接入1路/6路沿线停靠载客 |

## 源文件
- `app/public/models/vehicles/veh_bus_dayun_b_grade.glb` — Body_Shell, Glass_Windows, Interior_Root, Door_Front_L, Door_Front_R, Door_Mid_L, Door_Mid_R, Steer_FL, Steer_FR, Seat_Driver, Seat_Pass_01
- `app/src/modules/bgrade_interact.js` — initBGradeInteract
- `tools/assets/build_bus_b_grade.py` 
- `tools/assets/make_bgrade_textures.py` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 工信部公告第289批 CGC6106BEV1JACKJATM (2020) 尺寸 10500×2500×3050/3200; 电池 148 vs 162.3 kWh【待确认】
- 车内国标值(非运城实测): 地板≤380 mm; 首级踏步≤340/360; 双开门≥1100–1200, 单开门≥650, 门高≥1800; 走道前≥800/后≥500; 车内高≥2200; 座宽420/840, 座距≥680; 扶手800–1950 离地 (JT/T 888, GB 19260, GB 13094)
- 载客 84/75/67, 座 10–39; 票价 1 元(88路 2 元); 2025-12-31 起城市通小程序
- 真实线路 6 路: 福同惠老字号→鼓楼→南城墙街→池神庙→盐湖景区 (2023 线路表)
- 交互: 3.2 m 请求开门, 「滴·1元」, 后轴内切, 起步≈1.0 m/s², 停靠 20–30 s, 限速≈40 km/h【估】
- 参考: REF.md 公交 19 张 (4 张 © chinabuses 仅本地); BLUEPRINTS.md; 大运无客车外观专利 (PATENTS.md)

## 已知缺口
- 待接入真实公交线路巡航与报站

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — (research) | 研究入档: 型号/尺寸/车内国标/线路/交互参数 (det-veh-ref, det-veh-bp, det-veh-int, det-veh-int2) |
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR外观清理版入库 (veh_bus_dayun_yuncheng_pbr_clean.glb，同步独立建卡 veh.bus_pbr_v1 供远景/静置复用) |
| v2 | 2026-12-10 | b2f8558 | B档可上车大运纯电公交入库：干净双面车身涂装、透明玻璃、4扇铰链可开门、16座全内饰与上下车交互 |
| v2.1 | 2026-12-18 | 652d2ab | 归档原自研 Blender 5.3 B档大运公交与贴图脚本至 tools/assets/，补齐 MIT 溯源并消除【待核】缺口 |
