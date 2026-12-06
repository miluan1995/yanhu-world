# 网上盐湖 · yanhu-world

运城市盐湖区 1:1 写实 3D 开放世界（浏览器）。目标是全写实；当前是 **v0.1 白模原型**。

在线试玩：https://miluan1995.github.io/yanhu-world/

## v0.1 白模原型包含
- 真实地形：Mapzen/Tilezen Terrain Tiles（SRTM）z15，8 m 网格，原点 = 运城钟楼（110.99099E, 35.01529N, WGS84）
- 真实路网：OpenStreetMap（烘焙进地表贴图，1 px ≈ 1 m）；盬街 = OSM way/296015829
- 约 8,900 栋楼：Overture / East Asian Buildings 轮廓 + 3D-GloBFP 高度（ML 估算，高层偏低）；钟楼小区统一按 13 层（≈39 m）
- 钟楼 / 鼓楼：按官方尺寸的体块占位（钟楼 台基 8.8 m、脊刹 28.82 m；鼓楼 通高 24 m，城台尺寸【待确认】）
- 第三人称：步行 / 电动车 / 汽车；PC 键鼠，手机虚拟摇杆
- 运城实时天气（Open-Meteo）+ 手动 晴/雨/雪/雾；北京时间昼夜（太阳位置按真实天文计算）

## 操作
WASD/方向键 移动 · Shift 跑 · 空格 跳 · 鼠标拖动 转视角 · 滚轮 远近 · 1/2/3 步行/电动车/汽车

## 目录
- `pipeline/build_world.py` 离线数据管线（输入为原始数据，不在仓库内）→ `app/public/data/`
- `app/` Three.js + Vite 前端

## 合并规则 / 渲染门禁
- `main` 只做快进（FF）推送，且只能推到**该 head sha 上的 push 门禁（Render gate, `.github/workflows/ci-gate.yml`）已绿**的提交；Pages（`pages.yml`）随 main 部署。
- 门禁在自托管 GPU 机 wb-2060s（RTX 2060）上跑 12 个门禁镜头，对比 `tools/cine/baselines/` 基线，dFLIP 带 .015。只在推送非 main 分支和手动触发时运行（公开仓库：自托管 runner 永不跑 pull_request）。详见 `tools/cine/baselines/README.md`。

## 待确认
盬街长度（地图约 762 m / 官方 1290 m）、鼓楼城台尺寸、钟楼小区各楼层数、3D-GloBFP 高层高度偏低。

数据来源与许可见 [CREDITS.md](CREDITS.md)。
