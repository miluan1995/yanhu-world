# Wave-2 消防栓（CC0） · `fu.w2_hydrant`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

> **已撤出** · 2026-12-13 · 批准人 用户 · 原因：Poly Haven 美式消火栓，与国标 SS100 室外地上消火栓不符

| 字段 | 值 |
|---|---|
| 类别 | 小摆件 |
| 最新版本 | **v2** |
| 状态 | 已撤出 (`withdrawn`) |
| main 上版本 | v1 |
| 分支 / 提交 | modkit-withdraw-1 / 33eb572 |
| 开关 | ?glbkit=1 (默认关, stab-1) |
| 面数 hi / lo | 1238 / ? |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 已撤出；如需同类件，按写实 1:1 自研或另找合规来源，重新登记 |

## 源文件
- `app/public/models/m4/hydrant.lite.glb` 
- `app/src/modules/glbkit.js` 

## 纹理
- app/public/models/m4/hydrant.lite.glb · slot — · — · 70264 B · 许可 Poly Haven / StarAtNyte1 aether-assets，CC0-1.0（CREDITS 登记）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:229 · Poly Haven / StarAtNyte1 aether-assets，CC0-1.0（CREDITS 登记）

## 已知缺口
- 【待核】上游具体文件 URL 未写入 CREDITS（只写了仓库名）
- 面数为 GLB accessor 实测（未计实例化），仓库无记载

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-09 | 1627f07 | 随 1627f07 入 main（当时对玩家默认开）；2026-12-13 stab-1 补登记，flag 改为默认关 |
| v2 | 2026-12-13 | 33eb572 | 撤出（用户 2026-12-13 批准）：Poly Haven 美式消火栓，与国标 SS100 室外地上消火栓不符。处理：删除 GLB；glbkit.js 去掉 hydrant 槽位与全部摆放点（?glbkit=1 不再摆消火栓） |
