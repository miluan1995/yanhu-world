# 运城鼓楼 · `lm.gulou`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v3** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/batch2-gulou-bus-taxi-pbr / 652d2ab |
| 开关 | 默认开 (?gulouglb=0 回落程序化) |
| 面数 hi / lo | 11454 / ? |
| draws | 10 |
| LOD 距离 (m) | — |
| 尺寸 | {"L": 14.0, "W": 14.0, "H": 24.0} |
| 尺寸来源 | 运城鼓楼建筑规范 + app/src/landmarks.js base=14m top=24m |
| 变体 | — |
| 研究 | ws:work/lm-1/RESEARCH.md §C (gj-kit 11 件) |
| 报告 | ws:work/lm-1/REPORT.md |
| 下一步 | 用户审片前后对比图通过后合入 main |

## 源文件
- `app/public/models/landmarks/gulou.glb` — lm_gulou_yuncheng_v3
- `tools/assets/build_gulou_blender.py` — build_gulou
- `tools/assets/build_gulou_textures.py` — build_all
- `app/src/landmarks.js` — buildLandmarks, gulouNight

## 纹理
- embedded WebP PBR · slot baseColor/ORM/normal · 512x512 (plaque 1024x512) · 906344 B · 许可 MIT own-generated

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- zh.wikipedia 运城鼓楼
- 清式斗口规则 (梁思成 卷二十八 等, 摘要)
- 大同鼓楼 (比例参照)

## 已知缺口
- —

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v0 | 2026-12-06 | — | lm-1 研究+规格 (无代码) |
| v1 | 2026-12-10 | 834ad7d | 运城鼓楼 PBR 地标成品入库上线 (lm_gulou_yuncheng_pbr.glb) |
| v2 | 2026-12-13 | stab-1 | 撤出 Hunyuan3D 产物（许可），状态改为 gap；运行时该槽位跳过加载；鼓楼回落到 7af3c03 程序化模型 |
| v3 | 2026-12-18 | 652d2ab | 自研 MIT Blender 5.3 重建运城鼓楼二层重檐歇山 PBR GLB（11,454 tris / 10 draws，Blender QA 全绿）并接入 landmarks.js（零新增光源夜景方案），填补 stab-1 撤出缺口 |
