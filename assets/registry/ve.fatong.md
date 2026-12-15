# 法桐/悬铃木 (二球悬铃木 行道树) · `ve.fatong`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | veg-integrate / 1503e39 |
| 开关 | veg-integrate: 默认开 (?veg2, ?veg2=0 关) — 替换 pv2 ve.fatong 槽 (钟楼广场锚点, mature, 近景 ≤38 m + 替身) 与 cityassembler 法桐行道树 (?m3all=1, young, 每格 1 draw 替身 + 全局近景池); lab: specieslab.html?sp=fatong |
| 面数 hi / lo | 12984 / 6 |
| draws | 每树种池 3 (近景树皮 1 + 近景叶 1 + 替身 1); lab 整帧 8 (含地面/路 + 阴影 pass) |
| LOD 距离 (m) | [60, None] |
| 尺寸 | {"young": {"dbh": 0.15, "clear_stem": 2.8, "height": 6.5, "crown": 3.5}, "mature": {"dbh": 0.5, "clear_stem": 3.2, "height": 15, "crown": "13【估】"}} |
| 尺寸来源 | young: 济南冷水路 2026 招标 / 新疆 2026 竞价 / 运城 2024 国槐合同 (RESEARCH.md §2); mature: 【估】 由 1988 植、胸径≥20 cm 大树标准与常见生长外推; 实测 bbox mature 14.6×15.5×15.1 m, young 4.0×6.6×4.2 m |
| 变体 | young, mature |
| 研究 | ws:work/veg-fatong/RESEARCH.md |
| 报告 | ws:work/veg-fatong/REPORT.md |
| 下一步 | 用户审片后: 选定路段 (河东街) 接入 ftree2 池 (flag); 补 L1 中景 (少而大的卡) 与冬季裸枝季相 |

## 源文件
- `app/src/modules/fatong.js` — FATONG, fatongSkeleton, fatongLeaves, fatongAtlas, barkMaterial, leafMaterial, fatongTree, fatongBakeMat, fatongFar, FATONG_FAR_GAIN
- `app/src/modules/species.js` — SPECIES.fatong, speciesTree
- `app/src/modules/fartree.js` — bakeImpostor, ditherNear, ditherFar
- `app/src/specieslab.js` — lookdev bench (sp=fatong)
- `tools/shots/_fatong_shots.mjs` — lab shots

## 纹理
- (运行时 canvas) fatongAtlas 5 裂叶小枝簇 512² (2×2) · slot crown card atlas · [512, 512] · 0 B · 许可 own-procedural
- (GLSL) Voronoi 迷彩树皮 · slot bark · — · 0 B · 许可 own-procedural
- (运行时烘焙) impostor 图集 · slot impostor · [1024, 256] · 1398101 B · 许可 own-procedural

## Lookdev
- 镜头: young/mature × n10, s30, s120, a70, row, rowx (noon), mature n10/s30/bk dusk (bk = 侧逆光)
- 最新运行: local SwiftShader 2026-12-14 fix pass (ws:work/veg-fatong/shots_v2/stats.json)
- 图: ws:work/veg-fatong/veg_fatong_v2.jpg

## 真实规格/参照
- 河东街 (人民路→学苑路) 213 株法桐 1988 年植, 2023-04 挂牌城市大树 (运城日报/智新云)
- 张宝晶《运城街头悬铃木》2022: 潞村街、人民路、河东街; 夏季树冠相接成绿色走廊
- 杯状形 三股六叉十二枝: 湖南/广东林业局, DB42/T 1834-2022, 南京悬铃木导则
- 叶 10–24 × 12–25 cm, 上部掌状 5 裂 (中国植物志 35(2)); 树皮大片块状脱落, 内皮淡绿白
- CJJ/T 75-2023 §4.3.2 行道树株距 ≥ 6 m; 河东街老段 5–6 m【估】

## 已知缺口
- 未接入城区场景 (lab only)
- 成年树冠幅实测 ~14.6–15 m (目标 13 m【估】), 略宽
- 叶冠在阴面偏暗; 逆光项在当前镜头中不明显; 替身比近景略暗, a70 能看出近/远色差
- 替身是 3 卡十字 (非八面体), 侧远 120 m 可接受, 俯视偏条纹
- 无风动画; 无果球; 无秋/冬季相 (冬季裸枝+宿存果球是法桐特征)
- 新植树冠稀, 呈'棒棒糖'; 枝节处有细缝线
- 未在真 GPU 上复核

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: partial; impl = main 现有代码 |
| v2 | 2026-12-14 | ffbf5f3 | veg-fatong: 程序化法桐 young/mature 两预设 (杯状形骨架 + 5 裂叶图集 + Voronoi 迷彩树皮 + 共用替身/dither); lab only, main v1 未动 |
| v2 | 2026-12-14 | 89a0c4f | veg-fatong fix pass (仍 v2 branch_only): 冠层提亮+逆光/透射, 替身色调与俯视条纹修正, 幼树冠加密下延, 成年冠幅收至 ~13 m; main v1 未动 |
| v2 | 2026-12-14 | 1503e39 | 黄昏逆光透光调整 (仍 v2 branch_only): 暖色低太阳下透光去饱和、偏黄绿, 前向散射 −1/3, 不再显秋黄; 正午像素不变, 替身共用同一项; 对比图 ws:work/veg-fatong/veg_fatong_backlight_cmp.jpg; main v1 未动 · 2026-12-15 veg-integrate: 合入 feat/wave1-3-hero-buildings-release c4dc15f, ?veg2 默认开 (替换 pv2 槽 / yctex 卡), ?veg2=0 = 备份分支 pv2 行为 (版本号不变) |
