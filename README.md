# 网上盐湖 · yanhu-world

运城市盐湖区 1:1 写实 3D 开放世界（浏览器）。现已完成 **v1.0 正式上线里程碑**（`main @ 152ec1fc`，PR #68–#72），默认零参数即可完整漫游运城主城、53 个小区、16 处地标传送点与七彩盐湖。

在线试玩：https://miluan1995.github.io/yanhu-world/

## v1.0 已上线能力
- **全城规划与街道标准**：`data/plan/plan.geojson` + `rules.json` + `interchanges.geojson`（382 街区、15 类用地、67 条命名道路、145 信号灯、24 地标、74 处立交/渠化结构），统一默认开启；街道设施、交通信号、行道树坑与高架桥按总规划自动装配。
- **地形与盐湖夜景**：Copernicus GLO-30 盆地与中条山地形；Sentinel-2 重描七彩盐池（IoU .906）；默认开启烘焙光照/AO、实时天气与北京时间太阳轨迹、盐湖观景台/盐湖碑/驿站暖光夜景（PR #70），并修复斜投影线性雾边缘发光球问题。
- **53 个 V10 小区与 S5 模块化街景**：全量 53 个住宅小区完成保窗 Meshopt 压缩（`279.07 MB -> 114.87 MB`，`-58.8%`，PR #71）；16 件 S5 模块化时代楼宇 GLB 通过实例化 LOD 池铺设 `2,791+` 栋 N0 普通建筑（含 PBR 夜景亮窗，PR #72）。
- **16 处地标昼夜漫游**：钟楼、鼓楼、运城博物馆、万达广场、运城站、运城北站、盐湖国际机场、南风广场、解州关帝庙（PR #68/#69 牌匾与红灯笼夜景）、池神庙、人民公园、中心医院、汽车站、运城学院等，桌面端与手机端竖屏实测 `0` 报错。
- **资产注册表**：`assets/registry/registry.json` 已登记 **218 项** 资产（`207` 项 `live_main`、`1` `live_flag`、`1` `research`、`9` `branch_only`，`0` 未登记、`0` 缺口）。
- **第三人称与交互**：步行 / 电动车 / 汽车（含共享单车与 Strada 驾驶视角）；PC 键鼠与手机触屏摇杆；实时天气（Open-Meteo + CAMS AOD）与朝向小地图/全屏地图。

## 操作
WASD/方向键 移动 · Shift 跑 · 空格 跳 · 鼠标拖动 转视角 · 滚轮 远近 · 1/2/3 步行/电动车/汽车 · M 小地图/全屏地图 · P 拍照模式 · E 交互上/下车

## 目录
- `data/plan/` 全城总规划输入（构建期输入，不发浏览器）
- `pipeline/` 离线数据构建管线 → `app/public/data/`
- `app/` Three.js + Vite 前端（`app/src/modules/` 为模块化渲染组件）
- `assets/registry/` 模块化资产注册表（218 项资产状态与门禁记录）
- `tools/` 规划生成/校验、街道套件、Blender 管线、截图与评审工具

## 合并规则 / 渲染门禁
- `main` 合并后由 `.github/workflows/pages.yml` 自动部署至 GitHub Pages；合并请使用 `--merge`（保留完整历史）。
- 自托管 GPU 门禁由 `wb-2060s`（RTX 2060 SUPER）执行，对比 `tools/cine/baselines/` 基线。详见 `tools/cine/baselines/README.md`。

数据来源与许可见 [CREDITS.md](CREDITS.md)，详细里程碑与门禁记录见 [docs/STATUS.md](docs/STATUS.md)。
