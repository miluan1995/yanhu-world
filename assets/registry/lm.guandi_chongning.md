# 解州关帝庙·崇宁殿 · `lm.guandi_chongning`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/guandi-halls-pbr-pr96 / fadcc091 |
| 开关 | 默认开 (?xzglb=0 回落程序化) |
| 面数 hi / lo | 4562 / ? |
| draws | 10 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 36.54, "W": 28.86, "H": 20.32} |
| 尺寸来源 | 运城市解州关帝庙文物保护所官方数据 (guandimiao.com.cn) |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片前后对比图通过后合入 main |

## 源文件
- `app/public/models/landmarks/guandi_chongning.glb` — lm_guandi_chongning
- `tools/assets/build_guandi_chongning_blender.py` — main
- `tools/assets/build_guandi_textures.py` — build_all
- `app/src/xiezhou.js` — mountGuandiHeroHalls

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x384) · 525952 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- app/src/xiezhou.js 头部文献尺寸

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | fadcc091 | 自研 MIT Blender 5.3 物理过程 PBR 崇宁殿（T型节理青石须弥座+三出陛丹陛御路+26根盘龙石柱+重檐歇山橄榄绿金边琉璃顶+彩画斗拱+崇宁殿/神勇匾额） |
