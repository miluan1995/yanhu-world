# 单挑路灯 · `fu.lamp_cobra`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v4** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-prop-1 / 0958d0a |
| 开关 | ?propd=1 (+?kitv=2 for kit 布置) |
| 面数 hi / lo | 880 / 40 |
| draws | 2 |
| LOD 距离 (m) | [140, 2600] |
| 尺寸 | {"h": [8, 10, 12], "arm": 2.45} |
| 变体 | h8, h10, h12 |
| 研究 | ws:work/det-prop-1/RESEARCH.md |
| 报告 | ws:work/det-prop-1/REPORT.md |
| 下一步 | R3 lookdev 目检 (2 m 污渍带/焊点/圆杆, 10 m 无闪烁, 夜间仅灯罩发光) → 过则随 det-prop-1 合 main (?propd=1 默认关) |

## 源文件
- `app/src/modules/furniture.js` — cobraLamp
- `app/src/modules/kitv.js` — kitLamps 【待确认】
- `app/src/modules/propwear.js` — propwear (onBeforeCompile)

## 纹理
- — · slot material colour · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_furn2m_noon, lookdev_furn10m_noon, lookdev_furn10m_night, lookdev_furnkit_noon, f1eye_dusk
- 最新运行: R3 pair (off &pd3=0 / on &propd=1&r3=1) @0958d0a — run ids + 目检 in ws:work/det-prop-1/REPORT.md §R3 (pending at commit time)
- 图: ws:work/det-prop-1/cmp/ (R3 sbs pending)

## 真实规格/参照
- CJJ 45-2015 §5.1 布置; S ≤ 3H 截光型

## 已知缺口
- 880 tris 超 kit 原 532 预算 (kit.json 已同步 880)
- ART2 draws 15 > 12/chunk 预算
- R3 目检待定 (z-fight/污渍带/夜间)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | 76432bf | kit-2: cobraLamp({h,arm}) 参数化, 按原型 lamp_s = round(0.85·3·h) 布灯 (CJJ 45 S≤3H) |
| v3 | 2026-12-06 | 2b6f9fb+300014c | det-prop R1 磨损shader(propwear.js) + R2 CJJ 45/厂家尺寸: Ø190→80 锥杆, 350×350×18 底板 + 4×M24, 0.6 m 套筒, 532→832 tris, 仅灯罩夜间发光 |
| v3 | 2026-12-06 | 300014c | gate L24 23:56 FIX: 0 GL errors (5 shots), pole/sleeve/plate/4 nuts read ✓, night lens-only glow ✓; Ø0.6 plinth z-fights paving (锯齿浅色边) + 太亮, 底部污渍带 2 m 几乎不可见 |
| v4 | 2026-12-07 | 0958d0a | det-prop R3: plinth 顶面 +8 mm (消 z-fight), 24 段, 混凝土灰 sRGB≈0.40/粗糙 .9/无金属 (propwear 物体 y<8.5 mm 遮罩); 污渍带 0.25 m 满强度→0.4 m 消; 832→880 tris; kit.json 532→880; rebased on main ff0b7ff |
