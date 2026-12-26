# 盬街·四柱三楼青砖琉璃牌楼 · `lm.gujie_paifang`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/citywide-polish-nanfeng-gujie-pr99 / 24708deb |
| 开关 | 默认开 (?gjglb=0 回落旧模) |
| 面数 hi / lo | 2254 / ? |
| draws | 8 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 14.75, "W": 3.7, "H": 11.73} |
| 尺寸来源 | app/public/data/wave7_landmark_placements.json 南北双门锚点 |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 线上验收通过后合入 main |

## 源文件
- `app/public/models/landmarks/gujie_paifang.glb` — lm_gujie_paifang
- `tools/assets/build_gujie_paifang_blender.py` — build_paifang
- `tools/assets/build_gujie_textures.py` — build_all
- `app/src/modules/wave1_hero_buildings.js` — mountWave1HeroBuildings

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x384) · 250296 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 盬街南北口实测门洞净跨与晋南四柱三楼牌楼形制

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | 24708deb | 自研 MIT Blender 5.3 物理过程 PBR 盬街四柱三楼青砖琉璃牌楼 |
