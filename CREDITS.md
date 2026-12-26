# 数据来源与许可

| 数据 | 用途 | 许可 |
|---|---|---|
| © OpenStreetMap 贡献者 | 路网、水体/绿地、中条山风机位置（r6） | ODbL 1.0 |
| Overture Maps Foundation / East Asian Buildings (doi:10.5281/zenodo.8174931) | 建筑轮廓 | CC BY 4.0 |
| 3D-GloBFP (Che et al., 2024) | 建筑高度 | CC BY 4.0 |
| Mapzen / Tilezen Terrain Tiles (SRTM) | 地形 | 公有领域 / 署名 |
| ESA WorldCover 2021 v200 | 地表覆盖（盐湖条带；r6 起含中条山前平原农田/村镇与山体林草配色、村镇建筑分布） | CC BY 4.0 |
| Copernicus GLO-30 DEM (© DLR e.V. 2010-2014, © Airbus DS 2014-2018, Copernicus / ESA) | 盐湖地形 (`data/saltlake`)；中条山正面 `data/saltlake/face.bin` + 烘焙色 `tex/face_col.jpg` 与 50 m 旧版 `tex/face_col50.jpg`（r13，`?face50=1`；配色按 ESA WorldCover，见上行）（`pipeline/build_saltlake_face.py`，由 DEM 派生） | Licence for the use of the Copernicus WorldDEM-30 (COP-DEM-GLO-30-F)：允许复制、分发、公开传播、改编（署名，见下） |
| ambientCG Snow010A（https://ambientcg.com/view?id=Snow010A，Color + NormalGL，512 px 缩样 → `crust_col.jpg`, `crust_nor.jpg`） | 盐壳 (`data/saltlake/tex/`) | CC0 1.0 |
| Poly Haven brown_mud_dry（Rob Tuytel，https://polyhaven.com/a/brown_mud_dry，diff + nor_gl，512 px 缩样 → `dyke_col.jpg`, `dyke_nor.jpg`） | 堤坝 / 堤岸土 (`data/saltlake/tex/`) | CC0 1.0 |
| ambientCG Ground094A（https://ambientcg.com/view?id=Ground094A，Color + NormalGL，512 px 缩样 → `mud_col.jpg`, `mud_nor.jpg`） | 盐池岸湿泥 (`data/saltlake/tex/`) | CC0 1.0 |
| ambientCG Ground054（https://ambientcg.com/view?id=Ground054，Color + NormalGL，512 px 缩样 → `rip_col.jpg`, `rip_nor.jpg`） | 乱石护坡 (`data/saltlake/tex/`) | CC0 1.0 |
| Poly Haven leafy_grass (`data/saltlake/tex/grass_col.jpg`, `grass_nor.jpg`，512 px 缩样) | 堤顶绿化带草地（r8） | CC0 |
| 盐池/堤坝轮廓 | 自绘矢量（参照 2024-04-09 卫星影像描绘，不含任何影像像素） | — |
| ambientCG Leaking001, Leaking008, ManholeCover008, Grate001 (Lennart Demes) | 钟楼城台流痕、井盖、雨水箅子贴花 (`tex/aging/decals_cc0.webp`) | CC0 |
| Basis Universal transcoder (Binomial, via three.js examples) | KTX2 纹理解码 (`basis/`) | Apache-2.0 |
| 钟楼 / 广场 GLB (`models/`) | 自建 Blender 程序化几何与纹理（不含照片像素） | 本仓库 |
| Open-Meteo | 实时天气（运行时请求） | CC BY 4.0 |
| three.js | 渲染 | MIT |
| 近景材质（r11）：人行道灰色透水砖、绿篱叶团噪声、路缘石花岗岩斑点、驿站门面、沿湖建筑立面窗格 | `app/src/saltlake.js` `paverTexture()` / `worldDetail()`、`app/src/materials.js` `facadeTexture()`（自写程序纹理；颜色取自离线参考照片的数值，不含照片像素） | 本仓库 MIT |
| 体积积云方法参考：three.js `examples/webgl_volume_cloud.html`（盒体光线步进结构）、takram-design-engineering/three-geospatial `packages/clouds`（双瓣 HG 相函数、Oz 多次散射倍频、Frostbite 能量守恒积分） | `app/src/vcloud.js`（自写实现，未拷贝代码，r10） | MIT / MIT |
| 近景草叶 / 地被方法参考（grass-1）：Ghost of Tsushima GDC 2021（顶点着色器网格草叶、贝塞尔叶片、风场）、Outerra 草地渲染、Horizon Zero Dawn GDC 2018（保覆盖率 mip）、kitchenbeats / boona13 草地示例（MIT）、three-stylized（MIT） | `app/src/modules/grass.js`、`app/src/modules/veggrade.js`、`app/src/saltlake.js`（自写实现，未拷贝代码；仅借鉴方法） | MIT / MIT / MIT |
| 沥青无格纹平铺（det-road-1b，`?rd5=1` 默认关）：Morten S. Mikkelsen hex-tiling（JCGT 11(3) 2022，mmikk/hextile-demo `hextiling.h` 的 TriangleGrid / MakeCenST / LoadRot2x2 / 亮度加权混合移植为 GLSL ES 3.0，© 2022 mmikk）；手机档 2 采样随机混合仅借鉴 Inigo Quilez《Texture repetition》方法 3（自写，未拷贝代码）；沥青 1 m 烘焙图块方法参考 StarKnightt/night-street `surfaces.ts`（自写，未拷贝代码）；补丁间距规则参考 Santiago GDC 2024 | `app/src/modules/roadtile.js` | MIT / 仅方法 / MIT / 仅方法 |

Copernicus DEM 署名（许可第 6 条）：produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

仓库不含任何第三方照片；社交平台与新闻图片仅作离线参考，不收录、不转载。

## v0.2 近景 PBR 贴图（`app/public/tex/`，1eecc3b）
全部 Poly Haven CC0 1.0（https://polyhaven.com/license），1K 原图（Diffuse / ARM / nor_gl）。
| 素材 | 文件 | 来源 |
|---|---|---|
| asphalt_02（Rob Tuytel） | `asphalt_02_Diffuse.webp`, `asphalt_02_arm.webp`, `asphalt_02_nor_gl.webp` | https://polyhaven.com/a/asphalt_02 |
| large_grey_tiles（Rob Tuytel） | `large_grey_tiles_Diffuse.webp`, `large_grey_tiles_arm.webp`, `large_grey_tiles_nor_gl.webp` | https://polyhaven.com/a/large_grey_tiles |
| pavement_04（Jan Burghardt） | `pavement_04_Diffuse.webp`, `pavement_04_arm.webp`, `pavement_04_nor_gl.webp` | https://polyhaven.com/a/pavement_04 |
| plastered_wall_02（Charlotte Baglioni） | `plastered_wall_02_Diffuse.webp`, `plastered_wall_02_arm.webp`, `plastered_wall_02_nor_gl.webp` | https://polyhaven.com/a/plastered_wall_02 |
| roof_tiles（Stephan Seeliger） | `roof_tiles_Diffuse.webp`, `roof_tiles_arm.webp`, `roof_tiles_nor_gl.webp` | https://polyhaven.com/a/roof_tiles |
| wood_table_001（Dimitrios Savva, Rico Cilliers） | `wood_table_001_Diffuse.webp`, `wood_table_001_arm.webp`, `wood_table_001_nor_gl.webp` | https://polyhaven.com/a/wood_table_001 |

## 工具代码（tools/cine）

| 来源 | 用途 | 许可 |
|---|---|---|
| scenario-labs/skills（commit 0a105d2） | `tools/cine/` 渲染器与 QA 脚本（部分拷贝/改写，文件头注明；许可全文见 tools/cine/THIRD_PARTY_NOTICES.md） | MIT，© 2026 Scenario Inc. |
| NVlabs/flip `flip_api.py` | `tools/cine/qa/third_party/flip/` FLIP 指标 | BSD-3-Clause，© NVIDIA |


## 烘焙工具（tools/bake，`?bake=1`，bake-wip）

| 来源 | 用途 | 许可 |
|---|---|---|
| Blender 4.2.3 LTS（官方 tarball，仅在 GitHub Actions 中作为工具运行） | Cycles 俯视正交渲染：太阳可见度 + 天空/反弹相对光照 | GPL（工具；仓库不含 Blender 代码） |
| bishrulhaq/placeforge-landmark `engine/pf_bake.py`（commit ab2ce92） | 方法：俯视光照图、统一灰反照率 (0.34/0.30/0.25) + 漫反射反弹、除以“开阔全日照”参照得相对光照（此处改为逐像素参照）；8 位存图先设色彩空间。`tools/bake/bake_blender.py` 为自写，文件中注明借用处 | MIT，© 2026 Bishrul Haq |
| EL4CTEO/blender-skills `blender-asset-qa/qa_check.py`（commit e21818b） | 烘焙前硬闸门（工作流运行时克隆，不收录进仓库） | MIT，© 2026 EL4CTEO |
| 本仓库 Blender 烘焙输出 `data/saltlake/bake/`（`bake_plain.webp`, `bake_strip.webp`：`tools/bake/bake_blender.py` 在 Actions 中烘焙；`lm/lm_arch.webp`, `lm/lm_cwrail.webp`, `lm/lm_platform.webp`：GPU3 Blender 4.2.3 Cycles 光照图，`tools/bake/lm/pack_lm.py` 打包） | 太阳可见度 / 天空遮蔽 / 光照图（不含照片像素） | 本仓库 MIT（同其它自建素材行） |

