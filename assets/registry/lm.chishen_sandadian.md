# 池神庙·三大殿 · `lm.chishen_sandadian`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/chishen-temple-slcars-pr98 / cfba1f8a |
| 开关 | 默认开 (?csglb=0 回落旧模) |
| 面数 hi / lo | 7446 / ? |
| draws | 13 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 64.6, "W": 29.59, "H": 18.34} |
| 尺寸来源 | 盐湖区文物保护中心公开文字描述（零图片引用） |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 线上验收通过后合入 main |

## 源文件
- `app/public/models/landmarks/chishen_sandadian.glb` — lm_chishen_sandadian
- `tools/assets/build_chishen_sandadian_blender.py` — build_sandadian
- `tools/assets/build_chishen_textures.py` — build_all
- `app/src/modules/wave1_hero_buildings.js` — mountWave1HeroBuildings

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x384) · 705524 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- 盐湖区文物保护中心：中殿21.43×21.20m，东西殿18.26×17.74m，重檐歇山勾心斗角，筒板布瓦与黄绿蓝琉璃剪边

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | cfba1f8a | 自研 MIT Blender 5.3 物理过程 PBR 池神庙三大殿 |
