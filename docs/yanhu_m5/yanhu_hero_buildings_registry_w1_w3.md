# 网上运城 (`yanhu-world`) 英雄建筑资产总登记表（Wave 1 – Wave 3）


- **登记时间**：2026-12-12
- **代码仓库与分支**：`miluan1995/yanhu-world`（分支 `feat/amap-pois-inject-1211`，HEAD `b595c9c`）
- **当前阶段**：Lookdev 与实机 WebGL 街景定版完成（`--stage lookdev`），累计 **12 套 2K PBR 英雄建筑原型 / 72 处真实 N0 临街地块挂载**
- **质量门禁**：`npm test` **43/43 PASS**，`vite build` **0 报错**，全部 12 栋落地基准对齐 `minZ = 0.000`
- **Google Drive 云盘归档目录**：`G/out/road_bldg_gaps_v1`（Folder ID: `1shRbo4jmFhzeO8eNvdTLnNyJyPYWRoWr`）


---


## 一、锁死工艺标准（每批必做 5 步，禁止省略）


1. **真开窗洞 + 通透玻璃 + 暖光室内**：墙体实体开洞（接缝 `bevel=0.0`），实体窗框/竖梃，通透玻璃（`Alpha 0.14 / Roughness 0.03 / IOR 1.52 / Specular 1.0`），内置暖光室内贴图（`Emission 2.6–3.0`）。
2. **实体几何倒角**：所有外凸线条、立柱、窗台、过梁、雨棚、檐口、台阶、屋顶框体均执行 `bmesh.ops.bevel`。
3. **4 层顶点色旧化（`wall_weathering`, `Fac=1.0`）**：底部 1.35m 泛潮暗化、层间线脚雨水压暗、竖向雨痕调制、底面 AO（`normal.z < -0.5` -> `*= 0.74`）。
4. **全 glTF 原生 2K PBR 贴图**：所有建筑立面与构件均采用独立烘焙 2048×2048 PBR 贴图集（`normal_strength 1.15–1.32`），严禁依赖 Blender 独有 `MixRGB(tint)` 节点以免导出 glTF 丢色。
5. **双阶段实景验收**：先以导出 `.glb` 重导入 Blender Cycles（Filmic + Medium High Contrast + 低角度下午斜阳 + 柏油人行道底座）过 Lookdev，再接入真实 `yanhu-world/app/dist/index.html` 跑无头 Chromium Three.js WebGL 街景截图过实机。


---


## 二、12 栋英雄建筑资产清单（72 处真实 N0 落点）


### Wave 1（老城街区与早期住宅 — 24 处落点，开关 `?w1hero=0`，Commit `3ff468c` / `fb9502a`）


| 编号 | 建筑名称 | 模型文件 (`app/public/models/wave1/`) | Lookdev 体积 | N0 落点数 | 状态 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| W1-01 | 老城沿街底商混合楼 | `W1_01_oldtown_mixed_hero.glb` | 23 MB | 7 | Lookdev + 实机 WebGL ✅ |
| W1-02 | 鼓楼/老街 3F 仿古商铺 | `W1_02_gujie_3f_hero.glb` | 23 MB | 8 | Lookdev + 实机 WebGL ✅ |
| W1-03 | 老小区 6F 砖混住宅 | `W1_03_oldres_6f_brick_hero.glb` | 22 MB | 3 | Lookdev + 实机 WebGL ✅ |
| W1-04 | 老小区 5F 坡顶住宅 | `W1_04_oldres_5f_pitched_hero.glb` | 27 MB | 6 | Lookdev + 实机 WebGL ✅ |


### Wave 2（城中村、新建高层、公建与盐湖文旅地标 — 24 处落点，开关 `?w2hero=0`，Commit `ae93cd1` + W2-04 v2 重做）


| 编号 | 建筑名称 | 模型文件 (`app/public/models/wave2/`) | Lookdev 体积 | N0 落点数 | 状态 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| W2-01 | 城中村自建小楼 (3F) | `W2_01_village_3f_hero.glb` | 28 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W2-02 | 新建小区现代高层 (12F) | `W2_02_newres_12f_tower_hero.glb` | 31 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W2-03 | 学校/医院公共主楼 (5F) | `W2_03_civic_school_hospital_hero.glb` | 31 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W2-04 | 盐湖文旅双层飞檐展馆 v2 (2F 地标) | `W2_04_saltlake_cultural_pavilion_hero.glb` | 35 MB | 6 | Lookdev v2 + 实机 WebGL ✅ |


