# 运城盐湖国际机场航站楼（可步入出发大厅） · `lm.airport`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 特色建筑 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | city-landmarks-glb-1209 / 5a526bf |
| 开关 | ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） |
| 面数 hi / lo | 26308 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | {"h": [18, 24], "w": [160, 210]} |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |

## 源文件
- `app/src/modules/citylandmarks.js` 
- `app/public/models/landmarks/yuncheng_airport.glb` 

## 纹理
- app/public/models/landmarks/yuncheng_airport.glb · slot 内嵌 PBR (漫反射/法线/粗糙度/中文标识/叶脉 alphaMode MASK) · — · 2912444 B · 许可 本项目自研 Blender PBR 资产（MIT / 无第三方限制）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- tools/city/web_task3_landmarks_2026-12-08.json（公开文献数值, 仅数字与文字）
- T1 2.7 万㎡ + T2 2.8 万㎡ + 连廊 700 ㎡（2025 口径）; 屋顶高 18-24 m【估】、单楼面宽 160-210 m【估】

## 已知缺口
- .blend 源文件不在仓库 (文档称已随邮件发出), 后续只能改 GLB
- 分支未合 main, 渲染门禁未跑
- landmarks.json 仍是钟楼/鼓楼两项, 与这 6 座无关; 模块头声称的"鼓楼实测尺寸精修"在文件里没有对应代码
- 面数取自 GLB accessor 实测, draws 未实测 (primitives 386)

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-09 | 5a526bf | 随 5a526bf 挂载到 city-landmarks-glb-1209 (未合 main) |
