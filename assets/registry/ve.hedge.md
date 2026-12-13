# 绿篱(红叶石楠/金森女贞) · `ve.hedge`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 树木 |
| 最新版本 | **v2** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | v1 |
| 分支 / 提交 | det-hedge-1 / 856eb6c |
| 开关 | ?hedge2=1 (knobs ?h2c= ?h2t= ?h2g= ?h2n= ?h2f=) |
| 面数 hi / lo | per_m 40 |
| draws | 1 |
| LOD 距离 (m) | [55, 400] |
| 尺寸 | {"h": [0.6, 1.0]} |
| 变体 | hongye_shinan, jinsen_nvzhen, ball_1m |
| 研究 | ws:work/det-hedge-1/RESEARCH.md |
| 报告 | ws:work/det-hedge-1/REPORT.md |
| 下一步 | 用户决定是否默认开；可选: 2 m 叶片换成拉长叶形噪声、按参考照片校色 |

## 源文件
- `app/src/saltlake.js` — hedge2Mat, build (hedge belt)
- `app/src/modules/vegetation.js` — cardFade

## 纹理
- — · slot M2 hedgeCard · — · 0 B · 许可 【待确认】
- — · slot hedge2 procedural (shader only) · — · 0 B · 许可 own-procedural

## Lookdev
- 镜头: lookdev_hedge_2m_noon, lookdev_hedge_15m_noon, lookdev_hedge_80m_noon, eye_noon, lookdev_hedge_2m_dusk, lookdev_hedge_15m_dusk, lookdev_hedge_80m_dusk, eye_dusk
- 最新运行: local SwiftShader 2026-12-13 (off_b/off_c vs on_f1/on_f2): same-camera draws/tris identical, GL 0 (eye 27/28 off & on = baseline city init)
- 图: ws:work/det-hedge-1/cmp/sbs_15m_noon.jpg (+ sbs_2m/80m/eye × noon/dusk; OFF|ON)

## 真实规格/参照
- 运城城管局 2024-10-14: 红叶石楠绿篱、金森女贞绿篱、球类
- ccgp 2024: 红叶石楠 高60cm 冠幅25cm; 红叶石楠球 冠幅1–1.2 m

## 已知缺口
- 2 m 叶片 Voronoi 小面略显几何（像鳞片），未用参考照片校色
- 傍晚镜头整体过暗，off/on 都难以判读（基线曝光，不在本任务范围）
- 色值 5a6c2c/667a34 为估计值【估】
- 未推送、未跑 ci-gate（GitHub 连接器未连接）
- hedgeCard 许可沿用【待确认】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-06 | 919c9f7 (kit-1, spec record) | kit-1 清单入档: partial; impl = main 现有代码 |
| v2 | 2026-12-13 | 856eb6c | det-hedge-1: ?hedge2=1 程序化修剪绿篱着色（20 cm 叶团+5 cm 叶片、阴影孔、顶/侧/脚明暗、顶棱出挑卡片）；默认关；同机位 +0 draws +0 tris、贴图 0 B、GL 0；迷彩斑消失 |
