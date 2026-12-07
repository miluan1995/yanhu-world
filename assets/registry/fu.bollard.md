# 石墩/阻车桩 · `fu.bollard`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v4** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v4 |
| 分支 / 提交 | det-prop-1 / 66ad4da |
| 开关 | ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) |
| 面数 hi / lo | 150 / 16 |
| draws | 0 |
| LOD 距离 (m) | [60, 400] |
| 尺寸 | {"h": 0.9, "r": 0.1} |
| 变体 | concrete, steel_band |
| 研究 | ws:work/det-prop-1/RESEARCH.md |
| 报告 | ws:work/det-prop-1/REPORT.md |
| 下一步 | 已合 main (?propd=1 默认关); 夜景反光带待入镜验证 |

## 源文件
- `app/src/modules/furniture.js` — bollard
- `app/src/modules/kitv.js` — unifyStreetTemplates

## 纹理
- app/public/tex/streets/kit_c.webp + kit_n.webp · slot conc · 1024 · ? B · 许可 CC0 CGBookcase/ambientCG photo tiles (CREDITS streets-2)

## Lookdev
- 镜头: lookdev_furn2m_noon, lookdev_furn10m_noon, lookdev_furn10m_night, lookdev_furnkit_noon, f1eye_dusk
- 最新运行: R3 pair hosted SwiftShader R3_off 47840319513 (&pd3=0) / R3_on 47840340501 (&propd=1&r3=1) @c440d9b; gate 47840312364 ✓; 目检 PASS 2026-12-08 00:40 (ws:work/det-prop-1/REPORT.md §R3 目检)
- 图: ws:work/det-prop-1/cmp/zoom_R2_2m_base.png (+ shots/R2_after/*.png, cmp/zoom_R2_night_head.png)

## 真实规格/参照
- 【估】
- 北京 DB11/T 1116-2024 §5.5.1 (h 0.6–0.9, V类反光膜中上部)
- 浙江人行道导则 §5.4

## 已知缺口
- 自发光非真实回反射 (与视角无关)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: exists; impl = main 现有代码 |
| v2 | 2026-12-06 | bd6f184 (rebased from 9a2a4d2) | kit-2: 统一为 furniture.js bollard (150 tris) 替换 kit_props.glb 262-tri 方块 (?kitv=2) |
| v3 | 2026-12-06 | 8bb95ff (rebased from 300014c) | det-prop: 光滑法线, 0.1 m 反光带(中上部) + 夜间微自发光, 磨损带; tris 不变 150/16 |
| v3 | 2026-12-06 | 8bb95ff (rebased from 300014c) | gate L24 23:56 FIX (轮次): 着色器编译 0 错误; 石墩未进任何 lookdev 画面 → 反光带未验 |
| v4 | 2026-12-07 | 66ad4da (rebased from 0958d0a) | det-prop R3: 仅 propwear 污渍带形状 (0.62·h 满强度→h 消, 混合 .6–1.0); 几何不变 150/16 |
