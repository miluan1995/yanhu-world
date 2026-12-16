# S3 共享 Trim（c/n/mr） · `tex.s3_trim`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

> **已撤出** · 2026-12-13 · 批准人 用户 · 原因：来源不明（repack_s3_kit.py 不在仓库），疑似照片像素

| 字段 | 值 |
|---|---|
| 类别 | 纹理图集 |
| 最新版本 | **v2** |
| 状态 | 已撤出 (`withdrawn`) |
| main 上版本 | v1 |
| 分支 / 提交 | modkit-withdraw-1 / 33eb572 |
| 开关 | ?s3=1 (默认关, stab-1) |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | — |
| 下一步 | 已撤出；如需同类件，按写实 1:1 自研或另找合规来源，重新登记 |

## 源文件
- `app/public/tex/s3/s3_trim_c.webp` 
- `app/public/tex/s3/s3_trim_n.webp` 
- `app/public/tex/s3/s3_trim_mr.webp` 
- `app/src/modules/s3campus.js` 

## 纹理
- app/public/tex/s3/s3_trim_c.webp · slot — · — · 122442 B · 许可 CREDITS 称程序化生成（repack_s3_kit.py，MIT）
- app/public/tex/s3/s3_trim_n.webp · slot — · — · 84530 B · 许可 CREDITS 称程序化生成（repack_s3_kit.py，MIT）
- app/public/tex/s3/s3_trim_mr.webp · slot — · — · 11746 B · 许可 CREDITS 称程序化生成（repack_s3_kit.py，MIT）

## Lookdev
- 镜头: —
- 最新运行: —
- 图: —

## 真实规格/参照
- CREDITS.md:271 · CREDITS 称程序化生成（repack_s3_kit.py，MIT）

## 已知缺口
- 【待核】repack_s3_kit.py 不在仓库，无法复核

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-13 | 18f7fe2 | 随 18f7fe2 入 main（当时对玩家默认开）；2026-12-13 stab-1 补登记，flag 改为默认关 |
| v2 | 2026-12-13 | 33eb572 | 撤出（用户 2026-12-13 批准）：来源不明（repack_s3_kit.py 不在仓库），疑似照片像素。处理：删除 3 张 webp；S3 6 件 GLB 内嵌的同名 38 B 占位图去掉；s3campus.js 材质回落为无贴图程序化顶点色（该套件无 trim 之前的版本） |
