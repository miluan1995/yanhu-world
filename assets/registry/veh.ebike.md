# 共享电动车 小蓝 (小彬/唐·大唐) · `veh.ebike`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 公共载具 |
| 最新版本 | **v0** |
| 状态 | 研究/未过 (`research`) |
| main 上版本 | — |
| 分支 / 提交 | det-veh-1 / — |
| 开关 | ?veh=1 |
| 面数 hi / lo | 3000 / ? |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 1.75, "wb": 1.25, "seat_h_min": 0.635, "note": "未公布; 估"} |
| 变体 | 小彬 (CN307071731S 外观, CN113706791B 结构), 唐·大唐 (无专利命中) |
| 研究 | ws:work/det-veh-1/INTERACT2.md |
| 报告 | ws:work/det-veh-1/REF.md |
| 下一步 | I1 gate (det-veh-1 gate.py: F/E/tap 10/10, refuse at speed, GL 0, veh-off Δ≤.005) → v1 placeholder if PASS → I2 骑行/解锁 |

## 源文件
- —

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: I1 cbea5be ?veh=1: V1b 47664954146 / V2b 47664964984 (gate pending 00:00 2026-12-07, SwiftShader still rendering); main baseline B 47664897754 done
- 图: —

## 真实规格/参照
- 专利: 小彬外观 CN307071731S 7视图; 结构 CN113706791B Fig.1 线图 (ebike/blueprints/)
- 部件: 车把, 脚踏板, 翻盖座垫(下储物), 前车架4槽充电宝盒, 头盔套分配器, 智能头盔, 电量显示, 车篮
- 限速 6.94 m/s = 25 km/h (GB 17761); 25 km/h 时转向≈5.3°, 最小转弯半径 13.5 m; δmax=atan(WB·g·tan20°/v²)
- 交互: 提示 2.0 m, 搜索 6 m, 上车 <0.55 m/s, 下车 <1.1 m/s, 350 ms; 解锁卡(电量/续航)→戴头盔通电→骑→P点框内且方向±30°还车, 自动摆正
- 价格(2021, 待核2026): 2 元/30 min, 之后 1 元/10 min(小彬) 或 1 元/15 min(唐·大唐); P点外 5 元, 服务区外 15 元; 服务区南至滨湖大道

## 已知缺口
- 型号/CCC未查到
- 实拍无开放许可
- 模型未做(占位 I1)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — (research) | 研究入档: 专利/部件/限速/交互/价格 |
