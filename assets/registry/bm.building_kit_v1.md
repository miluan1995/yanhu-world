# 可复用建筑资产套件 v1 · `bm.building_kit_v1`

> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。

| 字段 | 值 |
|---|---|
| 类别 | 建筑资产 |
| 最新版本 | **v1** |
| 状态 | 仅分支 (`branch_only`) |
| main 上版本 | — |
| 分支 / 提交 | feat/blender-reusable-building-kit-v1 / f8993e37eddd616182975f2f9bdd25c0f1e03633 |
| 开关 | 默认 |
| 面数 hi / lo | 3736 / 20 |
| draws | 60 |
| LOD 距离 (m) | F1 LOD0/LOD1 |
| 尺寸 | — |
| 变体 | — |
| 研究 | — |
| 报告 | tools/blender/BUILD_STATUS.md |
| 下一步 | 验证 contact sheet 持久文件并补 corner/street 镜头；在仓库工作树运行 registry_check.py --write、repo_rules.py、git diff --check 后创建 Draft PR |

## 源文件
- `tools/blender/yanhu_building_kit/archetypes.py` — build_archetype, resolve_overrides
- `tools/blender/yanhu_building_kit/generator.py` — generate_building
- `tools/blender/yanhu_building_kit/components.py` — create_facade_opening, create_shopfront, create_entrance
- `tools/blender/yanhu_building_kit/validator.py` — validate_asset
- `tools/blender/yanhu_building_kit/exporter.py` — export_glb
- `tools/blender/yanhu_building_kit/renderer.py` — render_review_shots
- `tools/blender/generate_building_batch.py` — main

- `tools/blender/BUILD_STATUS.md` 

## 纹理
- 无

## Lookdev
- 镜头: —
- 最新运行: Blender 5.3.0 · 9 个 M1 样本生成/预算检查/GLB 往返导入通过
- 图: —

## 真实规格/参照
- tools/blender/README.md
- B03533 preset dimensions/footprint sourced from buildings.json; facade details 【估】

## 已知缺口
- B03533 尚未照片验证；立面节奏、入口细节和屋顶设备仍标记【估】
- 交接文档要求的部分命名组件尚未逐项实现为独立组件 API
- 九个 front render 已执行，但 contact sheet 文件未确认可从工作区取回；corner/street 视角未完成
- registry_check.py --write 与 repo_rules.py 尚未在仓库工作树中实际执行

## 历史
| 版本 | 日期 | 提交 | 变化 |
|---|---|---|---|
| v1 | 2026-12-07 | b05b307b195f1adbd68928bcf7cd2e9cd8d13bf8 | 八类原型配置、九个样本在 Blender 5.3.0 生成并通过预算检查；五项破坏测试和九个 GLB 往返导入通过 |
