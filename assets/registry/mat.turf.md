# 草地底色（规划地面） · `mat.turf`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 地面 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | city-ground-g4-1 / — |
| 开关 | ?plan=1&g4=1（默认关；需 CITY_PLAN=1 CITY_G4=1 先构建 app/public/data/city_p/） |
| 面数 hi / lo | — |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | R1: 与 ve.turf 草叶衔接; 参考照片校色 |

## 源文件
- `app/src/modules/ground4.js` — g4On, g4Tile, g4Hook
- `pipeline/build_city.py` 
- `app/src/city.js` 

## 纹理
- app/public/data/city_p/t_r_c_g4.png（66 张, 构建产物, 不入库） · slot g4 weight (r/g/b = 三种地面) · 1024² RGB · 939640 B · 许可 own (pipeline/build_city.py 生成)

## Lookdev
- 镜头: —
- 最新运行: 本地 A/B 5 机位（俯视 500 m / 斜视 140 m / 低空 45 m / 街面 7.6 m / 全景 900 m）: ?city=1&plan=1 对 ?city=1&plan=1&g4=1, GL 0, 铺装 2 m 周期点阵已消除
- 图: 本地 D:\yanhu-build\cmp_demo_*.png（不入库）

## 真实规格/参照
- PARK/GRN 地块 → 草地
- RES 地块 → 草地（建筑轮廓 6 m 环带除外）

## 已知缺口
- 未进 tools/shots 门禁（同上）
- 与 ve.turf 草叶层的衔接未做（城市地块目前只有底色）【推断】
- 绿色饱和度/明度未做参考照片 ΔE 校准【待确认】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-08 | — (city-ground-g4-1 未提交) | M2 R0: 规划驱动城市地面, 权重图 + 着色器分支, 默认关 |
