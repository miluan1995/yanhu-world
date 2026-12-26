# 运城盐湖驿站 · `sl.yizhan`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | feat/saltlake-landmarks-pbr-pr95 / b130a589 |
| 开关 | 默认开 (?slglb=0 回落程序化) |
| 面数 hi / lo | 1452 / ? |
| draws | 11 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 28.15, "W": 11.4, "H": 5.44} |
| 尺寸来源 | data/saltlake/features.json |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 用户审片前后对比图通过后合入 main |

## 源文件
- `app/public/models/landmarks/sl_yizhan.glb` — sl_yizhan
- `tools/assets/build_sl_yizhan_blender.py` — main
- `tools/assets/build_sl_landmarks_textures.py` — build_all
- `app/src/saltlake.js` — init

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (sign 1024x256) · 202996 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- data/saltlake/features.json

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-26 | b130a589 | 自研 MIT Blender 5.3 运城盐湖驿站高精 PBR 模型（两级花岗岩台基+雪松亲水木栈道+白钢H型门架+钛蓝金属屋面+天窗+夜景发光铭牌） |
