# 共享电动车 小蓝 (小彬/唐·大唐) · `veh.ebike`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | — |
| 分支 / 提交 | main / a594766 |
| 开关 | 默认开 (?veh=0 关) |
| 面数 hi / lo | 668 / ? |
| draws | 1 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 1.75, "wb": 1.25, "seat_h_min": 0.635, "note": "未公布; 估"} |
| 变体 | 小彬 (CN307071731S 外观, CN113706791B 结构), 唐·大唐 (无专利命中) |
| 研究 | ws:work/det-veh-1/INTERACT2.md |
| 报告 | ws:work/det-veh-1/REPORT.md |
| 下一步 | I2 骑行/解锁 (解锁卡、头盔、P点还车); v2 真实小蓝网格 (保留 presets.js 尺寸 + seat_/entry_ empties) |

## 源文件
- `app/src/veh/interact.js` — bikeGeometry, initVeh, riderPose, buildRider
- `app/src/veh/pick.js` — pick
- `app/src/veh/presets.js` — BIKE, INTERACT, SPOTS, RIDER

## 纹理
- 无

## Lookdev
- 镜头: veh_bike_prompt_noon, veh_bike_touch_noon, veh_bike_mounted_noon, veh_ride_2m_noon, veh_ride_6m_noon, veh_ride_15m_noon
- 最新运行: det-veh-1 I1-fix 3686f16 (rebased a594766): G2 47774002365 (wb-2060s) F 10/10, E 4/4, tap 10/10, #act 96×52, key2 ignored, refuse at speed PASS (6.78 m/s), seated True, GL 0; H4 47774044127 (hosted) ride 2/6/15 m PASS; push gate 47773953750 green
- 图: ws:work/det-veh-1/shots/G2/veh_bike_mounted_noon.png (+ prompt/touch/ride_2m/6m/15m 同目录; run 47774002365)

## 真实规格/参照
- 专利: 小彬外观 CN307071731S 7视图; 结构 CN113706791B Fig.1 线图 (ebike/blueprints/)
- 部件: 车把, 脚踏板, 翻盖座垫(下储物), 前车架4槽充电宝盒, 头盔套分配器, 智能头盔, 电量显示, 车篮
- 限速 6.94 m/s = 25 km/h (GB 17761); 25 km/h 时转向≈5.3°, 最小转弯半径 13.5 m; δmax=atan(WB·g·tan20°/v²)
- 交互: 提示 2.0 m, 搜索 6 m, 上车 <0.55 m/s, 下车 <1.1 m/s, 350 ms; 解锁卡(电量/续航)→戴头盔通电→骑→P点框内且方向±30°还车, 自动摆正
- 价格(2021, 待核2026): 2 元/30 min, 之后 1 元/10 min(小彬) 或 1 元/15 min(唐·大唐); P点外 5 元, 服务区外 15 元; 服务区南至滨湖大道

## 已知缺口
- 型号/CCC未查到
- 实拍无开放许可
- v1 为盒式占位, 真实模型未做
- 停放点 SPOTS 未实测【估】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — (research) | 研究入档: 专利/部件/限速/交互/价格 |
| v1 | 2026-12-07 | dae2e43+864d775+6d88a57+a594766 | det-veh-1 I1: ?veh=1 上下小蓝 占位 (5 辆 InstancedMesh, F/E/点按上下车, 坐姿骑手 rig); 合并默认关 |