### r12 (v0.13) 逐楼立面
| 来源 | 用途 | 许可 |
|---|---|---|
| 自写 `app/src/facades.js` + `tools/facades/gen_facades.py` | 8 种立面（90 年代瓷砖多层、翻新灰砖、粉砖、板楼高层、老街砖混底商、青砖平房、商业玻璃幕墙、原通用开间）× 上层/底商两行画布图集；逐楼风格、底商、墙色（数值） | 本仓库 MIT |
| 豆包 F 组街道实拍（仅本地参考，不入库） | 只读取层数/开间/阳台/底商形式与墙面颜色数值，不使用任何照片像素 | 参考，不分发 |

### r13 (v0.14) 屋顶 / 底层 / 池神庙三大殿
| 来源 | 用途 | 许可 |
|---|---|---|
| 自写 `app/src/roofs.js` | 按风格的屋顶：青瓦硬山/悬山、女儿墙、楼梯间、水箱、太阳能热水器、屋顶大棚、电梯机房；底商入口雨棚；瓦垄/真空管纹理为着色器程序纹理 | 本仓库 MIT |
| OpenStreetMap（city-1 本地摘录，经 tools/facades/gen_facades.py `--osm`） | building:levels / height / roof:shape / 名称匹配到轮廓（facades.json lv / rf / hide） | ODbL，© OpenStreetMap contributors |
| 盐湖区文物保护中心（山西新闻网 2024-11-15）、百度百科「池神庙及盐池禁墙」 | 三大殿平面尺寸（中殿 21.43×21.20 m，东西殿 18.26×17.74 m）、重檐歇山、筒板布瓦 + 琉璃剪边的形制文字描述；仅用数字与文字，不用图片 | 事实数据引用 |

### r14 盐池地貌：盐田格局 / 盆地 30 m / 中条山北坡
| 来源 | 用途 | 许可 |
|---|---|---|
| Sentinel-2 L2A（Earth Search v1 `sentinel-2-l2a`，瓦片 49SDU/49SEU，2024-05-14、2024-08-12；2025-08-12 仅作独立检验） | 盐田池形/堤宽（B11 SWIR 线性解混求每像元陆地比例，按池/堤邻域面积对齐）、每池夏季颜色 water.json `cs`（2024-08-12 池内中位数，按夏季调色板均值缩放）、盆地低地烘焙颜色（湖面以上 <110 m，190 m 渐隐）、face 网格中 S2 判为水面的格点压到湖面下 | Copernicus Sentinel data 2024（免费使用，须署名：contains modified Copernicus Sentinel data 2024） |
| Copernicus GLO-30 DSM | 中条山北坡与盐池盆地改为 30 m 网格（face.bin，原 50 m；?face50=1 → r13） | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA |
| 自写 work 脚本 ponds.py / s2fetch.py（COG 区间读取）与 `pipeline/build_saltlake_face.py` 修改 | 处理流程 | MIT（同仓库） |

## 城区底座 city-1/2（v0.16 起随 `?sl=1` 默认开启，`?city=0` 关闭；`pipeline/build_city.py` + `pipeline/city/`）

瓦片（`app/public/data/city/`）不入库：Pages / 审阅截图工作流用 `pipeline/city/build.sh` 现场构建并缓存。输入数据包
`city-src-v2.tar.gz`（`pipeline/city/prep_city_src.py` 生成，sha256 固定于 `pipeline/city/source.env`）放在只存数据的
`city-src` 分支（不并入 main），包内 README.txt 附各数据署名/许可；其中 OSM 派生部分按 ODbL 提供。city-2 范围向南扩到
盐池北岸（lat ≈ 34.976），立面/屋顶沿用 r12/r13 规则（`tools/facades/gen_facades.py` 风格与色板、roofs.js 屋顶规则的
Python 移植），均为本仓库自写代码。

| 来源 | 用途 | 许可 / 署名 |
|---|---|---|
| Copernicus GLO-30 DEM，tiles N34/N35 × E110/E111（AWS open data `copernicus-dem-30m`） | 12.8 × 16 km 城区地形（DSM → 5×5 最小值 + 7×7 平滑近似地面【估】；边缘与 far/face/北区网格融合） | Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved |
| ESA WorldCover 10 m 2021 v200，tiles N33E108 / N33E111 | 地表底色（按类配色） | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium，CC BY 4.0 |
| OpenStreetMap（API 0.6 map 调用，2026-12-03） | 道路、水体、用地、420 栋楼的轮廓与 building:levels（61 栋），立面/底商规则用的道路名与等级 | © OpenStreetMap contributors，ODbL |
| 3D-GloBFP（Che et al. 2024, ESSD 16:5357），tiles 2285 / 2307（figshare 54101471 / 54107147） | 楼体轮廓 + 机器学习高度（97 %） | CC BY 4.0，https://doi.org/10.5194/essd-16-5357-2024 |
| CMAB（Zhang, Zhao, Long 2025, Sci Data 12:430），city 341 | 第二高度（2.6 %）、功能类别（屋顶形式推断） | CC BY 4.0，https://doi.org/10.6084/m9.figshare.27992417 |
| meshoptimizer `gltfpack` 1.3（npm，构建工具，仓库不含其代码） | glTF meshopt 压缩 + 量化 | MIT |

## city-4（v0.17）：城区街道层、塔楼层数、堤东岸植被
- 城区 LOD0 街道层（`pipeline/build_city.py` street 段 + `app/src/city.js` streetKit）：车行道 / 路缘石 / 人行道 / 广场 / 水面 /
  行道树与绿地树，几何全部来自上表 OpenStreetMap（ODbL）道路、用地与水系；车道线为着色器程序生成（本仓库自写）；
  路宽、人行道宽、默认车道数、树距为【估】。
- 塔楼高度 `pipeline/city/tower_heights.json`（towers-r15b，955 个轮廓的层数 / 高度）：OpenStreetMap building:levels（ODbL）
  与公开楼盘 / 二手房列表页（房天下、58 同城、新闻）人工摘录的层数事实（仅数字，逐栋来源 URL 存于仓库外）；band-* /
  nearest-estate 规则为【估】，只抬高不降低。
- 盐湖堤东岸植被 `app/public/data/saltlake/bank.json`：Contains modified Copernicus Sentinel data 2024（Sentinel-2 L2A，
  2024-05-14 / 2024-08-12，Earth Search 公开 COG），按堤中线逐站取 NDVI 与反照率。

## city-7（v0.20）：北区楼体分类、中景楼带、解州关帝庙 + 解州镇
- 北区（钟楼手建世界）楼体分类 `tools/facades/gen_facades.py`：OpenStreetMap（ODbL）building 标签 / 名称 / landuse·amenity 面；
  无标签的大跨低层 → 厂棚为【估】规则；立面样式与屋面颜色同 city-6（全部【估】）。
- 中景楼带（`build_city.py` band_box）：上表 3D-GloBFP / CMAB / OSM 轮廓的外接矩形，无新数据源。
- 解州片区 `app/public/data/xiezhou/`（`pipeline/xiezhou/prep_xz.py`）：Copernicus GLO-30 DSM 3.2 × 3.2 km（Produced using
  Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the
  European Union and ESA; all rights reserved）；3D-GloBFP tile 2307 楼体轮廓与高度（CC BY 4.0）；OpenStreetMap 道路、水体、
  关帝庙院墙（way 520809995，ODbL，API 0.6，2026-12-04）。
- 解州关帝庙（`app/src/xiezhou.js`）：自写程序几何。间数 / 屋顶形制 / 崇宁殿总高 20.32 m / 春秋楼高 33 m 取自公开资料
  （解州关帝庙官网 guandimiao.com.cn、运城市政府网、维基百科等，仅用数字与文字描述，未复制图片）；开间尺寸、进深、轴线间距、
  门楼高度与全部颜色为【估】。

## city-8（v0.21）：运城→解州 G521 走廊、核心 8 km 村庄环、解州改为 Actions 构建
- 村庄环 + 走廊（`pipeline/ring/build_ring.py`，源包 `pipeline/ring/prep_ring_src.py` → 数据分支 city-src ring-src-v1）：
  3D-GloBFP tiles 2285 / 2307 楼体轮廓与高度（CC BY 4.0，Che et al. 2024）；OpenStreetMap 道路（含 G521 运潼线，ODbL，
  API 0.6 地图提取，2026-12-04）；Copernicus GLO-30 DSM（版权声明同上）。数据只在 Actions 内生成，不入库。
- 解州关帝庙：春秋楼总高改为 23.41 m、午门面阔七间进深五间、崇宁殿总高 20.32 m，取自运城市解州关帝庙文物保护所官网
  （guandimiao.com.cn/ybgm/show-142.html，仅用数字）；33 m 为导游词常见说法，未见测量出处。其余尺寸与颜色仍为【估】。

