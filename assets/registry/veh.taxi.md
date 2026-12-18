# 运城出租 比亚迪秦EV / 吉利帝豪EV · `veh.taxi`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v2.1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | feat/batch2-gulou-bus-taxi-pbr / 652d2ab |
| 开关 | 默认开 (?bgrade=0 关) |
| 面数 hi / lo | 10000 / ? |
| draws | 12 |
| LOD 距离 (m) | — |
| 尺寸 | {"qin": {"L": 4.675, "W": 1.77, "H": 1.5, "wb": 2.67, "oh_f": 0.96, "oh_r": 1.045, "track": [1.525, 1.52], "tyre": ["205/55R16", "205/50R17"]}, "emgrand_pro": {"L": 4.755, "W": 1.802, "H": 1.503, "wb": 2.7, "oh_f": 0.976, "oh_r": 1.079, "track": [1.565, 1.569], "tyre": ["205/60R16", "215/50R17"]}} |
| 变体 | BYD7005BEVA4 (秦EV, 第330批), MR7002BEV22 帝豪EV (4736×1804×1503), MR7002BEV28 帝豪EV Pro |
| 研究 | ws:work/det-veh-1/INTERACT2.md |
| 报告 | ws:work/det-veh-1/REF.md |
| 下一步 | 合并 main 并接入招手打车/巡游路线 |

## 源文件
- `app/public/models/vehicles/veh_taxi_qinev_b_grade.glb` — Body_Shell, Glass_Windows, Interior_Root, Door_FL, Door_FR, Door_RL, Door_RR, Steer_FL, Steer_FR, Seat_Driver, Seat_Pass_FR
- `app/src/modules/bgrade_interact.js` — initBGradeInteract
- `tools/assets/build_taxi_b_grade.py` 
- `tools/assets/make_bgrade_textures.py` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 外观专利(无尺寸, 按公告尺寸缩放): 秦 CN305376122S 龙颜三厢(外形推断); 帝豪 CN304656881S; 另 CN306540582S, CN304117073S, CN306646339S
- 车内: T形中控, 10.1寸旋转屏, 5寸仪表 (出行版 8寸屏+塑料方向盘, 冲突【待确认】); 方向盘Ø≈370【估】; H点≈280【估】
- 计价(2021, 待核2026): 起步 5 元/2 km, 1.5 元/km; 夜间 22:00–06:00 5.5 元/2 km, 1.8 元/km; >6 km 加收 50%; 每等 2.5 min 计 0.5 km; 顶灯 空车红/载客绿
- 交互: 地图点目的地, 默认后排车窗视角, 计价器常显, 跳过同价/×4; 限速≈60 km/h【估】

## 已知缺口
- 待接入招手打车目的地寻路与计价跳表

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — (research) | 研究入档: 型号/尺寸/外观专利/计价/交互参数 |
| v1 | 2026-12-10 | b2f8558 | 上一版 Task6 PBR外观清理版入库 (veh_taxi_qinev_yuncheng_pbr_clean.glb，同步独立建卡 veh.taxi_pbr_v1 供远景/静置复用) |
| v2 | 2026-12-10 | b2f8558 | B档可上车比亚迪秦EV出租车入库：流线三厢曲面、4扇铰链可开门、5座驾驶舱大屏计价器与上下车交互 |
| v2.1 | 2026-12-18 | 652d2ab | 归档原自研 Blender 5.3 B档秦EV出租车与贴图脚本至 tools/assets/，补齐 MIT 溯源并消除【待核】缺口 |
