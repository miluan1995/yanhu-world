# 中条山远山 · `env.mtn`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 山 |
| 最新版本 | **v2** |
| 状态 | 研究/未过 (`research`) |
| main 上版本 | v1 |
| 分支 / 提交 | terrain-2 / f75b8ba |
| 开关 | ?tr2=1 (implies ?tr1=1) |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | 32-cell chunks: 50/100 m 山面, 200 m 山麓, 400 m 平原 |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-mtn-1/RESEARCH.md |
| 报告 | ws:work/terrain-2/REPORT.md |
| 下一步 | det-mtn M0–M5 待批 |

## 源文件
- `app/src/saltlake.js` — build (far backdrop 段: chunked LOD, face50 GLO-30)
- `app/src/ridge.js` — init
- `pipeline/build_saltlake_face.py` 

## 纹理
- app/public/data/saltlake/tex/face_col.jpg / face_col50.jpg · slot face bake · 【待确认】 · ? B · 许可 Copernicus GLO-30 / 影像 【待确认】
- app/public/data/saltlake/face50.bin, far.bin · slot heights · 50 m / 100–400 m grid · ? B · 许可 Copernicus GLO-30, AWS terrarium

## Lookdev
- 镜头: causeway_noon, causeway_lowsun
- 最新运行: SP2 47640351396 / SR2 47640356434
- 图: ws:work/terrain-2/cmp_L2_noon.jpg

## 真实规格/参照
- Copernicus GLO-30 DEM
- 屿境 causeway 照片 (look-4 teal)

## 已知缺口
- terrain-2 FAIL (IMPOSSIBLE #48): SW 山带 ΔE 10.19 vs 8.81; 未合并
- det-mtn-1 M-G1–G7: 15–60 m 亚 DEM 细节, 林冠颗粒, 露头, 天际线

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | 中条山 GLO-30 face50 + 远景分块 LOD + teal veil (live) |
| v2 | 2026-12-06 | da7ae75+f75b8ba | terrain-2 SVF 环境光 + 去光照 S2 颜色; gate FAIL, 仅分支保留 |