## city-10（v0.22）：统一地面色、中条山西段 30 m、盐湖区北部、舜帝陵 / 关公机场
- 地面色（`pipeline/ring/build_ground.py`，源包 city-src ground-src-v1）：ESA WorldCover 10m 2021 v200 Sentinel-2 RGBNIR
  合成影像（红绿蓝三波段，1/1500° 平均；© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)
  processed by ESA WorldCover consortium，CC BY 4.0）。增益按城区 WorldCover 调色板拟合，只用于远景平原 / 村庄环 / 解州地面颜色。
- 中条山西段（`pipeline/ring/build_ridge.py`，city-src ridge-src-v1）与盐湖区北部地形（`pipeline/ring/build_district.py`，
  city-src district-src-v1）：Copernicus GLO-30 DSM（produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus
  Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved）。
- 盐湖区边界（relation 3224226）、北部干道与铁路、运城关公机场跑道 08/26（3200 × 45 m）/ 滑行道 / 停机坪：OpenStreetMap
  contributors（ODbL；API 0.6 与 Overpass maps.mail.ru 镜像，2026-12-04）。北部南缘楼体：3D-GloBFP（CC BY 4.0）。
- 舜帝陵（`app/src/district.js`）：自写程序几何。陵冢边长 13.3 m、高 2.9 m（维基百科「舜帝陵庙」、运城市政府网），皇城城墙
  高 6.9 m、东西 49 m、南北 112 m（景区说明牌，经携程攻略转引），陵北约 30 m 为皇城、中轴次序、正殿面阔五间重檐歇山（百度百科 /
  维基百科，仅用数字与文字）；位置与其余尺寸、颜色为【估】。

## city-11（v0.23）：盐湖区北部楼体与小路、中条山东段 30 m、xzair 补水、评审矩阵
- 盐湖区北部楼体（北纬 35.13 以北，`pipeline/ring/build_district.py`，源包 city-src district2-src-v1）：3D-GloBFP
  （Che et al. 2024，figshare，tile 2285，CC BY 4.0）足迹与高度，18.2 万栋，按 3.2 km 块近处加载。CMAB 在该范围无数据（只有
  运城城区自然城市 341，北界约北纬 35.10），故北部只用 GloBFP。
- 北部小路（unclassified / residential）：OpenStreetMap contributors（ODbL；Overpass maps.mail.ru 镜像，2026-12-04）。
- 中条山东段（夏县方向，`pipeline/ring/build_ridge.py` east.bin）：Copernicus GLO-30 DSM（produced using Copernicus
  WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union
  and ESA; all rights reserved）。

## globfp-1：运城城区 3D-GloBFP 补缺块（`pipeline/ring/build_ring.py` FILL，ring 源包不变）
- 7 个补缺块 r_0_8 / r_0_13 / r_1_13 / r_1_7…r_4_7（运城盒 110.90–111.10 E × 34.95–35.10 N 里此前没有任何图层画到的楼，
  1.12 万栋）：3D-GloBFP（Che et al. 2024, ESSD 16:5357，Zenodo v4 doi:10.5281/zenodo.15487006，tiles 2285 / 2307，
  CC BY 4.0）楼体轮廓与机器学习高度，全部为【估】（ML 高度，未核实）；GLO-30 地面与道路同 city-8 村庄环（版权声明同上，
  OpenStreetMap contributors，ODbL）。

## city-12（v0.24）：楼体颜色按实拍照片（小区高层、学校/医院/商场/机关/厂房、关帝庙御书楼/春秋楼）
- 10 个小区（关铝花园、华荣·东方明珠、恒大绿洲、信合名都、天泰文化苑北区/南区、宝鼎大厦、御景华庭、华林逸墅、天安嘉苑）108 栋高层的
  外墙颜色，学校 / 医院 / 商场 / 机关 / 厂房五类外墙色板，彩钢屋面蓝 / 灰蓝 / 红：取色自素材线（豆包）回传的公开网页实拍照片
  （G 组 14 包、H 组 6 包），照片只作本地取色参考，不进仓库、不公开；只保留色相与饱和度，亮度按曝光未知统一抬升
  （`pipeline/city/photo_facades.json`）。楼号与楼层沿用 r15（OSM building:levels、房产挂牌），豆包所给层数与之一致或更粗。
- 解州关帝庙御书楼高 17.04 m（官方口径，经 H 组清单），琉璃与柱红按 H 组照片重取。

## streets-2（`?streets=1`，streets-wip）：街道 CC0 材质与道具（红旗街 F1）
全部 CC0 1.0（公有领域贡献，无署名义务，此处仍列出来源）。贴图缩至 ≤1K、合成图集 `app/public/tex/streets/kit_c.webp` / `kit_n.webp` /
`fac_c.webp` / `fac_n.webp`，道具几何经 gltfpack 简化后合为 `kit_props.glb`（`tools/streets/kit_assets.py`）。
| 素材 | 来源 | 用途 |
|---|---|---|
| CGBookcase two-lane-road-cracks-01（Dorian Zgraggen） | https://www.cgbookcase.com/textures/two-lane-road-cracks-01 | 车行道（取单车道一段，横向镜像） |
| CGBookcase paving-stone-09 | https://www.cgbookcase.com/textures/paving-stone-09 | 人行道透水砖（调冷灰【估】） |
| CGBookcase granite-03-small | https://www.cgbookcase.com/textures/granite-03-small | 花岗岩路缘石 |
| CGBookcase galvanized-steel-01 | https://www.cgbookcase.com/textures/galvanized-steel-01 | 护栏 / 树池箅子金属 |
| CGBookcase stucco-wall-01 | https://www.cgbookcase.com/textures/stucco-wall-01 | 石墩混凝土；涂料立面细节 |
| CGBookcase white-tiles-03 / long-tiles-02 | https://www.cgbookcase.com/textures/white-tiles-03 · https://www.cgbookcase.com/textures/long-tiles-02 | 面砖立面细节（只取明度与法线，颜色仍为本仓库数值） |
| CGBookcase corrugated-metal-panel-01 | https://www.cgbookcase.com/textures/corrugated-metal-panel-01 | 彩钢 / 工业棚立面细节 |
| ambientCG TactilePaving005 / TactilePaving003（Lennart Demes） | https://ambientcg.com/view?id=TactilePaving005 · https://ambientcg.com/view?id=TactilePaving003 | 盲道行进条 / 提示点 |
| The Base Mesh kerb_half_battered（Tim Steer） | https://www.thebasemesh.com/asset/kerb-half-battered | 路缘石断面（半斜边轮廓，按 300×150 mm 放样） |
| The Base Mesh pedestrian_guardrail | https://www.thebasemesh.com/asset/pedestrian-guardrail | 人行道护栏 |
| The Base Mesh concrete_bollard | https://www.thebasemesh.com/asset/concrete-bollard | 石墩 |
| The Base Mesh cast_iron_tree_grate_01 | https://www.thebasemesh.com/asset/cast-iron-tree-grate-01 | 树池箅子（1.2 m） |
| 3dmodelscc0 AC_Unit_Outdoor（City Environment Pack） | https://3dmodelscc0.itch.io/city-environment-pack | 空调外机（×0.75） |

## 载具交互（det-veh-1 I1，?veh=1）— 只借方法/数值，未复制代码
| 来源 | 许可 | 用途 |
|---|---|---|
| loopfivem/loop-scoot `shared/config.lua` https://github.com/loopfivem/loop-scoot | MIT | 交互数值：搜索 6 m、提示 2.0 m、上车 <0.55 m/s、下车 <1.1 m/s、350 ms 过渡、提示切换滞回的思路（app/src/veh/presets.js） |
| swift502/Sketchbook https://github.com/swift502/Sketchbook | MIT | 走到上车点 → 插值入座的方法（app/src/veh/interact.js） |
| Jared Cone, "It IS Rocket Science!" GDC 2018 | © GDC/Psyonix，仅思路 | 物理预设与网格分离（veh/presets.js） |

## city-plan-m1：全城规划数据 `data/plan/`（plan.geojson / rules.json / interchanges.geojson）与 `app/public/data/plan_n0.json`
- 道路、用地面、信号灯节点、桥 / 隧 / layer 标签：OpenStreetMap contributors（ODbL 1.0，2026-12-03 摘录）。街区由这些道路围合推出；
  用地分类另用 3D-GloBFP（CC BY 4.0，Che et al. 2024）/ CMAB（CC BY 4.0，Zhang, Zhao, Long 2025）楼体统计与 ESA WorldCover 2021
  v200（CC BY 4.0）。约 80 % 用地、全部断面宽度与立交高度为本仓库规则推断【估】（`est` 字段 / `xsec_est`）。生成：`tools/city/plan_gen/`
  （草案）→ `tools/city/plan_freeze.py`；校验 `tools/city/plan_validate.py`。

