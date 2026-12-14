# 草地底色（规划地面） · `mat.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 地面 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | city-ground-g4-1 / — |
| 开关 | 默认开（?g4=0 关；city/ 与 city_p/ 两套瓦片均以 CITY_G4=1 构建） |
| 面数 hi / lo | — |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | R1: 与 ve.turf 草叶衔接; 实拍照片复核颜色 |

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
- PARK/GRN 地块 → 草地
- RES 地块 → 草地（建筑轮廓 6 m 环带除外）
- 水体（OSM 水体多边形/河道 + WorldCover class 80）→ 不覆盖, 保留旧栅格（权重图裁出）

## 已知缺口
- 未进 tools/shots 门禁（同上）
- 与 ve.turf 草叶层的衔接未做（城市地块目前只有底色）【推断】
- 颜色取北世界草坪材质链（veggrade.js）, 与城市旧栅格绿 #5d7545 差 ΔE 15.7; 未用运城实拍照片复核【待确认】
- RES 地块 WorldCover 实测 76.8% 建成区 / 8.4% 耕地 / 5.4% 草地 / 4.7% 裸地 / 3.7% 林地: 规划口径与卫星不一致; 用户 2026-12-09 确认 RES 保持草地（WorldCover 10 m 在密集城区分不出小区绿地与停车场, 规划口径优先）

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-08 | — (city-ground-g4-1 未提交) | M2 R0: 规划驱动城市地面, 权重图 + 着色器分支, 默认关; 校色: 颜色改取仓库内调色板（管线 WorldCover 常量 / 北世界草坪材质链）, 不含照片像素; 2026-12-09 口径: 用户确认 RES 保持草地, 不叠加卫星建成区 |
