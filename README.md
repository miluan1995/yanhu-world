# 网上盐湖 · yanhu-world

运城市盐湖区 1:1 写实 3D 开放世界（浏览器）。目标是全写实；当前已从早期白模原型推进至 **城市总规划先行（`M0 → M7`）与模块化资产管线阶段**（`main` 基线 `b582bef`）。

在线试玩：https://miluan1995.github.io/yanhu-world/

## 当前已上线能力
- **城市总规划（M0 + M1，`?plan=1` 默认关）**：`data/plan/plan.geojson` + `rules.json` + `interchanges.geojson`（382 街区、15 类用地、67 条命名道路、145 信号灯、24 地标、74 处立交/渠化结构），由 `pipeline/build_city.py` 统一读取并附带 `tools/city/plan_validate.py` 校验。
- **地形与盐湖**：Copernicus GLO-30 盆地与中条山地形；Sentinel-2 重描七彩盐池（IoU .906）；默认开启烘焙光照/AO（`bake-8`）、实时天气与风驱动云/植被（`weather-fix-1` / `cloud-1`）、曝光曲线（`exposure-1`）、沥青路面（`rd2`）、植被调色（`veg-grade-1`）、近景草叶（`gr4+gr4b`）与盐湖卤水岸线（`wat2`）。
- **城区与建筑**：钟楼 2 km² 核心区 + 盐湖区北部（GloBFP 18.2 万栋）+ 解州走廊与关帝庙；已建立 67 项模块化资产注册表（`assets/registry/registry.json`，48 项已上线 `main`），含街道家具（`?kitv=2` / `?propd=1`）、楼宇细节与做旧（`?bldg2=1`）、朝向小地图与全屏地图（`?map=1`）及共享单车交互占位（`?veh=1`）。
- **第三人称与环境**：步行 / 电动车 / 汽车；PC 键鼠与手机虚拟摇杆；运城实时天气（Open-Meteo + CAMS AOD）与北京时间真实天文太阳位置。

## 操作
WASD/方向键 移动 · Shift 跑 · 空格 跳 · 鼠标拖动 转视角 · 滚轮 远近 · 1/2/3 步行/电动车/汽车 · M 小地图/全屏地图（开启 `?map=1` 时）

## 目录
- `data/plan/` 全城总规划输入（`plan.geojson`、`rules.json`、`interchanges.geojson`，构建期输入，不发浏览器）
- `pipeline/` 离线数据构建管线（`build_world.py`、`build_city.py` 等）→ `app/public/data/`
- `app/` Three.js + Vite 前端（`app/src/modules/` 为模块化渲染组件）
- `assets/registry/` 模块化资产注册表（67 项资产状态与门禁记录）
- `tools/` 规划生成/校验、街道套件、Blender 管线、截图与 FLIP/ΔE 评审工具

## 合并规则 / 渲染门禁
- `main` 只做快进（FF）推送，且只能推到**该 head sha 上的 push 门禁（Render gate, `.github/workflows/ci-gate.yml`）已绿**的提交；Pages（`pages.yml`）随 `main` 自动部署。
- 自托管 GPU 门禁由 `wb-2060s`（RTX 2060 SUPER）与 `gpu3-3070`（RTX 3070，Edge 无头均值约 26 s/张）执行，对比 `tools/cine/baselines/` 基线，dFLIP 容差 `.015`；只在推送非 `main` 分支和手动触发时运行（公开仓库自托管 runner 永不跑 `pull_request`）。详见 `tools/cine/baselines/README.md`。

## 路线图（M0 → M7）
`M0 总规划研究` ✅ → `M1 规划入库 (?plan=1)` ✅ → `M2 城市地面 (G4)` → `M3 路断面/立交桥高` → `M4 街道摆件缺口` → `M5 建筑语义与逐街批产` → `M6 P2–P8 扩展` → `M7 北区`

数据来源与许可见 [CREDITS.md](CREDITS.md)，详细里程碑与门禁记录见 [docs/STATUS.md](docs/STATUS.md)。