## city-model-m2m4：正交自制贴图与公交站数据（?busst=1 / M4 城市素材）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/tex/city/yuncheng_oldtown_trim_sheet_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 老城商业街门窗与檐口正交 Trim Sheet（1024×1024） |
| `app/public/tex/city/jinnan_qingbrick_graytile_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 晋南民居青砖灰瓦正交无缝贴图（1024×1024） |
| `app/public/tex/city/yuncheng_sidewalk_paver_tactile_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 运城城区人行道暖灰/砖红透水砖与黄色条形盲道正交无缝贴图（1024×1024） |
| `app/public/tex/city/yuncheng_bus_shelter_trim_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 运城现代公交候车亭立面组件正交图集（1024×1024） |
| `app/public/data/bus_stops_hand.json`（及 `tools/geo/bus_stops_hand.json`） | OpenStreetMap contributors（ODbL 1.0）+ 公开街景【估】点位 | 五洲汽车站/老汽车站/红旗东街候车亭实测坐标与朝向 |
| `app/public/tex/city/yuncheng_old_residential_facade_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 运城老小区外墙水刷石/马赛克/真石漆/防盗窗正交立面图集（1024×1024） |
| `app/public/tex/city/yuncheng_street_shopfront_trim_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M4 运城沿街商铺铝塑板/卷帘门/玻璃门/花岗岩正交图集（1024×1024） |
| `app/public/tex/city/yuncheng_asphalt_road_markings_manhole_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen，2026-12-08，MIT / 无第三方限制） | M3/M4 运城沥青路面/双黄线/斑马线/铸铁井盖俯视正交图集（1024×1024） |
| `app/public/tex/city/zhongtiao_shrub_yanhu_reed_alpha_1024_ai.webp` | 本项目自研 AI 生成（Gemini Imagen / Nano Banana 3，2026-12-09，MIT / 无第三方限制） | M2/M4 中条山灌木/枯枝/盐湖芦苇/碱蓬 v2 原生 RGBA 透明图集（1024×1024） |
| `app/public/tex/city/yuncheng_ground_decals_alpha_1024_ai.webp` | 本项目自研 AI 生成（Nano Banana 3，2026-12-09，MIT / 无第三方限制） | M4 运城路面与人行道回纹井盖/沥青龟裂/秋季落叶/路缘排水箅子 2x2 原生 RGBA 透明图集（1024×1024） |
| `app/public/tex/city/yuncheng_weather_vfx_alpha_1024_v1.webp` | 本项目自研 AI 生成（Nano Banana 3，2026-12-10，MIT / 无第三方限制） | 运城雨丝/雪花/盐湖薄雾/夜间路灯光晕 2x2 原生 RGBA 透明精灵图集（1024×1024） |
| `app/public/data/city_atlas.json` | 由 `tools/city/build_city_atlas.py` 从仓库 `data/plan/plan.geojson` 编译生成（OSM ODbL / OpenData） | 全城 12 分区（N0/L0/P1–P10）、20+ km 路网、功能区用地与细颗粒地块、立交禁建区、信号路口与 26 座分类地标图集（供 `placement.js` 与 `minimap.js` 使用） |

## 核心可步入地标 3D GLB 与 M4 街具包（`?lm6=1` / `?glbkit=1`）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/models/landmarks/yuncheng_museum.glb` | 本项目自研 Blender PBR 资产（MIT / 无第三方限制；公开尺度参照 `tools/city/web_task3_landmarks_2026-12-08.json`；经 `gltfpack -cc -kn` Meshopt 压缩） | 运城博物馆 v5.1 可步入室内外一体地标模型（56,392 面，3.19 MB） |
| `app/public/models/landmarks/yuncheng_wanda.glb` | 本项目自研 Blender PBR 资产（MIT / 无第三方限制；公开尺度 24 m / 正负零 367.10 m；经 `gltfpack -cc -kn` Meshopt 压缩） | 运城万达广场 v5.1 三层挑空中庭可步入商业综合体（30,878 面，1.10 MB） |
| `app/public/models/landmarks/yuncheng_station.glb` | 本项目自研 Blender PBR 资产（MIT / 无第三方限制；经 `gltfpack -cc -kn` Meshopt 压缩） | 运城站 + 站前关公雕塑广场 v4 可步入候车大厅地标（30,718 面，2.47 MB） |
| `app/public/models/landmarks/nanfeng_sculpture.glb` | 本项目自研 Blender 资产（MIT / 无第三方限制；经 `gltfpack -cc -kn` Meshopt 压缩） | 南风广场核心主雕塑 v1 地标（5,396 面，0.04 MB） |
| `app/public/models/landmarks/yuncheng_north_station.glb` | 本项目自研 Blender PBR 资产（MIT / 无第三方限制；经 `gltfpack -cc -kn` Meshopt 压缩） | 运城北站 v5.1 高铁站房可步入候车厅地标（43,664 面，2.44 MB） |
| `app/public/models/landmarks/yuncheng_airport.glb` | 本项目自研 Blender PBR 资产（MIT / 无第三方限制；经 `gltfpack -cc -kn` Meshopt 压缩） | 运城盐湖国际机场航站楼 v2 可步入出发大厅地标（26,308 面，1.18 MB） |
| `app/public/models/m4/onibus_opt.glb` | kayquer/kit-cidade-lowpoly（https://github.com/kayquer/kit-cidade-lowpoly，CC0-1.0，经 `tools/blender/blender_m4_optimize_glb.py` 归底优化） | M4 城市公交车低模（CC0-1.0） |
| `app/public/models/m4/carro_opt.glb` | kayquer/kit-cidade-lowpoly（https://github.com/kayquer/kit-cidade-lowpoly，CC0-1.0，经 `blender_m4_optimize_glb.py` 处理） | M4 家用轿车低模（CC0-1.0） |
| `app/public/models/m4/carro_eletrico_opt.glb` | kayquer/kit-cidade-lowpoly（https://github.com/kayquer/kit-cidade-lowpoly，CC0-1.0，经 `blender_m4_optimize_glb.py` 处理） | M4 新能源车低模（CC0-1.0） |
| `app/public/models/m4/taxi_opt.glb` | kayquer/kit-cidade-lowpoly（https://github.com/kayquer/kit-cidade-lowpoly，CC0-1.0，经 `blender_m4_optimize_glb.py` 处理） | M4 出租车低模（CC0-1.0） |
| `tools/city/sketchfab_batch1_credits.json` | Sketchfab Data API v3 核验 16 款 CC-BY-4.0 原作者直链与三角面清单（元数据参考） | 待拉取 Sketchfab CC-BY 原包署名清单 |
| `tools/city/web_task3_landmarks_2026-12-08.json` | 运城市级核心地标公开官方文献/维基百科/新闻数值汇总（仅数字与文字描述，不含图片） | 6 座核心地标建面、层数与高度参考 |
| `app/public/models/m4/aircon-exterior.lite.glb` | Poly Haven / StarAtNyte1 aether-assets (`CC0-1.0`) | 室外空调外机（波次二市政套件） |
| `app/public/models/m4/barrier-concrete.lite.glb` | Poly Haven / StarAtNyte1 aether-assets (`CC0-1.0`) | 混凝土路障/防撞墩（波次二市政套件） |
| `app/public/models/m4/floodlight-security.lite.glb` | Poly Haven / StarAtNyte1 aether-assets (`CC0-1.0`) | 户外安防泛光灯（波次二市政套件） |
| `app/public/models/m4/ambulance.glb` | Kenney / StarAtNyte1 aether-assets (`CC0-1.0`) | 救护车（医院/急救站点车辆） |
| `app/public/models/m4/construction-cone.glb` | Kenney / StarAtNyte1 aether-assets (`CC0-1.0`) | 交通警示锥桶（波次二市政套件） |
| `tools/city/github_direct_hospital_school_city_glbs_2026-12-09.json` | GitHub Search API 公开仓直链元数据清单（`polyfork-catalog` / `kit-cidade-lowpoly` 等开源索引） | 医院 57 件 / 东亚街景 56 件 / 16 栋现成建筑直链参考清单 |
| `tools/city/build_city_atlas.py` | 本项目自研工具脚本（MIT / 无第三方限制） | 将 `data/plan/plan.geojson` 投影抽稀生成轻量 `app/public/data/city_atlas.json` |
| `app/public/data/n0_g4.png` | 由 `tools/city/gen_n0_g4.mjs` 基于仓库 `data/plan/plan.geojson`、`app/public/data/buildings.json`、`roads.json` 与 `saltlake/water.json` 编译生成（MIT / ODbL） | 中心城区 N0 统一 G4 地面材质权重图（paving_grey / ve.turf / bare_soil + 车行道与水面挖空） |

## S2 街道标准里程碑 1（`s2-street-standard-r1`：做旧 trim 图集与 v2 做旧街道家具）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/tex/kit/trim_c.webp`, `app/public/tex/kit/trim_n.webp` | 本项目自写程序生成（`tools/kit/trim.py` + `trim_manifest.json`，MIT / 无第三方限制） | 街道做旧建材/沿街铺装与建筑立面标准 Trim Sheet（1024×1024 颜色与法线） |
| `app/public/models/furniture/fu_bus_stop_yuncheng_pbr.glb`, `app/public/models/furniture/fu_bin_yuncheng_pbr_clean.glb`, `app/public/models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb`, `app/public/models/furniture/fu_sign_gantry_rig.glb`, `app/public/models/furniture/fu_signal_ped_rig.glb` | Blender 3.4 程序化模型（glTF 生成器 Khronos Blender I/O v3.4.50，多网格命名材质；md5 与 Drive weathered_glb 一致，asset-audit-1213 核实），作者待核；许可待作者确认后补写 | 运城街道 5 件做旧街道家具；仅在 `?sl=1&bgrade=1` 下加载（stab-1 起默认关）。更正（stab-1）：此前此行把来源写成另一批 AI 生成资产的目录名，属错误登记，已删除（asset-audit-1213 核实 md5） |

