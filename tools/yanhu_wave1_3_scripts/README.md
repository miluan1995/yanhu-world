# 网上运城 (yanhu-world) Wave 1–3 英雄建筑脚本总包

本包包含 12 栋英雄建筑（Wave 1–3）的完整可复现生产脚本，可在 Mac 本地 Blender 直接改参数重出原版 GLB，再用 release_opt 脚本压体。

## 目录说明
- `pbr_bake/`：2K 原生 PBR 材质烘焙脚本（砖墙、灰浆、玻璃内景图集、旧化底图等）
- `blender_build/`：Wave-1 (`W1-01~04`)、Wave-2 (`W2-01~04` + `W2-04 v2` 地标重做)、Wave-3 (`W3-01~04`) 的 Blender 建模与 5 步 AAA 处理脚本
- `lookdev_render/`：Cycles Lookdev 四宫格棚拍验收渲染脚本
- `placements/`：72 处真实 N0 地块自动选址与朝向匹配脚本
- `release_opt/`：Meshopt + WebP + LOD1 批处理压体脚本、`validate_yanhu_glb.py` 质检脚本及压体数据报告 (`release_opt_report.json`)
