# 道路标线 · `mat.road_marks`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 道路 |
| 最新版本 | **v2** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / dc07f67 |
| 开关 | 默认开 (?rd3=0 关) |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/road-2/repo ENV.md §Road-2 |
| 报告 | ws:work/road-2/REPORT.md |
| 下一步 | road-3 亮度中性封条 |

## 源文件
- `app/src/modules/road.js` — M1MARKS, marksGLSL, RD3, rd3MarksGLSL, rd3Wetness, rd3SurfaceGLSL

## 纹理
- (analytic shader) · slot marks · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: causeway, platform, junction, eye×4
- 最新运行: 47632074247 (branch) vs 47631724187
- 图: 【待确认】

## 真实规格/参照
- GB 5768.3-2009

## 已知缺口
- 停止线南向 40 cm【估】
- road 区域 FLIP 混合 → 保持 opt-in

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main | M1MARKS 盐湖大道标线 |
| v2 | 2026-12-06 | dc07f67 | road-2: 按等级 GB 5768.3 标线 + 磨损 + 封条/补丁 + 雨天湿润 (合并, 默认关) |