## stab-1 撤出的 Hunyuan3D 产物（许可更正）
| 文件 | 来源（证据） | 处理 |
|---|---|---|
| `app/public/models/landmarks/lm_gulou_yuncheng_pbr.glb` | Hunyuan3D-2.1（Muse 任务6，单网格 + tex_0/tex_1 导出特征）；此前 CREDITS 未登记 | 已删除；鼓楼回落到 7af3c03 的程序化模型 |
| `app/public/models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb`, `app/public/models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb` | Hunyuan3D-2.1（Muse 任务6，单网格 + tex_0/tex_1）；此前 CREDITS 未登记 | 已删除；bgrade 静置车槽位跳过加载 |
| `app/public/models/vehicles/veh_bus_dayun_b_grade.glb`, `app/public/models/vehicles/veh_taxi_qinev_b_grade.glb`（可上下车 + 静态坡道车队复用） | 本项目自研 Blender 5.3 + bmesh 程序化建模与程序化纹理生成（MIT / 无第三方限制；原始完整脚本已归档至 `tools/assets/build_bus_b_grade.py`、`tools/assets/build_taxi_b_grade.py`、`tools/assets/make_bgrade_textures.py`，清除原无源码待核状态） | 运城大运纯电公交（10.5 m 四门可开/16座内饰）与比亚迪秦EV出租车（4.68 m 流线四门/中控计价器），同时服务可进入车与沿街静态坡道车队 |

## S2 城市写实植被与生态包（`s2-park-veg-v2`，G任务8C）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/tex/veg/bark_pbr_c.webp`, `app/public/tex/veg/bark_pbr_n.webp` | 本项目自研程序化植被纹理生成（MIT / 无第三方限制；由 `repack_park_veg.py` 抽离为全城共享 512 px WebP 贴图） | 全城 7 乔木树皮共享反照率与法线 PBR 贴图 |
| `app/public/models/veg/ve_guohuai.glb`, `app/public/models/veg/ve_baila.glb`, `app/public/models/veg/ve_fatong.glb`, `app/public/models/veg/ve_chuiliu.glb`, `app/public/models/veg/ve_yinxing.glb`, `app/public/models/veg/ve_xuesong.glb`, `app/public/models/veg/ve_luwei.glb`, `app/public/models/veg/ve_jianpeng.glb` | SamG-Coder/ProcThreeTree（https://github.com/SamG-Coder/ProcThreeTree ，MIT，Three.js r187 程序化植物生成；经离线 Meshopt + WebP 压缩及运城城市尺度归高） | 运城行道树、公园乔木与盐湖湿地植物 8 大核心槽位（国槐、白蜡、法桐、垂柳、银杏、雪松、芦苇、碱蓬） |
| `app/public/models/veg/ve_nvzhen_tree.glb`, `app/public/models/veg/ve_hongye_shinan.glb`, `app/public/models/veg/ve_jinsen_nvzhen.glb`, `app/public/models/veg/ve_maidong.glb` | 本项目自建写实 3D 灌木草本几何 + Nano Banana 3 叶卡 Alpha 纹理（MIT / 无第三方限制；WebP 压缩重打包） | 运城大叶女贞、沿街绿篱（红叶石楠、金森女贞）及林下麦冬 4 大保留槽位 |
| `app/public/data/park_veg_v2_meta.json` | 本项目自生成元数据（MIT / 无第三方限制） | 12 槽位写实植物包尺寸与图集校验清单 |

## S3 校园社区公园与公交指路牌（`s3-m1`，G任务8A/9A v3/9E）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/models/s3/s3_estate_gate.glb`, `app/public/models/s3/s3_school_gate_court.glb`, `app/public/models/s3/s3_unit_canopy.glb`, `app/public/models/s3/s3_ebike_shed.glb`, `app/public/models/s3/s3_park_pavilion_set.glb`, `app/public/models/s3/s3_estate_wall_4m.glb` | 本项目自建 Blender 写实 PBR 资产（MIT / 无第三方限制；`EXT_meshopt_compression` 压缩；modkit-withdraw-1 起不含任何贴图，共享 Trim 贴图已撤出，材质为程序化顶点色） | 运城主城区小区大门、学校大门+球场、单元雨棚、电动车棚、公园凉亭与围墙拼装段 |
| `app/public/data/s3_campus_pack.json` | 本项目离线脱敏摆放表（MIT / 基于 OSM ODbL 路网、3D-GloBFP CC BY 4.0 楼廓与高德公开校址名称校准汇总，不含 POI ID 与原始经纬度） | 主城区 19 所学校、55 处小区、11 处公园广场及配套设施净空世界坐标 |
| `app/public/data/s3_transit_signs.json` | 运城市公共交通公开线路站点与主干道指路牌汇总（事实数据引用，不含隐私与密钥） | 运城 1/2/3/6/8/18 路公交线路站点表与 24 处主干道跨路指路牌 |

## modkit-withdraw-1 撤出的资产（2026-12-13，用户批准）
撤出原因：kayquer kit-cidade 为巴西低模玩具风（建筑代码里放大 6.5–7 倍），与运城写实 1:1 不符；Poly Haven 长椅像室内长凳、消火栓为美式造型（与国标 SS100 不符）；S3 Trim 贴图来源不明、疑似照片像素。二进制已从仓库删除，代码引用已清除（槽位跳过）。登记见 `assets/registry/registry.json` 的 `withdrawn` 段。
| 文件 | 原来源（原许可） | 处理 |
|---|---|---|
| app/public/models/m4/buildings 下 10 个 GLB（hospital、escola、universidade、biblioteca、bombeiros、posto_saude、prefeitura、shopping、mercado、loja_esquina 各一，文件名后缀 _opt） | kayquer/kit-cidade-lowpoly（CC0-1.0） | 已删除；`?wave3=1` 与 `modules/civicbuildings.js` 一并移除（bm.w3_ 开头的 10 件） |
| `app/public/models/m4/posto_recarga_opt.glb`、`arbustos_opt.glb`、`araucaria_opt.glb` | kayquer/kit-cidade-lowpoly（CC0-1.0） | 已删除（fu.charge_station / ve.shrub_cc0 / ve.tree_cc0；代码早已不加载） |
| `app/public/models/m4/ponto_onibus_opt.glb`（stab-1 中本无此文件） | kayquer/kit-cidade-lowpoly（CC0-1.0） | 仅撤登记（fu.bus_stop_cc0） |
| `app/public/models/m4/bench-painted.glb`、`hydrant.lite.glb` | Poly Haven / StarAtNyte1 aether-assets（CC0-1.0） | 已删除；`?glbkit=1` 不再摆放长椅与消火栓（fu.w2_bench_painted / fu.w2_hydrant） |
| app/public/tex/s3 下 3 张 Trim 贴图（c / n / mr） | 原称本项目程序化生成（`repack_s3_kit.py` 不在仓库，无法复核） | 已删除；S3 6 件 GLB 内嵌的同名占位图（各 3×38 B）一并去掉；`?s3=1` 材质回落为无贴图的程序化顶点色（tex.s3_trim） |

## 程序化雪松 / 垂柳 / 银杏（`veg-trees6`）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/src/modules/trees6.js`, `app/src/trees6lab.js`, `app/trees6lab.html` | 本项目自写代码（MIT，与仓库相同）。骨架、叶带、针叶/柳叶/扇叶图集均在运行时用 canvas 绘制，树皮为 GLSL 噪声：0 B 纹理文件，无照片像素，无 AI 生成资产。技术思路参考 SpeedTree 文档、Ghost of Tsushima GDC 2021、Unity Book of the Dead 博客等公开资料，仅借鉴方法，未复制任何代码或资产 | 雪松（分层平展喷枝板 + 下垂小枝 + 点头主梢）、垂柳（下垂柳丝叶带 + 钟摆摆动）、银杏（短枝扇叶簇，秋黄）young/mature 程序化树；远景替身运行时由近景树烘焙 |

## veg-saltmarsh 盐湖盐生植物（碱蓬 / 芦苇）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/src/modules/saltmarsh.js`, `app/src/saltmarshlab.js`, `app/saltmarshlab.html` | 本项目自写（MIT）；0 B 贴图文件，无照片像素：芦花图块为运行时 canvas 绘制，植株/芦苇丛卡片在加载时由近景程序化几何烘焙进运行时图集。方法参考（未拷贝代码）：Ghost of Tsushima GDC 2021、Horizon Zero Dawn GDC 2018、Far Cry 5 GDC 2018、Outerra 2012、Unity Book of the Dead、SpeedTree GPU、UE Foliage 等公开讲稿/文档 | 碱蓬（绿 / 红，含盐地碱蓬）与芦苇（含芦花）程序化盐生植物，近景几何 + 卡片 LOD + 抖动过渡 |
| 尺寸与物候数据 | Flora of China（Suaeda salsa / S. glauca / Phragmites australis 描述）、张海燕等 2003《运城盐湖群落生物生态学特征研究》（植物研究 23(4)）及运城本地公开报道事实数据引用 | 预设高度、颜色、季相（估值标注【估】） |