### Wave 3（商业综合体、CBD 写字楼、工业厂房、河东大剧院 — 24 处落点，开关 `?w3hero=0`，Commit `b595c9c`）


| 编号 | 建筑名称 | 模型文件 (`app/public/models/wave3/`) | Lookdev 体积 | N0 落点数 | 状态 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| W3-01 | 运城现代商业综合体 (4F) | `W3_01_mall_plaza_4f_hero.glb` | 44 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W3-02 | 河东商务办公写字楼 (10F) | `W3_02_cbd_office_10f_hero.glb` | 47 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W3-03 | 盐湖工业园大跨度钢构厂房 | `W3_03_industrial_factory_hero.glb` | 34 MB | 6 | Lookdev + 实机 WebGL ✅ |
| W3-04 | 河东文化艺术中心 / 运城大剧院 | `W3_04_hedong_grand_theater_hero.glb` | 30 MB | 6 | Lookdev + 实机 WebGL ✅ |


> 注：当前 12 个 Lookdev 原版 GLB 未压缩总计约 375 MB（单文件 22–47 MB，全 2K PNG 贴图），后续 `--stage release` 批处理（Meshopt + WebP + LOD1）预计压缩 85%–90%。


---


## 三、Google Drive 云盘已归档交付物索引


- **Wave-1 实机 WebGL 街景验收图** (`yanhu_wave1_ingame_real_webgl.png`): https://drive.google.com/file/d/1ZzQYNV6f57p9vaV0uVT2I_yI40izzyd0/view?usp=drivesdk
- **Wave-2 Lookdev v2 验收图** (`wave2_all4_lookdev_proof_v2.png`): https://drive.google.com/file/d/14YeyMyBwfn27mKJ4ekwrlxPCFlwBpi8s/view?usp=drivesdk
- **Wave-2 实机 WebGL 街景验收图** (`yanhu_wave2_ingame_real_webgl.png`): https://drive.google.com/file/d/1f_S6GH4dnSEVbYmYwMviLHQL20OqB6V0/view?usp=drivesdk
- **Wave-2 地标 W2-04 v2 升级验收图** (`w2_04_landmark_v2_proof.png`): https://drive.google.com/file/d/1tJP-b3UegWHMzaATqIW4GnECHDgeUXyU/view?usp=drivesdk
- **Wave-2 实机挂载 Git 补丁** (`yanhu_wave2_hero_ingame_1212.patch`): https://docs.google.com/document/d/1wbQuer6gQYFo0BAtbixxwDc6m7sJYqdOlxFyFpIoPiE/edit?usp=drivesdk&ouid=107351731261083407307
- **Wave-3 Lookdev 验收图** (`wave3_all4_lookdev_proof.png`): https://drive.google.com/file/d/1TkpSMIUJ5M0y6i77Ahane1kydLRcUngZ/view?usp=drivesdk
- **Wave-3 实机 WebGL 街景验收图** (`yanhu_wave3_ingame_real_webgl.png`): https://drive.google.com/file/d/1iK8L6DwAQsqlp09xEQrZpKKw8I-If2im/view?usp=drivesdk
- **Wave-3 实机挂载 Git 补丁** (`yanhu_wave3_hero_ingame_1212.patch`): https://docs.google.com/document/d/1Hk43GeYOJ_cNV1c2vs1Mwk2UWe5wPt3063XW04jLPRY/edit?usp=drivesdk&ouid=107351731261083407307


---


## 四、下一步里程碑


1. **发布级轻量化批处理（`--stage release`）**：对全部 12 栋英雄建筑执行 Meshopt 几何压缩 + WebP 贴图压缩 + LOD1 远景减面，并重跑全城 72/72 同屏实机 WebGL 内存与帧率验证。
2. **Wave 4 扩展（可选）**：按 33 核心原型谱系继续补齐其余盐湖特色建筑、交通基建及村庄/公园模块。