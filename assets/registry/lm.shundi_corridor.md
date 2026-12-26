# 舜帝陵·皇城东西廊房复用模型 · `lm.shundi_corridor`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/nanfeng-grade-shundi-full-passport-pr103 / e35caead |
| 开关 | 默认开 (?sdlglb=0 回落程序化) |
| 面数 hi / lo | 1328 / ? |
| draws | 8 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 7.8, "W": 60.6, "H": 7.89} |
| 尺寸来源 | app/src/district.js 舜帝陵文献与【估】尺寸 |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 线上验收通过后合入 main |

## 源文件
- `app/public/models/landmarks/shundi_corridor.glb` — lm_shundi_corridor
- `tools/assets/build_shundi_corridor_blender.py` — build_corridor
- `tools/assets/build_shundi_textures.py` — build_all
- `app/src/district.js` — mountShundiHeroHalls

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 · 282560 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- app/src/district.js 舜帝陵皇城东西廊房包络尺寸

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | e35caead | 自研 MIT Blender 5.3 物理过程 PBR 舜帝陵皇城东西廊房 |