## veg-integrate（?veg2 默认开：程序化植被系统集成）
| 文件 / 数据 | 来源与许可 | 用途 |
|---|---|---|
| `app/src/modules/veg2.js`, `app/src/modules/vegflags.js`, `app/src/modules/fartree.js`, `app/src/modules/fatong.js`, `app/src/modules/species.js`, `app/src/modules/topiary.js`, `app/src/modules/maidong.js`, `app/src/modules/hedge3.js` | 本项目自写代码（MIT，与仓库相同）；0 B 新文件，所有图集运行时绘制/烘焙 | 将法桐/白蜡/女贞/银杏/垂柳/雪松/芦苇/碱蓬/石楠球/金森球/麦冬/绿篱接入 parkveg.js、cityassembler.js、saltlake.js 与 yctex.js；国槐使用 ProcThreeTree GLB（`ve_guohuai.glb`）作为近景树并配 fartree 远景替身 |
| `app/src/modules/streetpits.js` | 本项目自写代码（MIT）；无新数据文件，读取既有 `master_plan_pack.json` 树池 | 城市行道树吸入 cityassembler 树池（一点一棵树，veg-integrate 第五轮） |
| `app/src/modules/v2map.js`, `tools/city/veg2_species_map.py`, `tools/city/veg2_water_mask.mjs`, `tools/city/veg2_water_mask.json`, `app/public/data/veg2_species_map.json` | 本项目自写代码与派生数据（MIT）。数据由 `data/plan/plan.geojson`（OSM ODbL 派生规划，路名/区块/渠化岛）、`master_plan_pack.json` 与 city_p 瓦片水面网格离线生成；树种规则依据运城公开报道（运城晚报、智新云、运城市政府等，见 work/veg-placement/PLACEMENT_PLAN.md §3）。无图像、无第三方资产 | `?v2map`（veg2 下默认开）：城区每个树池/瓦片树点的树种（法桐/银杏/国槐街、水岸垂柳、公园/机关/小区混栽）与渠化岛造型球 |

## 10B 写实交通工具与骨骼行人（`feat/viaducts-and-10b-mobility`）
| 文件 / 资产 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/models/veh/veh_xiaolan_v2.glb` | 本项目自研程序化 Blender PBR 资产（MIT / 无第三方限制；对齐 `app/src/veh/presets.js`） | 共享电驴「小蓝」v2 实车模型（带 `wheel_front`/`wheel_rear` 与车座/停靠锚点，10B） |
| `app/public/models/veh/veh_sedan_family.glb` | Scitizia Rally Fleet 64 stock shell（CC0 1.0 Universal），经本项目民用汽车 UV 贴图与清漆 PBR 升级重制（10B） | 家用三厢轿车玩家驾驶模型（含 4 个独立旋转车轮节点） |
| `app/public/models/npc/npc_youth_male.glb` | Microsoft Rocketbox Avatar Library（MIT License, Copyright (c) 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox） | 夏季写实骨骼行人（青年男，含 `Idle`/`Walk` 骨骼动画；兼作玩家步行与电驴骑手模型，10B） |
| `app/public/models/npc/npc_youth_female.glb` | Microsoft Rocketbox Avatar Library（MIT License, Copyright (c) 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox） | 夏季写实骨骼行人（青年女，含 `Idle`/`Walk` 骨骼动画，10B） |
| `app/public/models/npc/npc_elder.glb` | Microsoft Rocketbox Avatar Library（MIT License, Copyright (c) 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox） | 夏季写实骨骼行人（长者，含 `Idle`/`Walk` 骨骼动画，10B） |
| `app/public/models/npc/npc_student.glb` | Microsoft Rocketbox Avatar Library（MIT License, Copyright (c) 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox） | 夏季写实骨骼行人（学生，含 `Idle`/`Walk` 骨骼动画，10B） |

## Phase 2 夜景视差窗景、本土招牌、扩展锚点与高层天际线（`feat/city-phase2-night-commerce-skyline`，G任务9D/10D/10E/10F）
| 文件 / 资产 | 来源与许可 | 用途 |
|---|---|---|
| `app/public/tex/windows/res_interior_night.webp`, `app/public/tex/windows/comm_interior_night.webp` | 本项目 G 助理合成与校准生成（1024×1024 4×4 WebP 图集，MIT / 无第三方版权限制） | 运城住宅与写字楼/商圈/盬街夜景视差室内窗景图集（10D） |
| `app/public/data/yanhu_shop_signs_200.json` | 本项目原创/通用运城晋南商业招牌词库与 WCAG 色板（MIT / 零真实注册商标与隐私，9D） | 运城五大街区（盬街/红旗街/解放路/学区/社区底商）200 条招牌文案与配色 |
| `app/public/data/buildings.json`（10F 实测楼高校准） | 基于公开楼盘层数核查离线校准 N0 既有建筑真实高度（不含外圈合成方块与经纬度，10F） | 盐湖区核心高层建筑真实高程校准 |

## S4 第二批写实核心地标 6 座 12 文件（`feat/s4-10a-landmarks-batch2`，G任务10A）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/lm10a/lm_yudu_park_gate_lod0.glb`, `app/public/models/lm10a/lm_yudu_park_gate_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 禹都公园主大门牌楼+水景廊亭（LOD0/LOD1） |
| `app/public/models/lm10a/lm_central_hospital_lod0.glb`, `app/public/models/lm10a/lm_central_hospital_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 运城中心医院东院主楼（LOD0/LOD1） |
| `app/public/models/lm10a/lm_yuncheng_school_lod0.glb`, `app/public/models/lm10a/lm_yuncheng_school_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 运城/康杰中学主教学楼（LOD0/LOD1） |
| `app/public/models/lm10a/lm_commercial_mall_lod0.glb`, `app/public/models/lm10a/lm_commercial_mall_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 吾悦/星河商业综合体（LOD0/LOD1） |
| `app/public/models/lm10a/lm_gujie_archway_kit_lod0.glb`, `app/public/models/lm10a/lm_gujie_archway_kit_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 盬街南广场仿古木构牌坊门楼（LOD0/LOD1） |
| `app/public/models/lm10a/lm_saltlake_east_gate_lod0.glb`, `app/public/models/lm10a/lm_saltlake_east_gate_lod1.glb` | 本项目 G 助理 Blender L4 + Photoreal Trim PBR（MIT / 无商标，10A） | 七彩盐湖东侧入口牌楼+驿站（LOD0/LOD1） |
| `app/public/data/lm10a_landmarks_placements.json` | 本项目世界米制坐标离线路网/岸线校验坐落包（无经纬度与隐私，10A） | 6 座地标共 8 处核验落位坐标与朝向 |

## S3 校园/小区自研程序化 PBR 4×4 贴图集与已完成模块质量补齐（`fix/completed-quality-pass-1217`）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/tex/campus_atlas_c.webp`, `app/public/tex/campus_atlas_n.webp`, `app/public/tex/campus_atlas_mr.webp` | 本项目纯程序化 Python（NumPy + Pillow）自研 PBR 材质图集（MIT / 零 AI 生图、零外部照片与第三方版权限制；脚本 `tools/assets/build_campus_pbr_atlas.py`） | S3 校园/小区 6 类构件 4×4 共享 PBR 贴图（漫反射/切线法线/金属度粗糙度，共 16 格对齐 GLB UV） |

## 第 2 批自研 Blender 5.3 PBR 鼓楼与 B 档车辆脚本归档（`feat/batch2-gulou-bus-taxi-pbr`）

| 资产文件 / 脚本 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/gulou.glb` | 本项目纯程序化 Blender 5.3 + NumPy/Pillow 自研二层重檐歇山运城鼓楼 PBR GLB（MIT / 零 AI 生图、零外部下载；脚本 `tools/assets/build_gulou_textures.py` + `tools/assets/build_gulou_blender.py`，已通过 `blender-asset-qa` game 档 0 错误质检） | 运城鼓楼 `lm.gulou` v3（14×14×24 m 城台十字券洞 + 东侧登城石阶 + 灰瓦绿琉璃剪边重檐歇山顶 + 青绿斗拱彩绘 + 夜景泛光） |
| `tools/assets/build_bus_b_grade.py`, `tools/assets/build_taxi_b_grade.py`, `tools/assets/make_bgrade_textures.py` | 本项目自研 Blender 5.3 B 档可交互公交/出租车建车与贴图脚本正式归档（MIT / 无第三方限制；已去除个人本地绝对路径） | 可完整复现 `veh_bus_dayun_b_grade.glb` 与 `veh_taxi_qinev_b_grade.glb`；同步复用至沿街静态坡道车队，消除 `veh.bus_pbr_v1` / `veh.taxi_pbr_v1` 缺口与原无脚本待核项 |

## Phase 1 实时风雨雪雷电音效与盐湖/公园写实生态（`feat/weather-wildlife-phase1`）

| 代码 / 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/src/third_party/allweatherjs/`（`precipitation.js`, `precipitation-core.js`, `lightning.js`, `weather/channel.js`, `weather/lightning.js`, `sound.js`, `sound-dsp.js`） | `maxliebscher/AllWeatherJS` v0.2.1（MIT License，全文见同目录 `LICENSE`） | 程序化实时斜风风雨雪与水花波纹（含建筑屋檐遮挡）、世界空间分支闪电、手势解锁立体声 AudioWorklet 天气音效 |
| `app/src/third_party/animajs/`（`catalog.js`, `frame.js`, `group.js`, `batching.js`, `skin.js`, `legs.js`, `species.js`, `animals.js`, `birds.js`, `bird-support.js`, `gamebirds.js`, `twilight.js`, `litter.js`, `joints.js`） | `maxliebscher/animaJS` v0.5.0（MIT License，全文见同目录 `LICENSE` 与 `THIRD_PARTY.md`；含 `xr843/insect-world` MIT 署名 `credits/InsectWorld.txt`；明确排除 `extras/sculpts/`） | 写实关节骨骼动画运行时（纯程序+MIT，不含任何 AI 雕塑网格） |
| `app/public/models/wildlife/animals-streets-far.glb`, `app/public/models/wildlife/animals-riverside-far.glb`, `app/public/models/wildlife/animals-waterbirds-far.glb`, `app/public/models/wildlife/animals-twilight-far.glb` | `maxliebscher/animaJS` v0.5.0 原生 MIT 低面关节包（4 包合计 `1.38 MB`，单种 1k–2k 面，零 `extras/sculpts/`） | 运城钟楼/鼓楼广场鸽群/喜鹊/楼燕、盐湖大天鹅/绿头鸭/大白鹭/苍鹭/红嘴鸥、夏夜公园飞行萤火虫 |

