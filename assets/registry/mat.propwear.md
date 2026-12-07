# 街具磨损材质(着色器) · `mat.propwear`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v2 |
| 分支 / 提交 | det-prop-1 / 66ad4da |
| 开关 | ?propd=1 (默认关; merge-train-8) |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-prop-1/RESEARCH.md |
| 报告 | ws:work/det-prop-1/REPORT.md |
| 下一步 | 已合 main (?propd=1 默认关); 时间稳定性(动图)待验 |

## 源文件
- `app/src/modules/propwear.js` — PROPD, propWear, smoothAz
- `app/src/modules/furniture.js` — FurnKit.build (propWear per material key)

## 纹理
- — · slot procedural · — · 0 B · 许可 own-procedural (MIT repo)

## Lookdev
- 镜头: lookdev_furn2m_noon, lookdev_furn10m_noon, lookdev_furn10m_night, lookdev_furnkit_noon
- 最新运行: R3 pair hosted SwiftShader R3_off 47840319513 (&pd3=0) / R3_on 47840340501 (&propd=1&r3=1) @c440d9b; gate 47840312364 ✓; 目检 PASS 2026-12-08 00:40 (ws:work/det-prop-1/REPORT.md §R3 目检)
- 图: ws:work/det-prop-1/cmp/zoom_R2_2m_base.png

## 真实规格/参照
- J. Maj, Witcher 3 B&W realtime smart materials (方法)
- Naughty Dog U4 SIGGRAPH 2016 (方法)
- Frostbite PBR v3.2 §4.8 emissive (方法)
- 颜色【估】

## 已知缺口
- 每个打补丁材质 +1 program 变体
- 仅静帧验证 (无时间稳定性检查)
- 无贴图微细节

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 1abb111 (rebased from 2b6f9fb)+8bb95ff (rebased from 300014c) | det-prop R1 磨损 shader + R2 灯罩仅下向发光遮罩 (REPORT ASSET CARD, 未入档) |
| v2 | 2026-12-07 | 66ad4da (rebased from 0958d0a) | R3 入档: 污渍带 0.25 m 满强度→0.4 m, 混凝土基座遮罩 uPwConc (灰 sRGB≈0.40, 粗糙 .9, 无金属) |
