# 城市铺装灰（规划地面） · `mat.paving_grey`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 地面 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | city-ground-g4-r1 / — |
| 开关 | 默认开（?g4=0 关；city/ 与 city_p/ 两套瓦片均以 CITY_G4=1 构建） |
| 面数 hi / lo | — |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | R2: 道路/地块边界裁切（步行道/路缘带）; 实拍照片复核颜色; 评估默认开 |

## 源文件
- `app/src/modules/ground4.js` — g4On, g4Tile, g4Hook
- `pipeline/build_city.py` 
- `app/src/city.js` 

## 纹理
- app/public/tex/large_grey_tiles_Diffuse.jpg · slot paving · 1024² · 198521 B · 许可 CC0 Poly Haven
- app/public/data/city_p/t_r_c_g4.png（68 张, 构建产物, 不入库） · slot g4 weight (r/g/b = 三种地面) · 1024² RGB · 2667340 B · 许可 own (pipeline/build_city.py 生成)

## Lookdev
- 镜头: —
- 最新运行: 本地 A/B 5 机位（俯视 500 m / 斜视 140 m / 低空 45 m / 街面 7.6 m / 全景 900 m）: ?city=1&plan=1 对 ?city=1&plan=1&g4=1, GL 0, 铺装 2 m 周期点阵已消除
- 图: 本地 D:\yanhu-build\cmp_demo_*.png（不入库）

## 真实规格/参照
- OLD/COM/CIV 地块 → 铺装
- RES 地块内建筑轮廓 6 m 环带 → 铺装（【估】, 带宽 G4_BAND_M）
- OPEN 地块内 WorldCover 建成区（class 50）→ 铺装（用户确认: 规划定基调 + 卫星定细节）
- VIL 地块内 WorldCover 建成区（class 50）→ 铺装（村庄 concrete_lane）
- IND 地块内 WorldCover 建成区（class 50）→ 铺装（工业 concrete_yard; 其余保留旧栅格）
- 水体（OSM 水体多边形/河道 + WorldCover class 80）→ 不覆盖, 保留旧栅格（权重图裁出; 修复前池塘被铺装盖住）

## 已知缺口
- 未进 tools/shots 门禁: city_p/ 为构建产物不入库, 门禁机需先跑 pipeline
- 只裁车行道: 步行道/小路/路缘带仍随地块刷成铺装
- 铺装颜色取管线 WorldCover 50 常量（仓库内调色板, 不含照片像素）, 未用运城实拍照片复核【待确认】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-08 | — (city-ground-g4-1 未提交) | M2 R0: 规划驱动城市地面, 权重图 + 着色器分支, 默认关; 校色: 颜色改取仓库内调色板（管线 WorldCover 常量 / 北世界草坪材质链）, 不含照片像素; 2026-12-09 口径: OPEN 内 WorldCover 建成区改铺装（规划定基调 + 卫星定细节） |
| v2 | 2026-12-10 | — (city-ground-g4-r1 未推送) | M2 R1: VIL/IND 地块按 WorldCover 建成区刷铺装（VIL 另铺裸土）; 权重图 65→68 张 / 1.0→2.67 MB; VIL/IND 之外的地块未变 |
