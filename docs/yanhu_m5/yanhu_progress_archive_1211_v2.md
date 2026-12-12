网上运城（yanhu-world）2026-12-11 阶段成果归档
1. 核心工作流与原则（已锁定）
* 先做像、后减重：按盐湖真实建筑谱系先出模、进游戏多角度实景定版（验收工具用 --stage lookdev）；减面、LOD1、Meshopt 压缩、WebP 贴图全部放在最后一步统一批处理（--stage release）。


* 建筑 7 大谱系：村庄 → 演变/城中村 → 老小区 → 老城沿街底商混合 → 新建小区 → 特殊建筑与盐湖文旅 → 功能建筑（公建/商业/工业物流农业/交通基建/公园与工地）。
2. 本轮已交付资产清单（本地 + 云端）
文件
	核心内容
	云端状态
	yanhu_foundation_lock_1211.patch
	零冲突合并 city-ground-raster-flip-1210 + fix/road-filter-audit-1211 到 origin/main（ac34bb6 → 090939f），test_road_filter.py 3 passed / 1 skipped / 0 failed
	已存档至 G/out/road_bldg_gaps_v1
	validate_yanhu_glb.py (v1.1)
	零外部依赖 GLB 2.0 自动化预检脚本，支持 --stage lookdev（定版期宽松）与 --stage release（最终减重验收）
	已存档至 G/out/road_bldg_gaps_v1
	yanhu_3d_asset_spec_v2.md
	盐湖全域 7 大谱系、33 个核心复用母模清单与尺寸/槽位规范（不含已有 8 处地标）
	已存档至 G/out/road_bldg_gaps_v1
	yanhu_building_zones_map_v4_full.html
	盐湖全域交互式建筑谱系与实测数据标注地图（55 处标注 + 35 处实测建筑群 + 5 个按项目顺序可开关专题图层 + 一键复制 __yhGoto + 导出 JSON）
	本次同步上传原始 HTML 至 G/out/road_bldg_gaps_v1
	yanhu_progress_archive_1211.md
	本归档记录（汇总决策、数据统计、文件与下一步）
	本次同步上传至 G/out/road_bldg_gaps_v1
	3. 地图已整合实测数据汇总（源自 yanhu-world 仓库）
* 坐标投影锚点（world.json）：原点 运城钟楼（LON0 = 110.99099, LAT0 = 35.01529, elev_m = 362.75），MX = 91174.16, MY = 110942.56。


* 35 处实测建筑群统计（累计 7,756 栋 · 估算建面 837.6 万㎡）：


   * 新建大型小区（16 处，源自 tower_heights.json + photo_facades.json）：含信合名都、恒大绿洲、星河广场等高频住宅大盘，带栋数、楼层、均高、基底面积、建面及实测外墙色。


   * 村庄（6 大实测村落群 + 东北郊张孝村，源自 saltlake/villages.bin 15,603 栋）：最大单群盐湖南岸/东郭方向 2,050 栋（104.60 万㎡）、盐湖西岸 1,405 栋（76.37 万㎡）、盐湖西北近郊 1,062 栋（68.26 万㎡）、中条山北麓 846 栋（49.65 万㎡）、西南沿山解州东 746 栋（34.71 万㎡）、解州镇周边 737 栋（36.56 万㎡）。


   * 老小区（11 处核心与外圈 5–7 层老住区群，源自 buildings.json + tower_heights.json）：含安邑老镇 64 栋、汽车站北 50 栋、城北大型多层 47 栋、河东街南 42 栋、东城/万达南 37 栋、红旗东街北 34 栋、南风广场南 33 栋、城北中段 32 栋、东区老家属院 27 栋、禹都大道西 23 栋、城西 7 层老小区 12 栋。


   * 城中村（3 处低矮自建聚类，源自 buildings.json）：老城西南 81 栋、东城老城中村 56 栋、池神庙社区改造片区 48 栋。


