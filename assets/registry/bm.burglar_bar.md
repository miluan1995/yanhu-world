# 防盗窗 · `bm.burglar_bar`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑模块 |
| 最新版本 | **v1.1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / f887184 |
| 开关 | 默认 |
| 面数 hi / lo | 0 / 0 |
| draws | 0 |
| LOD 距离 (m) | 2 px fade |
| 尺寸 | {"bar_sp": 0.11, "proj": [0, 0.15]} |
| 变体 | flush_inset (shader) |
| 研究 | — |
| 报告 | ws:work/kit-1/REPORT.md |
| 下一步 | det-bldg-1 R2: round(W/0.11) 栏 Ø20 + 阴影副本; 背街/老楼 0.15 m 笼 InstancedMesh ≤300 tris/窗, +1 draw |

## 源文件
- `app/src/bldgkit.js` 

## 纹理
- — · slot shader bars (KIT_GLSL) · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- skill A5 (GB 50352 ≤0.11 m)
- 运城市政府令第2号(2019) §11(二) 防盗网平镶内嵌或隐形 → main streets flush (inferred)

## 已知缺口
- 卡片原写 hi_cage 300 tris / 1 draw 有误: 代码无笼子实例
- 栏距 0.24 m > 规范 0.11 m
- 无投影/立体感
- kit-1 标记 partial

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: partial; impl = main 现有代码 |
| v1.1 | 2026-12-06 | f887184 | 卡片订正: 只有着色器画栏 (0.24 m 间距), 无笼子实例 (原 300 tris/1 draw 删除); 代码未改 |
