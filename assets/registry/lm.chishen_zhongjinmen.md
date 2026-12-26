# 池神庙·中禁门 · `lm.chishen_zhongjinmen`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/heritage-xiandian-zhongjinmen-pr101 / cc73d8c9 |
| 开关 | 默认开 (?csglb=0 回落旧模) |
| 面数 hi / lo | 1316 / ? |
| draws | 10 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 16.6, "W": 10.6, "H": 14.77} |
| 尺寸来源 | app/src/saltlake.js 文献与【估】尺寸 |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 线上验收通过后合入 main |

## 源文件
- `app/public/models/landmarks/chishen_zhongjinmen.glb` — lm_chishen_zhongjinmen
- `tools/assets/build_chishen_zhongjinmen_blender.py` — build_zhongjinmen
- `tools/assets/build_chishen_textures.py` — build_all
- `app/src/saltlake.js` — init

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x384) · 317732 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- app/src/saltlake.js 中禁门 110.99764E 35.00864N 包络尺寸

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | cc73d8c9 | 自研 MIT Blender 5.3 物理过程 PBR 池神庙中禁门 |