* 5 个按项目顺序的可开关实测图层：


   1. ① 路网+12片区：144 条主干道（roads.json）+ 12 大官方功能片区边界 + 71 处禁建区（city_atlas.json）。


   2. ① 压路冲突(299)：299 栋被路网隐藏的冲突建筑（n0_bldg_tags.json road_hide_idx），支持点击复制 __yhGoto 排查。


   3. ② 盐湖七彩池：47 块哨兵2号夏季实测色值盐池（saltlake/water.json）+ 57 条堤堰（dykes.json）+ 1.66km 跨湖大堤与 46 盏路灯（causeway.json）+ 驿站/郭沫若碑/彩虹门/圆形观景台/湖心岛（features.json）。


   4. ② 风机+湖畔(250)：中条山脊 152 座风力发电机（turbines.json）+ 98 栋湖畔建筑（saltlake/buildings.json）。


   5. ③ 坡屋顶+站台：主城 681 栋坡屋顶分布（n0_bldg_tags.json）+ 3 处手工公交站台（bus_stops_hand.json）。
4. 下一步待办
1. 待用户本轮模型制作完成后，进游戏做全区多角度实景巡检，逐项排查穿模、尺度、材质与压路冲突。


2. 外部可补采项（按需）：北郊/空港外圈（张孝村、空港经开区、运城北站）建筑轮廓补采、沿街底商招牌与老小区外墙色卡、主城其余公交站台与工地塔吊点位。


3. 全部建筑谱系定版后，统一执行最终步减重批处理（LOD1 / Meshopt / WebP）并用 validate_yanhu_glb.py --stage release 过闸。


________________


补充更新（2026-12-11 晚 · 高德 12 片区全量细化 + 精配准 + 游戏注入 v3）
1. 高德 12 片区全量实采与精配准
* 数据规模：按 city_atlas.json 官方 12 片区自适应 2×2 切块实采，共获去重 8,437 条主类 POI + 1,547 条路口/停车场/充电站/大门（总计 9,984 条）。
* 本地精配准参数：经钟楼/鼓楼/池神庙与 N0 全城路网实测验证，统一施加 DX = -78.0m, DZ = +3.0m 本地校准后：
   * 钟楼误差 81.3m → 6.1m、鼓楼 83.1m → 6.0m、池神庙 86.1m → 9.1m。
   * N0 / P5 东城 / P6 中北 / P7 空港 / P8 北站 五大片区公交站到路网中线中位数全部稳定在 5.8m～6.4m。
2. 零缺陷终验后的一站式游戏注入补丁（feat/amap-pois-inject-1211，vite build 通过）
* 补丁文件：yanhu_amap_full_pack_v3_1211.patch（1.1 MB，9 个文件，Mac 仓库直接 git am 合入）
* 真实公交站 + 运城线路灯箱（bus_stops_amap.json + busstop.js）：562 站（561 站含真实运城途经公交线路，直上 3D 站牌灯箱；建筑穿模 0、禁建区 0、落水 0）。
* 全区住宅小区（amap_estates.json + minimap.js）：1,363 个（清洗物业/门/宿舍楼栋/泛指词并合并 450m 内同小区重复点，M 键大地图放大自动避让标注）。
* 全区村社 + 公建/商场/加油站/公园（amap_villages_civic.json + minimap.js）：1,614 个（724 村社、346 学校、134 医院、126 商场/农贸、53 品牌加油站、231 公园景点；落水 0）。
* 沿街 3D 门头招牌（amap_storefronts.json + storefronts.js + main.js）：总 2,480 条，其中 N0 贴墙 3D 招牌 380 块（按墙面横向等距排开、剥离分店括号后缀、剔除 61 块隐藏建筑浮空点；浮空 0、矮房顶穿 0、重合/边缘穿插 0；260m 半径流式装卸）。
* 真实十字路口 + 停车场/充电站 + 重点大门（amap_roads_infra.json）：527 交叉口、1,007 停车场/充电站、13 处公园/校园大门。
3. 最新云端存档链接（Google Drive G/out/road_bldg_gaps_v1）
* 一站式全量注入补丁 v3（yanhu_amap_full_pack_v3_1211.patch）：https://drive.google.com/file/d/13_Cti2t_R0UtIr9FrgiUhbfzxocEzlyE/view?usp=drivesdk
* 精校版交互地图 v6.1（yanhu_building_zones_map_v6_1_calibrated.html）：https://drive.google.com/file/d/1jdjh8jQlFthm5-Ck5QHqkkrKfPeIliCr/view?usp=drivesdk
* 12 片区逐区细化普查表（yanhu_12zones_amap_census_1211.md）：https://docs.google.com/document/d/1ry8y6jX8Ym0yzoD6Blmc__dHWYjoO5Xnia4bAng59Ak/edit?usp=drivesdk&ouid=107351731261083407307