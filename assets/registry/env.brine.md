# 盐湖卤水水面 · `env.brine`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 水 |
| 最新版本 | **v1** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v1 |
| 分支 / 提交 | main / f887184 |
| 开关 | 默认 |
| 面数 hi / lo | — |
| draws | — |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-water-1/RESEARCH.md |
| 报告 | ws:work/det-water-1/REPORT.md |
| 下一步 | L03 gate: regs FLIP ≤.015 ×8 + eye check wet band at waterline (else &swl=±0.3) → v2-pre branch_only if PASS |

## 源文件
- `app/src/saltlake.js` — build (---------- brine ---------- 段), rippleNormals, planar mirror pass (Lengyel/clip plane)

## 纹理
- app/public/data/saltlake/tex/rip_col.jpg + rip_nor.jpg · slot ripple · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: causeway_noon, platform_noon
- 最新运行: det-water-1 a92ce54 ?wat2=1 R1: LD_off/LD_on done 2026-12-07 00:55 — eye: shoreE 湿带贴水线 (riprap 暗带+接触光膜, 不浮不沉), shore 墙脚差异 6% px, near/dyke ≈0; SL_off 47661500193 / SL_on 47661520947 still rendering
- 图: —

## 真实规格/参照
- 屿境 causeway 照片 (r7 #1d6577 青蓝卤水)
- Bruneton 2010 / SoT SIGGRAPH18 (方法)

## 已知缺口
- W1–W12: 1-tap 硬镜像, 无 mips, 无 σ², 固定涟漪滚动, 无岸线分区
- ?wat2=1 R0–R7 未批准

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main (r7 色/镜像 MSAA) | 卤水: 平面镜像 + 涟漪法线 + 池塘弱镜像 (live) |
