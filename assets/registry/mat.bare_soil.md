# 裸土（规划地面） · `mat.bare_soil`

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
| 下一步 | R2: 农田（FARM crop_strip 在三种材质里没有对应物）; 实拍照片复核颜色 |

## 源文件
- `app/src/modules/ground4.js` — g4On, g4Tile, g4Hook
- `pipeline/build_city.py` 
- `app/src/city.js` 

## 纹理
- app/public/data/city_p/t_r_c_g4.png（68 张, 构建产物, 不入库） · slot g4 weight (r/g/b = 三种地面) · 1024² RGB · 2667340 B · 许可 own (pipeline/build_city.py 生成)

## Lookdev
- 镜头: —
- 最新运行: 本地 A/B 5 机位（俯视 500 m / 斜视 140 m / 低空 45 m / 街面 7.6 m / 全景 900 m）: ?city=1&plan=1 对 ?city=1&plan=1&g4=1, GL 0, 铺装 2 m 周期点阵已消除
- 图: 本地 D:\yanhu-build\cmp_demo_*.png（不入库）

## 真实规格/参照
- OPEN 地块 → 裸土（WorldCover 建成区部分改铺装, 见 mat.paving_grey）
- VIL 地块 → 裸土（WorldCover 建成区部分改铺装, 见 mat.paving_grey）
- 水体（OSM 水体多边形/河道 + WorldCover class 80）→ 不覆盖, 保留旧栅格（权重图裁出）

## 已知缺口
- 未进 tools/shots 门禁（同上）
- FARM/SALT/WATER/AIR/TRN/RDR 仍为旧栅格（VIL/IND 已于 R1 接入）
- 颜色取管线 WorldCover 60 裸地常量（仓库内调色板, 不含照片像素）, 未用运城实拍照片复核【待确认】
- OPEN 地块 WorldCover 实测 63.9% 建成区 / 15.9% 草地 / 11.5% 裸地: 建成区部分已按卫星改铺装（用户 2026-12-09 确认: 规划定基调 + 卫星定细节）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-08 | — (city-ground-g4-1 未提交) | M2 R0: 规划驱动城市地面, 权重图 + 着色器分支, 默认关; 校色: 颜色改取仓库内调色板（管线 WorldCover 常量 / 北世界草坪材质链）, 不含照片像素; 2026-12-09 口径: OPEN 内 WorldCover 建成区改铺装, 裸土只留卫星也认为是空地的部分 |
| v2 | 2026-12-10 | — (city-ground-g4-r1 未推送) | M2 R1: VIL 地块接入裸土（建成区按卫星改铺装）; IND 只刷铺装不铺土（rules.json 的 concrete_yard 无土） |
