# 舜帝陵·正殿 · `lm.shundi_zhengdian`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/shundi-halls-pbr-pr97 / 97752974 |
| 开关 | 默认开 (?sdlglb=0 回落程序化) |
| 面数 hi / lo | 4862 / ? |
| draws | 11 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 28.72, "W": 23.81, "H": 18.8} |
| 尺寸来源 | app/src/district.js 舜帝陵文献与【估】尺寸 |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 线上验收通过后合入 main |

## 源文件
- `app/public/models/landmarks/shundi_zhengdian.glb` — lm_shundi_zhengdian
- `tools/assets/build_shundi_zhengdian_blender.py` — build_zhengdian
- `tools/assets/build_shundi_textures.py` — build_all
- `app/src/district.js` — mountShundiHeroHalls

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x384) · 530692 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- app/src/district.js 舜帝陵轴线包络尺寸

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | 97752974 | 自研 MIT Blender 5.3 物理过程 PBR 舜帝陵正殿 |