## Phase 2 驾驶体验全面升级（`feat/strada-driving-phase2`）

| 代码 / 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/src/third_party/strada/LICENSE`, `app/src/third_party/strada/sonic-power.js`, `app/src/third_party/strada/sonic-road.js`, `app/src/third_party/strada/instruments.js`, `app/src/third_party/strada/touch.js`, `app/src/third_party/strada/drive-dsp.js` | `Leonxlnx/Strada`（MIT License，原文见同目录 `LICENSE`，剔除 143 MB 意大利赛道资产，仅抽取纯 JS 引擎波导音频、胎噪/雨噪合成、SVG 转速速度表与触控驾驶模块） | 720° 曲轴脉冲引擎声浪、干湿路面与手刹滑移胎噪、圆形转速表与向量车速数字、手机端滑屏方向盘与双拇指油门刹车踏板 |
| `app/src/modules/strada_drive.js` | 本项目自研驾驶集成模块（MIT，物理子步结构借鉴 `Leonxlnx/Strada` `chassis.js` MIT） | 120 Hz 开放世界车辆动力学、悬架俯仰侧倾与坡度贴合、4 档驾驶视角（追尾/广角/引擎盖/驾驶舱）、`?strada=0` 一键回退 |

## S3 10C 街头 8 件生活微件（`feat/s3-10c-microprops`）

| 资产 / 脚本文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/s3_microprops/fu_mp_ebike_corral.glb`, `app/public/models/s3_microprops/fu_mp_parcel_locker.glb`, `app/public/models/s3_microprops/fu_mp_notice_board.glb`, `app/public/models/s3_microprops/fu_mp_fire_hydrant.glb`, `app/public/models/s3_microprops/fu_mp_box_substation.glb`, `app/public/models/s3_microprops/fu_mp_stone_table_set.glb`, `app/public/models/s3_microprops/fu_mp_umbrella_stall.glb`, `app/public/models/s3_microprops/fu_mp_etransit_restroom.glb` | 本项目纯程序化 Blender 5.3 自研资产（MIT License / 零外部下载、零 AI 模型、零真实商标；生成脚本 `tools/s3/build_10c_microprops.py`） | 运城小区/公园/街区 8 件街头生活微件（单件 72–508 tris、5.9–31.0 KB、`worldMinY = 0`、正面朝 `+Z`） |
| `app/public/tex/s3_microprops_c.webp`, `app/public/tex/s3_microprops_n.webp`, `app/public/tex/s3_microprops_mr.webp` | 本项目纯程序化 Python（NumPy + Pillow）自研 4×4 PBR 图集（MIT License / 零照片像素；生成脚本 `tools/s3/build_10c_textures.py`） | 1024×1024 4×4 共享 PBR 图集（三图合计 58.0 KB：反照率 / 切线法线 / 粗糙度金属度） |
| `app/public/data/s3_microprops_pack.json` | 本项目零碰撞世界米制落位包（由 `tools/s3/build_10c_microprops_pack.mjs` 生成，零 PII/经纬度） | 全城小区围墙/盬街/公交站/公园凉亭石板面 8 类微件精准落位包（遵循 7 条真实城市规划空间规则，已接入 `app/src/modules/s3campus.js` `?s3mp=0` 开关） |

## ProcThreeTree v2.20.0 垂柳与银杏近景树模试点（`feat/procthreetree-pilot`，`?ptt=0` 回退）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/veg_ptt/ptt_chuiliu.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Weeping Willow`（`Salix babylonica`，`seed=42`，`branchCards='crossed'`，`height=7.5 m`，`leaf=#5d7c34`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | 试点垂柳近景真 3D 枝干+双十字叶簇（7,214 tris，`239.2 KB`），经 `app/src/modules/veg2.js` 接入行道树/公园/V10 庭院并自动烘焙远景替身 |
| `app/public/models/veg_ptt/ptt_yinxing.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Ginkgo`（`Ginkgo biloba`，`seed=108`，夏季绿调覆盖 `autumn=0`，`branchCards='crossed'`，`height=8.5 m`，`leaf=#4f7a32`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | 试点银杏近景真 3D 枝干+双十字扇叶簇（6,742 tris，`238.4 KB`），经 `app/src/modules/veg2.js` 接入行道树/公园/V10 庭院并自动烘焙远景替身 |
| `app/public/models/veg_ptt/ptt_guohuai.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Japanese Pagoda Tree`（`Styphnolobium japonicum`，`seed=77`，`spread=0.46`，`branchCards='crossed'`，`height=8.5 m`，`leaf=#4b7332`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | Wave 2 国槐近景真 3D 枝干+双十字羽状复叶簇（6,004 tris，`203.9 KB`），经 `app/src/modules/veg2.js` 接入行道树/公园/V10 庭院并自动烘焙远景替身 |
| `app/public/models/veg_ptt/ptt_fatong.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Oriental Plane`（`Platanus orientalis`，`seed=55`，`spread=0.50`，`branchCards='crossed'`，`height=9.5 m`，`leaf=#527b33`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | Wave 2 法桐近景真 3D 枝干+双十字掌状叶簇（6,196 tris，`214.1 KB`），经 `app/src/modules/veg2.js` 接入行道树/公园/V10 庭院并自动烘焙远景替身 |
| `app/public/models/veg_ptt/ptt_xuesong.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Blue Spruce`（`Picea pungens` 尖顶宝塔骨架配运城雪松青绿针叶色盘，`seed=33`，`start=0.20`，`spread=0.21`，`lift=0.08`，`droop=0.22`，`top/bot=0.36`，`branchCards='crossed'`，`height=9.0 m`，`leaf=#3c613c`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | 尖顶宝塔雪松近景真 3D 枝干+双十字针叶簇（9,136 tris，`319.9 KB`），经 `app/src/modules/veg2.js` 接入行道树/公园/V10 庭院并配尖顶保形远景替身 |
| `app/public/models/veg_ptt/ptt_baila.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `White Ash`（`Fraxinus americana` 骨架配运城白蜡明亮橄榄绿羽状叶色盘，`seed=61`，`start=0.35`，`spread=0.28`，`lift=0.74`，`branchCards='crossed'`，`height=8.0 m`，`leaf=#547f36`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | Wave 3 白蜡近景真 3D 枝干+双十字羽状复叶簇（6,102 tris，`204.9 KB`），经 `app/src/modules/veg2.js` 补齐全城 7/7 行道树与公园树种 |
| `app/public/models/veg_ptt/ptt_nvzhen.glb` | `SamG-Coder/ProcThreeTree` v2.20.0（commit `3f0e5cf63ac037567bad71b8d886efa21f92c377`，MIT License，https://github.com/SamG-Coder/ProcThreeTree ）；预设 `Bay Laurel`（`Laurus nobilis` 常绿单干骨架配运城大叶女贞深绿叶色盘，`seed=84`，`start=0.34`，`spread=0.40`，`lift=0.66`，`branchCards='crossed'`，`height=6.5 m`，`leaf=#396130`，经 `gltfpack -noq -c -kn` Meshopt 压缩） | Wave 3 大叶女贞近景真 3D 枝干+双十字常绿叶簇（7,264 tris，`236.0 KB`），经 `app/src/modules/veg2.js` 补齐全城 7/7 行道树与公园树种 |

