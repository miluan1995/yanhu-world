# 盐湖卤水水面 · `env.brine`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 水 |
| 最新版本 | **v3** |
| 状态 | main 已上线 (`live_main`) |
| main 上版本 | v3 |
| 分支 / 提交 | main / b5918ab |
| 开关 | 默认开 (defaults-on-1); ?wat2=0 = 旧外观; &swl= 岸线水位偏移 |
| 面数 hi / lo | 新增 0 (仅着色器) |
| draws | 0 |
| LOD 距离 (m) | — |
| 尺寸 | — |
| 变体 | — |
| 研究 | ws:work/det-water-1/RESEARCH.md |
| 报告 | ws:work/det-water-1/REPORT.md |
| 下一步 | det-water-1 R2+: W3 镜像 mip 模糊 / W2 Toksvig σ² (待 sky-1); 岸线 SDF → 弯月面 |

## 源文件
- `app/src/saltlake.js` — build (---------- brine ---------- 段), rippleNormals, planar mirror pass (Lengyel/clip plane), shoreWet (wat2 岸线四区: 水膜/湿带/硝花线)

## 纹理
- app/public/data/saltlake/tex/rip_col.jpg + rip_nor.jpg · slot ripple · 【待确认】 · ? B · 许可 【待确认】

## Lookdev
- 镜头: lookdev_water_near_noon, lookdev_water_shore_noon, lookdev_water_shoreE_noon, lookdev_water_dyke_noon, causeway_noon, platform_noon
- 最新运行: det-water-1 R1: LD_off 47661478392 / LD_on 47661489658; no-break SL pair on cb62e07 base — see REPORT
- 图: ws:work/det-water-1/cmp/

## 真实规格/参照
- 屿境 causeway 照片 (r7 #1d6577 青蓝卤水)
- Bruneton 2010 / SoT SIGGRAPH18 (方法)

## 已知缺口
- W1–W8, W10–W12: 1-tap 硬镜像, 无 mips, 无 σ², 固定涟漪滚动
- 水侧弯月面/σ²_shore 需岸线 SDF (未建)
- 膜区无法线压平; bank.json 灌木未湿
- 硝花覆盖率 .2/.1 【估】; 岸墙水位 WL−WS 【估】

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 【待确认】 | main (r7 色/镜像 MSAA) | 卤水: 平面镜像 + 涟漪法线 + 池塘弱镜像 (live) |
| v2 | 2026-12-07 | 96f7ac9 | det-water-1 R0+R1: lookdev 4 镜头 + 岸线四区 shoreWet (湿带 0.18–0.62 m / 2–6 cm 水膜 / 硝花线), ?wat2=1 合并默认关 |
| v3 | 2026-12-07 | b5918ab | wat2 岸线四区默认开 (用户 12-07 18:29 批准, on/off 对比后); ?wat2=0 恢复旧外观 |