## S5 9F v2 PBR 材质与 10D 日间视差窗景图集（commit `8b1f0fcf` 补登记）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/tex/s5/era2000_white_ceramic_tile_albedo.webp`, `app/public/tex/s5/era2000_white_ceramic_tile_normal.webp`, `app/public/tex/s5/era2000_white_ceramic_tile_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 2000 年代白瓷砖墙面 1K PBR（反照率/法线/粗糙度） |
| `app/public/tex/s5/era8090_pebble_dash_albedo.webp`, `app/public/tex/s5/era8090_pebble_dash_normal.webp`, `app/public/tex/s5/era8090_pebble_dash_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 80–90 年代水刷石墙面 1K PBR |
| `app/public/tex/s5/jinnan_weathered_blue_brick_albedo.webp`, `app/public/tex/s5/jinnan_weathered_blue_brick_normal.webp`, `app/public/tex/s5/jinnan_weathered_blue_brick_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 晋南风化青砖 1K PBR |
| `app/public/tex/s5/night_warm_curtain_windows_albedo.webp`, `app/public/tex/s5/night_warm_curtain_windows_normal.webp`, `app/public/tex/s5/night_warm_curtain_windows_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 夜间暖窗帘立面 1K PBR |
| `app/public/tex/s5/north_summer_dusty_asphalt_albedo.webp`, `app/public/tex/s5/north_summer_dusty_asphalt_normal.webp`, `app/public/tex/s5/north_summer_dusty_asphalt_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 北方夏季浮尘柏油路面 1K PBR |
| `app/public/tex/s5/oldtown_shutter_dado_albedo.webp`, `app/public/tex/s5/oldtown_shutter_dado_normal.webp`, `app/public/tex/s5/oldtown_shutter_dado_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 老城卷帘底商墙裙 1K PBR |
| `app/public/tex/s5/yanhu_salt_crust_mud_albedo.webp`, `app/public/tex/s5/yanhu_salt_crust_mud_normal.webp`, `app/public/tex/s5/yanhu_salt_crust_mud_roughness.webp` | 本项目 S5 批次程序化合成 PBR 贴图（commit `8b1f0fcf`，登记 MIT；待后续核验原始生成脚本） | 9F v2 盐湖盐壳泥面 1K PBR |
| `app/public/tex/windows/comm_interior_day.webp`, `app/public/tex/windows/res_interior_day.webp` | 本项目 S5 批次合成与校准生成（commit `8b1f0fcf`，1024×1024 4×4 WebP 图集，登记 MIT；待后续核验原始生成脚本） | 10D 商业与住宅日间视差室内窗景图集（已接入 `app/src/windows.js`） |

## 盐湖景区 Blender 5.3 自研 PBR 地标精模（PR #95）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/sl_yizhan.glb` | 本项目自研 MIT（`tools/assets/build_sl_yizhan_blender.py` + `tools/assets/build_sl_landmarks_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素） | 运城盐湖驿站高精 PBR 模型（11.4×28.15×5.44 m，两级花岗岩台基+雪松亲水木栈道+白钢H型门架+钛蓝金属直立锁边屋面+采光天窗+「运城盐湖驿站」夜景发光铭牌，1,452 tris，198 KB） |
| `app/public/models/landmarks/sl_rainbow_arch.glb` | 本项目自研 MIT（`tools/assets/build_sl_rainbow_arch_blender.py` + `tools/assets/build_sl_landmarks_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素） | 运城盐湖彩虹门高精 PBR 模型（跨度 52.5 m，高 17.35 m，倒角双肋白钢拱+内槽七彩LED光谱带+12道圆管桁架斜撑+双层红砂岩花岗岩桥墩+双面「运城盐湖 · 七彩盐池」拱顶网关牌，3,036 tris，215 KB） |

## 解州关帝庙主殿群 Blender 5.3 物理过程 PBR 精模（PR #96）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/guandi_chongning.glb` | 本项目自研 MIT（`tools/assets/build_guandi_chongning_blender.py` + `tools/assets/build_guandi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 解州关帝庙崇宁殿高精 PBR 模型（31.5×21.6×20.32 m，2.0 m T 型节理青石须弥座+三出陛丹陛御路+26根盘龙石柱回廊+重檐歇山橄榄绿金边琉璃瓦顶+青绿点金彩画斗拱+「崇宁殿 / 神勇」匾额，4,562 tris，514 KB） |
| `app/public/models/landmarks/guandi_chunqiu.glb` | 本项目自研 MIT（`tools/assets/build_guandi_chunqiu_blender.py` + `tools/assets/build_guandi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 解州关帝庙春秋楼高精 PBR 模型（31.0×23.0×23.41 m，1.8 m 青石台基+二层悬梁吊柱回廊+三檐歇山橄榄绿金边琉璃瓦顶+青绿点金彩画斗拱+「春秋楼 / 大义参天」匾额，5,498 tris，561 KB） |

## 舜帝陵主建筑群 Blender 5.3 物理过程 PBR 精模（PR #97）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/shundi_shanmen.glb` | 本项目自研 MIT（`tools/assets/build_shundi_shanmen_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵山门高精 PBR 模型（26.1×18.3×16.34 m，含地下裙边埋深至 -0.8 m、三券青砖门洞、6 根朱红廊柱、二层五间楼阁、重檐歇山帝黄琉璃孔雀绿剪边屋顶、宫灯及「舜帝陵」匾额，4,092 tris，445 KB） |
| `app/public/models/landmarks/shundi_zhengdian.glb` | 本项目自研 MIT（`tools/assets/build_shundi_zhengdian_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵正殿高精 PBR 模型（28.72×23.81×20.0 m，含地下裙边埋深至 -1.2 m、2.2 m T 型节理青石须弥座+三出陛丹陛御路、22 根朱红回廊柱、重檐歇山帝黄琉璃孔雀绿剪边屋顶、宫灯及「舜帝正殿 / 德孝千秋」匾额，4,862 tris，518 KB） |

## 池神庙三大殿 Blender 5.3 物理过程 PBR 精模（PR #98）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/chishen_sandadian.glb` | 本项目自研 MIT（`tools/assets/build_chishen_sandadian_blender.py` + `tools/assets/build_chishen_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 池神庙三大殿（中殿灵庆公殿、东殿太阳殿、西殿风神殿）高精 PBR 模型（64.6×29.59×21.14 m，含卧云岗护坡地下裙边埋深至 -2.8 m、共享月台石栏杆与三出石阶、勾心斗角错高重檐歇山、晋南筒板布瓦与黄绿蓝琉璃剪边、四块楷书匾额与红宫灯，7,446 tris，689 KB） |

## 全城白盒立面升级与核心城市地标 PBR 重制（PR #99）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/nanfeng_sculpture.glb` | 本项目自研 MIT（`tools/assets/build_nanfeng_sculpture_blender.py` + `tools/assets/build_nanfeng_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 南风广场主雕塑《南风歌 / 凤凰腾飞》重制高精 PBR 模型（21.2×21.2×22.19 m，含花岗岩台阶与碧水环池、八角青石与中国红花岗岩基座、鎏金青铜双翼凤凰雕塑、暖金上照灯环与「南风歌」铭牌，3,870 tris，331 KB，零新增动态光源） |
| `app/public/models/landmarks/gujie_paifang.glb` | 本项目自研 MIT（`tools/assets/build_gujie_paifang_blender.py` + `tools/assets/build_gujie_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 盬街四柱三楼青砖琉璃牌楼高精 PBR 模型（14.75×3.7×12.23 m，含地下裙边埋深至 -0.5 m、抱鼓石柱础、双面「盬街」楷书匾额、错高三楼歇山筒板布瓦与绿金琉璃剪边、红宫灯，2,254 tris，244 KB） |

## 舜帝陵献殿与池神庙中禁门 PBR 补齐（PR #101）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/shundi_xiandian.glb` | 本项目自研 MIT（`tools/assets/build_shundi_xiandian_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵献殿高精 PBR 模型（20.6×15.6×11.7 m，含地下裙边埋深至 -0.8 m、14 根朱红回廊柱、单檐歇山帝黄绿边琉璃顶、红宫灯与「献殿」匾额，1,592 tris，311 KB） |
| `app/public/models/landmarks/chishen_zhongjinmen.glb` | 本项目自研 MIT（`tools/assets/build_chishen_zhongjinmen_blender.py` + `tools/assets/build_chishen_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 池神庙中禁门高精 PBR 模型（16.6×10.6×14.77 m，含卧云岗护坡裙边埋深至 -2.0 m、青砖城台券洞与垛口、三间歇山门楼、筒板布瓦与黄绿蓝琉璃剪边、「中禁门」匾额与红宫灯，1,316 tris，310 KB） |

## 舜帝陵钟鼓楼与全城收口（PR #102）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/shundi_zhonggulou.glb` | 本项目自研 MIT（`tools/assets/build_shundi_zhonggulou_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵东西钟鼓楼复用高精 PBR 模型（8.2×9.52×13.07 m，含地下裙边埋深至 -0.8 m、青砖下层与朱红上层回廊柱、重檐四角攒尖帝黄绿边琉璃顶与金宝顶、红宫灯，2,096 tris，330 KB） |

## 舜帝陵皇城配殿廊房统一与河东印记护照（PR #103）

| 资产文件 | 来源与许可 | 说明 |
|---|---|---|
| `app/public/models/landmarks/shundi_sidehall.glb` | 本项目自研 MIT（`tools/assets/build_shundi_sidehall_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵通用配殿高精 PBR 模型，复用替换过殿、享厅、戏台、卷棚与寝宫（16.8×12.29×10.11 m，含地下裙边、12 根朱红回廊柱、单檐歇山帝黄绿边琉璃顶与红宫灯，958 tris，268 KB） |
| `app/public/models/landmarks/shundi_corridor.glb` | 本项目自研 MIT（`tools/assets/build_shundi_corridor_blender.py` + `tools/assets/build_shundi_textures.py`，Blender 5.3.0 headless 导出，内嵌 WebP PBR，零第三方照片像素与外部代码） | 舜帝陵东西廊房复用高精 PBR 模型（7.8×60.6×7.89 m，含地下裙边、13 根朱红廊柱、帝黄绿边连廊屋顶与 6 盏宫灯，1,328 tris，276 KB） |
