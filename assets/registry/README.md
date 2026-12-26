# 网上运城 · 可复用资产档案 (yanhu-asset/1)

更新: 2026-12-21 · 共 231 个资产 · main 83d2168

按类别: 建筑模块 47 · 特色建筑 35 · 树木 30 · 小摆件 28 · 纹理图集 22 · 道路断面 12 · 公共载具 11 · 建筑 11 · 街具 8 · 地面 5 · 草 4 · 行人 4 · 生态 4 · 道路 3 · 天空 2 · 水 1 · 山 1 · 工具 1 · 贴图图集 1 · 材质贴图 1

按状态: main 已上线 220 · 仅分支 9 · main 上 flag 后（默认关） 1 · 研究/未过 1

## 更新规则（每轮必做）
任何改动可复用资产的构建轮次，在汇报之前必须：
1. 在 `registry.json` 中把该资产 `version` 加一（v# → v#+1），更新 `status / branch / commit / flag / tris / draws / textures / lod_m`；
2. 在 `history` 末尾追加 `{v, date, commit, what}`（`history` 最后一条的 v 必须等于 `version`）；
3. 更新 `lookdev`（镜头 id、最新 run id、图片路径）和 `gaps / next`；
4. 运行 `python3 tools/assets/registry_check.py --write`（校验 + 重新生成本 README 和每张资产卡），0 错误才能汇报；
5. 新资产：新增一条记录（id 用 kit 前缀：xs. fu. bm. ve. env. mat. lm. tex.），同样跑一遍。
合并进 main 时把 `status` 改为 `live_main`、`live_version` 设为该版本。未知写【待确认】，估计写【估】，推断写【推断】。

## 索引

| 资产 | 类别 | 最新版本 | 状态 | 分支 / flag | 面数 hi/lo | 下一步 |
|---|---|---|---|---|---|---|
| [M4 城市公交车低模（CC0）](veh.bus_cc0.md) `veh.bus_cc0` | 公共载具 | v1 | 仅分支 | city-landmarks-glb-1209 / ?glbkit=1 (默认关) | 616 / ? | 跑渲染门禁后合 main |
| [M4 家用轿车低模（CC0）](veh.car_cc0.md) `veh.car_cc0` | 公共载具 | v1 | 仅分支 | city-landmarks-glb-1209 / ?glbkit=1 (默认关) | 464 / ? | 跑渲染门禁后合 main |
| [M4 新能源车低模（CC0）](veh.ev_cc0.md) `veh.ev_cc0` | 公共载具 | v1 | 仅分支 | city-landmarks-glb-1209 / ?glbkit=1 (默认关) | 488 / ? | 跑渲染门禁后合 main |
| [M4 出租车低模（CC0）](veh.taxi_cc0.md) `veh.taxi_cc0` | 公共载具 | v1 | 仅分支 | city-landmarks-glb-1209 / ?glbkit=1 (默认关) | 520 / ? | 跑渲染门禁后合 main |
| [10C 老城空调外机与护罩](fu.10c_ac_outdoor_unit.md) `fu.10c_ac_outdoor_unit` | 小摆件 | v1 | 仅分支 | drive:G/out/s3_street_microprops_v1 / 默认 | 104 / ? | 重做写实版或归档至 withdrawn |
| [10C 街角无商标便民服务亭](fu.10c_street_kiosk.md) `fu.10c_street_kiosk` | 小摆件 | v1 | 仅分支 | drive:G/out/s3_street_microprops_v1 / 默认 | 120 / ? | 重做写实版或归档至 withdrawn |
| [F1 历史单栋实验楼 B03533 v5 (已归档分支)](bm.f1_b03533_sample.md) `bm.f1_b03533_sample` | 建筑模块 | v1 | 仅分支 | origin/feat/f1-b03533-current-main-1211 / 默认 | — | 仅作历史归档留痕，无需迁移 |
| [红砖墙实拍对比基准贴图组 (real-vs-render 分支)](tex.brick_wall_10_ref.md) `tex.brick_wall_10_ref` | 纹理图集 | v1 | 仅分支 | origin/real-vs-render-colour / 默认 | — | 保留分支历史溯源即可 |
| [M3 历史原版 PNG 路面/立面/行道树贴图集 (已转 WebP)](tex.legacy_m3_png_archive.md) `tex.legacy_m3_png_archive` | 纹理图集 | v1 | 仅分支 | origin/main~historical / 默认 | — | 维持当前主线 WebP 实现，不再启用旧 PNG |
| [中条山远山](env.mtn.md) `env.mtn` | 山 | v2 | 研究/未过 | terrain-2 / ?tr2=1 (implies ?tr1=1) | — | det-mtn M0–M5 待批 |
| [天空穹顶/大气](env.sky.md) `env.sky` | 天空 | v2 | main 上 flag 后（默认关） | main / ?sky2=1 (默认关; 实验大气 LUT) | — | F1 s2apfix gate |
| [运城公交 大运纯电动城市客车](veh.bus.md) `veh.bus` | 公共载具 | v2.1 | main 已上线 | feat/batch2-gulou-bus-taxi-pbr / 默认开 (?bgrade=0 关) | 12000 / ? | 合并 main 并接入1路/6路沿线停靠载客 |
| [运城公交 大运纯电客车(上一版PBR外观)](veh.bus_pbr_v1.md) `veh.bus_pbr_v1` | 公共载具 | v3 | main 已上线 | main / 默认开 (?vehstatic=0 关) | 12000 / ? | 用户审片前后对比图通过后合入 main |
| [共享电动车 小蓝 (小彬/唐·大唐)](veh.ebike.md) `veh.ebike` | 公共载具 | v1 | main 已上线 | main / 默认开 (?veh=0 关) | 668 / ? | I2 骑行/解锁 (解锁卡、头盔、P点还车); v2 真实小蓝网格 (保留 presets.js 尺寸 + seat_/entry_ empties) |
| [家用三厢轿车](veh.sedan_family.md) `veh.sedan_family` | 公共载具 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 3640 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [运城出租 比亚迪秦EV / 吉利帝豪EV](veh.taxi.md) `veh.taxi` | 公共载具 | v2.1 | main 已上线 | feat/batch2-gulou-bus-taxi-pbr / 默认开 (?bgrade=0 关) | 10000 / ? | 合并 main 并接入招手打车/巡游路线 |
| [运城出租 比亚迪秦EV(上一版PBR外观)](veh.taxi_pbr_v1.md) `veh.taxi_pbr_v1` | 公共载具 | v3 | main 已上线 | main / 默认开 (?vehstatic=0 关) | 10000 / ? | 用户审片前后对比图通过后合入 main |
| [共享电驴 小蓝 v2](veh.xiaolan_v2.md) `veh.xiaolan_v2` | 公共载具 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 1428 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [盐滩/堤坝地面](env.saltflat.md) `env.saltflat` | 地面 | v1 | main 已上线 | main / 默认 | — | — |
| [裸土（规划地面）](mat.bare_soil.md) `mat.bare_soil` | 地面 | v2 | main 已上线 | main / 默认开 (?g4=0 关) | — | R2: 农田（FARM crop_strip 在三种材质里没有对应物）; 实拍照片复核颜色 |
| [城市铺装灰（规划地面）](mat.paving_grey.md) `mat.paving_grey` | 地面 | v2 | main 已上线 | main / 默认开 (?g4=0 关) | — | R2: 道路/地块边界裁切（步行道/路缘带）; 实拍照片复核颜色; 评估默认开 |
| [草地底色（规划地面）](mat.turf.md) `mat.turf` | 地面 | v1 | main 已上线 | main / 默认开 (?g4=0 关) | — | R1: 与 ve.turf 草叶衔接; 实拍照片复核颜色 |
| [N0 G4 地面权重图](tex.n0_g4.md) `tex.n0_g4` | 地面 | v1 | main 已上线 | main / 默认开 (?g4=0 关) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [积云](env.clouds.md) `env.clouds` | 天空 | v1 | main 已上线 | main / 默认 | — | — |
| [10C 站台组合座椅与分类垃圾桶](fu.10c_bench_bin_combo.md) `fu.10c_bench_bin_combo` | 小摆件 | v1 | main 已上线 | main / 默认 | 180 / ? | 按站台/人行道点位挂载实例化 |
| [10C 花岗岩车止石与防撞柱组](fu.10c_curb_bollard_set.md) `fu.10c_curb_bollard_set` | 小摆件 | v1 | main 已上线 | main / 默认 | 616 / ? | 按路口/路沿隔离点位挂载实例化 |
| [分类垃圾桶](fu.bin.md) `fu.bin` | 小摆件 | v3 | main 已上线 | main / 默认开 (?bgrade=0 关) | 200 / 12 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [石墩/阻车桩](fu.bollard.md) `fu.bollard` | 小摆件 | v4 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) | 150 / 16 | 已合 main (?propd=1 默认关); 夜景反光带待入镜验证 |
| [公交站亭](fu.bus_stop.md) `fu.bus_stop` | 小摆件 | v3 | main 已上线 | main / 默认开 (?bgrade=0 关) | 1200 / 40 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [小区围墙栅栏](fu.fence_xiaoqu.md) `fu.fence_xiaoqu` | 小摆件 | v1 | main 已上线 | main / 默认 | 348 / 24 | — |
| [单挑路灯](fu.lamp_cobra.md) `fu.lamp_cobra` | 小摆件 | v4 | main 已上线 | det-prop-1 / 默认开 (?propd=0 / ?kitv=0 关) | 880 / 40 | 已合 main (?propd=1 默认关); 闪烁需动图确认; 默认开待用户裁定 |
| [双挑路灯(中央分隔带)](fu.lamp_double.md) `fu.lamp_double` | 小摆件 | v2 | main 已上线 | kit-2 / 默认开 (?kitv=0 关) | 892 / 52 | — |
| [庭院/步行街灯](fu.lamp_garden.md) `fu.lamp_garden` | 小摆件 | v3 | main 已上线 | main / 默认开 (?bgrade=0 关) | 300 / 24 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [宫灯杆](fu.lamp_lantern.md) `fu.lamp_lantern` | 小摆件 | v1 | main 已上线 | main / 默认 | 508 / 60 | — |
| [井盖/雨水箅](fu.manhole.md) `fu.manhole` | 小摆件 | v1 | main 已上线 | main / 默认 | 2 / 2 | — |
| [花箱](fu.planter.md) `fu.planter` | 小摆件 | v1 | main 已上线 | main / 默认 | 60 / 12 | — |
| [市政隔离护栏](fu.rail_median.md) `fu.rail_median` | 小摆件 | v1 | main 已上线 | main / 默认 | 584 / 36 | det-prop R3 减面 |
| [人行道护栏](fu.rail_ped.md) `fu.rail_ped` | 小摆件 | v4 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) | 216 / 24 | 已合 main (?kitv=2 下 bar 0.13; ?propd=1 默认关); 110 mm 净距近景待验 |
| [9D 运城分街区 200 条本土商铺招牌](fu.shop_signs_9d.md) `fu.shop_signs_9d` | 小摆件 | v1 | main 已上线 | feat/city-phase2-night-commerce-skyline / 默认开启 | 数据集 200 条（5 街区×40 条） | 2060S 实拍验证商圈与老街招牌视觉差异 |
| [悬臂指路标志](fu.sign_F.md) `fu.sign_F` | 小摆件 | v1 | main 已上线 | main / 默认 | 140 / 26 | — |
| [门架标志](fu.sign_gantry.md) `fu.sign_gantry` | 小摆件 | v3 | main 已上线 | main / 默认开 (?bgrade=0 关) | 400 / 40 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [单柱标志](fu.sign_post.md) `fu.sign_post` | 小摆件 | v1 | main 已上线 | main / 默认 | 136 / 40 | — |
| [悬臂信号灯](fu.signal_cantilever.md) `fu.signal_cantilever` | 小摆件 | v1 | main 已上线 | main / 默认 | 100 / 24 | — |
| [人行信号灯](fu.signal_ped.md) `fu.signal_ped` | 小摆件 | v3 | main 已上线 | main / 默认开 (?bgrade=0 关) | 80 / 16 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [Wave-2 室外空调外机（CC0）](fu.w2_aircon_exterior.md) `fu.w2_aircon_exterior` | 小摆件 | v1 | main 已上线 | main / 默认开 (?glbkit=0 关) | 1993 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 混凝土防撞墩（CC0）](fu.w2_barrier_concrete.md) `fu.w2_barrier_concrete` | 小摆件 | v1 | main 已上线 | main / 默认开 (?glbkit=0 关) | 1998 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 交通锥（CC0）](fu.w2_construction_cone.md) `fu.w2_construction_cone` | 小摆件 | v1 | main 已上线 | main / 默认开 (?glbkit=0 关) | 66 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 安防泛光灯（CC0）](fu.w2_floodlight_security.md) `fu.w2_floodlight_security` | 小摆件 | v1 | main 已上线 | main / 默认开 (?glbkit=0 关) | 741 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [波形梁护栏](fu.wbeam.md) `fu.wbeam` | 小摆件 | v1 | main 已上线 | main / 默认 | 152 / 24 | — |
| [街具磨损材质(着色器)](mat.propwear.md) `mat.propwear` | 小摆件 | v2 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) | 0 / 0 | 已合 main (?propd=1 默认关); 时间稳定性(动图)待验 |
| [建筑 lookdev 台](tool.lookdev.bldg.md) `tool.lookdev.bldg` | 工具 | v1 | main 已上线 | det-bldg-1 / &bcam=2m|15m|80m|night (shots lookdev_bldg_*) | 0 / 0 | — |
| [晋南红砖公建办公楼 8F（S4自研MIT）](bldg.s4_hr_civic_brick.md) `bldg.s4_hr_civic_brick` | 建筑 | v3 | main 已上线 | main / 默认开 (?s4hr=0 关; 需 ?sl=1) | 4204 / 108 | —（已通过 RTX 2060 SUPER LOD0 4 组实拍门禁并合入 main） |
| [现代玻璃幕墙超高层 15F（S4自研MIT）](bldg.s4_hr_curtain_tower.md) `bldg.s4_hr_curtain_tower` | 建筑 | v3 | main 已上线 | main / 默认开 (?s4hr=0 关; 需 ?sl=1) | 1416 / 72 | —（已通过 RTX 2060 SUPER LOD0 4 组实拍门禁并合入 main） |
| [2010s 真石漆公建化高层 19F（S4自研MIT）](bldg.s4_hr_stonepaint_slab.md) `bldg.s4_hr_stonepaint_slab` | 建筑 | v3 | main 已上线 | main / 默认开 (?s4hr=0 关; 需 ?sl=1) | 5648 / 228 | —（已通过 RTX 2060 SUPER LOD0 4 组实拍门禁并合入 main） |
| [2000s 瓷砖多层/小高层 12F（S4自研MIT）](bldg.s4_hr_tile_midrise.md) `bldg.s4_hr_tile_midrise` | 建筑 | v3 | main 已上线 | main / 默认开 (?s4hr=0 关; 需 ?sl=1) | 2520 / 104 | —（已通过 RTX 2060 SUPER LOD0 4 组实拍门禁并合入 main） |
| [V10试点·鑫地理想城24栋（Kit_03简欧真石漆）](bldg.v10_c04_xindi.md) `bldg.v10_c04_xindi` | 建筑 | v3 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | 118748 / 45172 | 已随批量 29 小区合入 main 上线（无损浮点 UV 量化版）；待剩余 24 个大型小区上传后继续推进 |
| [V10批量·Kit_01现代公建化4小区（外滩首府等98栋）](bldg.v10_kit01_estates.md) `bldg.v10_kit01_estates` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 7, buildings 233, bytes_lod0 24646860, bytes_lod1 9700748 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |
| [V10批量·Kit_02新中式禅意3小区（御溪苑等108栋）](bldg.v10_kit02_estates.md) `bldg.v10_kit02_estates` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 11, buildings 432, bytes_lod0 57239996, bytes_lod1 21241232 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |
| [V10批量·Kit_03简欧真石漆5小区（东郡/天茂城等89栋）](bldg.v10_kit03_batch.md) `bldg.v10_kit03_batch` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 12, buildings 354, bytes_lod0 66424744, bytes_lod1 24924828 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |
| [V10批量·Kit_04现代简约双色7小区（荟萃/现代城等144栋）](bldg.v10_kit04_estates.md) `bldg.v10_kit04_estates` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 12, buildings 283, bytes_lod0 41893092, bytes_lod1 16047860 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |
| [V10批量·Kit_05单位多层6小区（禹都/金地花苑等128栋）](bldg.v10_kit05_estates.md) `bldg.v10_kit05_estates` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 7, buildings 196, bytes_lod0 13639072, bytes_lod1 7268240 | 全量 53/53 V10 小区已合入 main 并完成台账登记 |
| [V10批量·Kit_06晋南红砖步梯3小区（钟楼/和平/民政67栋）](bldg.v10_kit06_estates.md) `bldg.v10_kit06_estates` | 建筑 | v1 | main 已上线 | main / 默认开 (?v10=0 关; 需 ?sl=1) | communities 3, buildings 67, bytes_lod0 4146776, bytes_lod1 2155328 | 已合入 main 上线；待剩余 24 个大型 V10 小区上传云盘后按同管线增量补齐 |
| [9C S5 七大谱系运城普通建筑模块化母模与屋顶阳台套件 (v3)](bm.9c_modular_house_kit.md) `bm.9c_modular_house_kit` | 建筑模块 | v3 | main 已上线 | main / 默认 | 8件LOD0合计 17,608 tris, 8件LOD1合计 1,116 tris | 已完成程序化实例化装配，后续按街景实拍微调材质与年代配比 |
| [空调外机](bm.ac_unit.md) `bm.ac_unit` | 建筑模块 | v1.1 | main 已上线 | main / 默认 | 12 / 0 | det-bldg-1 R3: 1P 0.78×0.54×0.26 / 2P 0.90×0.68×0.34 + 2 托架 + 前脸着色, ≤60 tris, draw +0 |
| [封闭阳台开间](bm.bay_balcony.md) `bm.bay_balcony` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [老式红砖/青砖低层](bm.bay_low_brick.md) `bm.bay_low_brick` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [板楼标准开间](bm.bay_slab.md) `bm.bay_slab` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / 默认开 (?bldg2=0 关; 默认 bage=2) | 0 / 0 | R3 lookdev 目检 → 与 R2 一起合 main (默认关); 之后阳台/防盗网 |
| [2000s 白瓷砖住宅](bm.bay_tile_white.md) `bm.bay_tile_white` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / 默认开 (?bldg2=0 关; 默认 bage=2) | 0 / 0 | R2 lookdev 目检 → 合 main |
| [防盗窗](bm.burglar_bar.md) `bm.burglar_bar` | 建筑模块 | v1.1 | main 已上线 | main / 默认 | 0 / 0 | det-bldg-1 R2: round(W/0.11) 栏 Ø20 + 阴影副本; 背街/老楼 0.15 m 笼 InstancedMesh ≤300 tris/窗, +1 draw |
| [立面杂物(落水管/招牌/雨棚/电线)](bm.clutter.md) `bm.clutter` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [墙段转角规则](bm.corner_run.md) `bm.corner_run` | 建筑模块 | v1 | main 已上线 | main / 默认开 | — | —（已合入 main 并通过单测） |
| [楼层带/滴水](bm.floor_band.md) `bm.floor_band` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [10F 盐湖区核心高层真层数天际线校准](bm.highrise_skyline_10f.md) `bm.highrise_skyline_10f` | 建筑模块 | v2 | main 已上线 | feat/city-phase2-night-commerce-skyline / 离线数据校准（无额外合成盒子） | 校准栋数 N0 真实大底盘建筑 16 栋 | 2060S p2_05 与 p2_06 实拍确认画质止损与钟楼基准零回归 |
| [屋顶部件](bm.roof_kit.md) `bm.roof_kit` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [10E 脱敏清洗公园/小区/雨棚/车棚 625 处锚点包](bm.s3_10e_anchors.md) `bm.s3_10e_anchors` | 建筑模块 | v2 | main 已上线 | feat/city-phase2-night-commerce-skyline / 默认开启 | 总锚点 531（原 266 + 10E 265） | 2060S p2_04 实拍验图核对小区院门开敞进深 |
| [S3 电动车棚](bm.s3_ebike_shed.md) `bm.s3_ebike_shed` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 932 / ? | 2060S 前后对比图经用户批准后合入 main |
| [S3 小区大门](bm.s3_estate_gate.md) `bm.s3_estate_gate` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 856 / ? | 2060S 前后对比图经用户批准后合入 main |
| [S3 小区围墙 4 m 段](bm.s3_estate_wall_4m.md) `bm.s3_estate_wall_4m` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 672 / ? | 2060S 前后对比图经用户批准后合入 main |
| [S3 公园亭廊组](bm.s3_park_pavilion_set.md) `bm.s3_park_pavilion_set` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 1704 / ? | 2060S 前后对比图经用户批准后合入 main |
| [S3 校门与门前广场](bm.s3_school_gate_court.md) `bm.s3_school_gate_court` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 732 / ? | 2060S 前后对比图经用户批准后合入 main |
| [S3 单元门雨棚](bm.s3_unit_canopy.md) `bm.s3_unit_canopy` | 建筑模块 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开 (?s3=0 关，?s3tex=0 退回灰素模) | 724 / ? | 2060S 前后对比图经用户批准后合入 main |
| [底商门头](bm.shop_bay.md) `bm.shop_bay` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [老城混合商住建筑母模 (W1-01)](bm.wave1_w1_01_oldtown_mixed.md) `bm.wave1_w1_01_oldtown_mixed` | 建筑模块 | v1 | main 已上线 | main / 默认 | 4999 / 1050 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [盬街三层仿古商铺建筑母模 (W1-02)](bm.wave1_w1_02_gujie_3f.md) `bm.wave1_w1_02_gujie_3f` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [老城区六层红砖住宅母模 (W1-03)](bm.wave1_w1_03_oldres_6f_brick.md) `bm.wave1_w1_03_oldres_6f_brick` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1050 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [老城区五层坡顶住宅母模 (W1-04)](bm.wave1_w1_04_oldres_5f_pitched.md) `bm.wave1_w1_04_oldres_5f_pitched` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1237 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [城郊三层村居建筑母模 (W2-01)](bm.wave2_w2_01_village_3f.md) `bm.wave2_w2_01_village_3f` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [新城区十二层塔楼住宅母模 (W2-02)](bm.wave2_w2_02_newres_12f_tower.md) `bm.wave2_w2_02_newres_12f_tower` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [科教医疗公建母模 (W2-03)](bm.wave2_w2_03_civic_school_hospital.md) `bm.wave2_w2_03_civic_school_hospital` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [四层商业综合体建筑母模 (W3-01)](bm.wave3_w3_01_mall_plaza_4f.md) `bm.wave3_w3_01_mall_plaza_4f` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [十层商务办公塔楼母模 (W3-02)](bm.wave3_w3_02_cbd_office_10f.md) `bm.wave3_w3_02_cbd_office_10f` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [工业园区标准厂房母模 (W3-03)](bm.wave3_w3_03_industrial_factory.md) `bm.wave3_w3_03_industrial_factory` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1165 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [晋南传统合院建筑母模 (W4-01)](bm.wave4_w4_01_jinnan_courtyard.md) `bm.wave4_w4_01_jinnan_courtyard` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1152 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [六层综合医院建筑母模 (W4-02)](bm.wave4_w4_02_civic_hospital_6f.md) `bm.wave4_w4_02_civic_hospital_6f` | 建筑模块 | v1 | main 已上线 | main / 默认 | 4980 / 1170 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [加油充换电站场馆母模 (W4-03)](bm.wave4_w4_03_gas_ev_station.md) `bm.wave4_w4_03_gas_ev_station` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1143 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [新住区门卫大门建筑母模 (W5-01)](bm.wave5_w5_01_newres_gate_house.md) `bm.wave5_w5_01_newres_gate_house` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1147 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [高速收费站大棚母模 (W5-02)](bm.wave5_w5_02_highway_toll_gate.md) `bm.wave5_w5_02_highway_toll_gate` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5000 / 1129 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [农田连栋温室大棚母模 (W5-03)](bm.wave5_w5_03_agri_greenhouse.md) `bm.wave5_w5_03_agri_greenhouse` | 建筑模块 | v1 | main 已上线 | main / 默认 | 5328 / 1062 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [工地塔吊围挡施工套件 (W5-04)](bm.wave5_w5_04_construction_site_kit.md) `bm.wave5_w5_04_construction_site_kit` | 建筑模块 | v1 | main 已上线 | main / 默认 | 4973 / 1004 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [老旧防盗网外挂组件 (W6-01)](bm.wave6_w6_01_old_balcony_cage.md) `bm.wave6_w6_01_old_balcony_cage` | 建筑模块 | v1 | main 已上线 | main / 默认 | 4238 / 995 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [屋顶钢结构棚架外挂组件 (W6-02)](bm.wave6_w6_02_uv_roof_steel.md) `bm.wave6_w6_02_uv_roof_steel` | 建筑模块 | v1 | main 已上线 | main / 默认 | 4356 / 1023 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [沿街商铺雨棚招牌外挂组件 (W6-03)](bm.wave6_w6_03_shop_sign_awning.md) `bm.wave6_w6_03_shop_sign_awning` | 建筑模块 | v1 | main 已上线 | main / 默认 | 1130 / 265 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [老式外立面空调外机组件 (W6-04)](bm.wave6_w6_04_old_ac_unit.md) `bm.wave6_w6_04_old_ac_unit` | 建筑模块 | v1 | main 已上线 | main / 默认 | 1808 / 424 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [老小区单元楼梯入口构件 (W8-01)](bm.wave8_w8_01_old_stair_entry.md) `bm.wave8_w8_01_old_stair_entry` | 建筑模块 | v1 | main 已上线 | main / 默认 | 328 / 77 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [城中村背街小巷杂物套件 (W8-02)](bm.wave8_w8_02_uv_alley_kit.md) `bm.wave8_w8_02_uv_alley_kit` | 建筑模块 | v1 | main 已上线 | main / 默认 | 944 / 221 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [城区休憩长椅市政构件 (W8-03)](bm.wave8_w8_03_fu_bench.md) `bm.wave8_w8_03_fu_bench` | 建筑模块 | v1 | main 已上线 | main / 默认 | 524 / 123 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [现代裙楼与悬挑阳台构件 (W8-04)](bm.wave8_w8_04_new_podium_balcony.md) `bm.wave8_w8_04_new_podium_balcony` | 建筑模块 | v1 | main 已上线 | main / 默认 | 406 / 95 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [高层屋顶装饰冠构架 (W8-05)](bm.wave8_w8_05_new_roof_crown.md) `bm.wave8_w8_05_new_roof_crown` | 建筑模块 | v1 | main 已上线 | main / 默认 | 312 / 73 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [S3 10C 街头 8 件微件共享程序化 4×4 PBR 图集（c/n/mr）](tex.s3_microprops.md) `tex.s3_microprops` | 材质贴图 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 0 / 0 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [白蜡](ve.baila.md) `ve.baila` | 树木 | v2 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.baila 槽 (公园组团) 与 cityassembler 白蜡行道树; lab: specieslab.html?sp=baila&ft=1 | ? / 6 | 用户确认后接入魏风街等路段或 pv2 槽位 (flag) |
| [垂柳 (Salix babylonica, 水岸/公园, 旧行道树)](ve.chuiliu.md) `ve.chuiliu` | 树木 | v2 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.chuiliu 槽 (公园 + 盐湖东岸 ≤12, mature, 近景 ≤38 m); lab: trees6lab.html?sp=chuiliu | 14444 / 6 | 用户审片后: 接入禹都湖/涑水河岸 (flag); 秋季替身复测; 补 L1 中景 |
| [法桐/悬铃木 (二球悬铃木 行道树)](ve.fatong.md) `ve.fatong` | 树木 | v2 | main 已上线 | main / veg-integrate: 默认开 (?veg2, ?veg2=0 关) — 替换 pv2 ve.fatong 槽 (钟楼广场锚点, mature, 近景 ≤38 m + 替身) 与 cityassembler 法桐行道树 (?m3all=1, young, 每格 1 draw 替身 + 全局近景池); lab: specieslab.html?sp=fatong | 12984 / 6 | 用户审片后: 选定路段 (河东街) 接入 ftree2 池 (flag); 补 L1 中景 (少而大的卡) 与冬季裸枝季相 |
| [国槐(行道树)](ve.guohuai.md) `ve.guohuai` | 树木 | v3 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree 已上 main) | 672 / ? | R3b: 叶卡 alphaTest/A2C + 密度 ×2–3 (≤300 叶 tris) + 冠幅收至 ≤3.2 m → 重拍 4 镜头; 骨架 R2 可采纳 |
| [绿篱(红叶石楠/金森女贞)](ve.hedge.md) `ve.hedge` | 树木 | v1 | main 已上线 | main / 默认 | per_m 40 | — |
| [远景低模树](ve.lowpoly_far.md) `ve.lowpoly_far` | 树木 | v1 | main 已上线 | main / 默认 | 30 / ? | — |
| [大叶女贞(常绿乔木)](ve.nvzhen_tree.md) `ve.nvzhen_tree` | 树木 | v2 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.nvzhen_tree 槽与 cityassembler 女贞行道树; lab: specieslab.html?sp=nvzhen&ft=1 | ? / 6 | 用户确认后接入魏风街等路段或 pv2 槽位 (flag) |
| [ProcThreeTree v2.20.0 白蜡](ve.ptt_baila.md) `ve.ptt_baila` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退 species.js) | 6102 / ? | 已随 PR #58/#62 上线 main，持续按街区巡检 |
| [ProcThreeTree v2.20.0 垂柳试点](ve.ptt_chuiliu.md) `ve.ptt_chuiliu` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退 trees6.js) | 7214 / ? | 已合入 main（PR #55） |
| [ProcThreeTree v2.20.0 法桐](ve.ptt_fatong.md) `ve.ptt_fatong` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退程序化旧树) | 6196 / ? | 已合入 main（PR #56） |
| [ProcThreeTree v2.20.0 国槐](ve.ptt_guohuai.md) `ve.ptt_guohuai` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退程序化旧树) | 6004 / ? | 已合入 main（PR #56） |
| [ProcThreeTree v2.20.0 大叶女贞](ve.ptt_nvzhen.md) `ve.ptt_nvzhen` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退 species.js) | 7264 / ? | 已随 PR #58/#62 上线 main，持续按街区巡检 |
| [ProcThreeTree v2.20.0 尖顶雪松](ve.ptt_xuesong.md) `ve.ptt_xuesong` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退 trees6.js) | 9136 / ? | 已随 PR #58/#62 上线 main，持续按街区巡检 |
| [ProcThreeTree v2.20.0 银杏试点](ve.ptt_yinxing.md) `ve.ptt_yinxing` | 树木 | v1 | main 已上线 | main / 默认开 (?ptt=0 回退 trees6.js) | 6742 / ? | 已合入 main（PR #55） |
| [parkveg v2 白蜡](ve.pv2_baila.md) `ve.pv2_baila` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 垂柳](ve.pv2_chuiliu.md) `ve.pv2_chuiliu` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 法桐](ve.pv2_fatong.md) `ve.pv2_fatong` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 2284 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 国槐](ve.pv2_guohuai.md) `ve.pv2_guohuai` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 红叶石楠](ve.pv2_hongye_shinan.md) `ve.pv2_hongye_shinan` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 352 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 碱蓬](ve.pv2_jianpeng.md) `ve.pv2_jianpeng` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关) | 192 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 金森女贞](ve.pv2_jinsen_nvzhen.md) `ve.pv2_jinsen_nvzhen` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关) | 352 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 芦苇](ve.pv2_luwei.md) `ve.pv2_luwei` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关) | 160 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 麦冬](ve.pv2_maidong.md) `ve.pv2_maidong` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关) | 192 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 大叶女贞](ve.pv2_nvzhen_tree.md) `ve.pv2_nvzhen_tree` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 1930 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 雪松](ve.pv2_xuesong.md) `ve.pv2_xuesong` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 3920 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 银杏](ve.pv2_yinxing.md) `ve.pv2_yinxing` | 树木 | v1 | main 已上线 | main / 默认开 (?pveg=0 关; ProcThreeTree) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [造型球(红叶石楠球/金叶女贞球/大叶黄杨毛球)](ve.topiary_ball.md) `ve.topiary_ball` | 树木 | v2 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.hongye_shinan / ve.jinsen_nvzhen 单丛 (钟楼花盆 + 公园): 红叶石楠球 / 金叶女贞球, 实例化 (每种 3 draws); ?v2topi=1 = v1 暗色 (aba1a94); ?veg2=0 = 备份; lab: topiarylab.html | 2388 / 224 | 用户确认后合批并接入公园/路口节点 (flag) |
| [通用近景真树+远景替身套件](ve.tree_kit.md) `ve.tree_kit` | 树木 | v1 | main 已上线 | main / veg-integrate: ?slimp / ?ftree2 默认开 (?veg2; =0 关) — 盐湖大道 4 排国槐替身 + 城区瓦片国槐近景池/替身; 另给 pv2 国槐 glb 套替身 (公园/城区) | ? / 6 | 用户确认后: 套到法桐/其它树种; GPU 实景复核 |
| [雪松 (Cedrus deodara, 广场/机关前庭/陵园常绿)](ve.xuesong.md) `ve.xuesong` | 树木 | v3 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.xuesong 槽 (公园组团, mature, 近景 ≤38 m); ?v2cedar=1 = v2 灰蓝绿 (aba1a94); ?veg2=0 = 备份; lab: trees6lab.html?sp=xuesong | 11614 / 6 | 用户审片后: 接入烈士陵园/机关前庭 (flag); 如需更修长的喜马拉雅雪松感可再减层宽/增层数; 补 L1 中景 |
| [银杏 (Ginkgo biloba, 行道树/公园, 实生雄株)](ve.yinxing.md) `ve.yinxing` | 树木 | v1 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.yinxing 槽 (公园组团, mature, 近景 ≤38 m); lab: trees6lab.html?sp=yinxing | 11516 / 6 | 用户审片后: 选定场景 (雪松→烈士陵园/机关前庭, 垂柳→禹都湖/涑水河岸, 银杏→西高速口/人民北路) 接入池 (flag); 补 L1 中景与更好的远景替身 |
| [盐湖卤水水面](env.brine.md) `env.brine` | 水 | v3 | main 已上线 | main / 默认开 (defaults-on-1); ?wat2=0 = 旧外观; &swl= 岸线水位偏移 | 新增 0 (仅着色器) | det-water-1 R2+: W3 镜像 mip 模糊 / W2 Toksvig σ² (待 sky-1); 岸线 SDF → 弯月面 |
| [10A 运城中心医院主楼](lm.10a_central_hospital.md) `lm.10a_central_hospital` | 特色建筑 | v2 | main 已上线 | feat/s4-10a-landmarks-batch2 / 默认开启（?lm10a=0 回退） | 3048 / 608 | 待用户审图批准后开 PR 合入 main |
| [10A 星河/吾悦商业综合体](lm.10a_commercial_mall.md) `lm.10a_commercial_mall` | 特色建筑 | v2 | main 已上线 | feat/s4-10a-landmarks-batch2 / 默认开启（?lm10a=0 回退） | 2016 / 402 | 待用户审图批准后开 PR 合入 main |
| [10A 盬街仿古木构牌坊+门楼套件](lm.10a_gujie_archway_kit.md) `lm.10a_gujie_archway_kit` | 特色建筑 | v2 | main 已上线 | feat/s4-10a-landmarks-batch2 / 默认开启（?lm10a=0 回退） | 5424 / 1084 | 待用户审图批准后开 PR 合入 main |
| [10A 盐湖景区东侧入口牌楼+驿站](lm.10a_saltlake_east_gate.md) `lm.10a_saltlake_east_gate` | 特色建筑 | v3 | main 已上线 | fix/completed-quality-pass-1217 / 默认开启（?lm10a=0 回退） | 4472 / 894 | 待用户审图批准后开 PR 合入 main |
| [10A 禹都公园主大门牌楼+水景廊亭](lm.10a_yudu_park_gate.md) `lm.10a_yudu_park_gate` | 特色建筑 | v2 | main 已上线 | feat/s4-10a-landmarks-batch2 / 默认开启（?lm10a=0 回退） | 6688 / 1336 | 待用户审图批准后开 PR 合入 main |
| [10A 运城/康杰中学主教学楼](lm.10a_yuncheng_school.md) `lm.10a_yuncheng_school` | 特色建筑 | v2 | main 已上线 | feat/s4-10a-landmarks-batch2 / 默认开启（?lm10a=0 回退） | 4224 / 844 | 待用户审图批准后开 PR 合入 main |
| [运城盐湖国际机场航站楼（可步入出发大厅）](lm.airport.md) `lm.airport` | 特色建筑 | v1 | main 已上线 | main / 默认开 (?lm6=0 关) | 26308 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [池神庙·三大殿](lm.chishen_sandadian.md) `lm.chishen_sandadian` | 特色建筑 | v1 | main 已上线 | feat/chishen-temple-slcars-pr98 / 默认开 (?csglb=0 回落旧模) | 7446 / ? | 线上验收通过后合入 main |
| [池神庙·中禁门](lm.chishen_zhongjinmen.md) `lm.chishen_zhongjinmen` | 特色建筑 | v1 | main 已上线 | feat/heritage-xiandian-zhongjinmen-pr101 / 默认开 (?csglb=0 回落旧模) | 1316 / ? | 线上验收通过后合入 main |
| [解州关帝庙·崇宁殿](lm.guandi_chongning.md) `lm.guandi_chongning` | 特色建筑 | v1 | main 已上线 | feat/guandi-halls-pbr-pr96 / 默认开 (?xzglb=0 回落程序化) | 4562 / ? | 用户审片前后对比图通过后合入 main |
| [解州关帝庙·春秋楼](lm.guandi_chunqiu.md) `lm.guandi_chunqiu` | 特色建筑 | v1 | main 已上线 | feat/guandi-halls-pbr-pr96 / 默认开 (?xzglb=0 回落程序化) | 5498 / ? | 用户审片前后对比图通过后合入 main |
| [盬街·四柱三楼青砖琉璃牌楼](lm.gujie_paifang.md) `lm.gujie_paifang` | 特色建筑 | v1 | main 已上线 | feat/citywide-polish-nanfeng-gujie-pr99 / 默认开 (?gjglb=0 回落旧模) | 2254 / ? | 线上验收通过后合入 main |
| [运城鼓楼](lm.gulou.md) `lm.gulou` | 特色建筑 | v3 | main 已上线 | main / 默认开 (?gulouglb=0 回落程序化) | 11454 / ? | 用户审片前后对比图通过后合入 main |
| [运城博物馆（可步入室内外一体）](lm.museum.md) `lm.museum` | 特色建筑 | v1 | main 已上线 | main / 默认开 (?lm6=0 关) | 56392 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [南风广场主雕塑](lm.nanfeng.md) `lm.nanfeng` | 特色建筑 | v2 | main 已上线 | main / 默认开 (?lm6=0 关) | 5396 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城北站（可步入室内外一体）](lm.north_station.md) `lm.north_station` | 特色建筑 | v1 | main 已上线 | main / 默认开 (?lm6=0 关) | 43664 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [舜帝陵·皇城东西廊房复用模型](lm.shundi_corridor.md) `lm.shundi_corridor` | 特色建筑 | v1 | main 已上线 | feat/nanfeng-grade-shundi-full-passport-pr103 / 默认开 (?sdlglb=0 回落程序化) | 1328 / ? | 线上验收通过后合入 main |
| [舜帝陵·山门](lm.shundi_shanmen.md) `lm.shundi_shanmen` | 特色建筑 | v1 | main 已上线 | feat/shundi-halls-pbr-pr97 / 默认开 (?sdlglb=0 回落程序化) | 4092 / ? | 线上验收通过后合入 main |
| [舜帝陵·皇城配殿复用模型](lm.shundi_sidehall.md) `lm.shundi_sidehall` | 特色建筑 | v1 | main 已上线 | feat/nanfeng-grade-shundi-full-passport-pr103 / 默认开 (?sdlglb=0 回落程序化) | 958 / ? | 线上验收通过后合入 main |
| [舜帝陵·献殿](lm.shundi_xiandian.md) `lm.shundi_xiandian` | 特色建筑 | v1 | main 已上线 | feat/heritage-xiandian-zhongjinmen-pr101 / 默认开 (?sdlglb=0 回落程序化) | 1592 / ? | 线上验收通过后合入 main |
| [舜帝陵·正殿](lm.shundi_zhengdian.md) `lm.shundi_zhengdian` | 特色建筑 | v1 | main 已上线 | feat/shundi-halls-pbr-pr97 / 默认开 (?sdlglb=0 回落程序化) | 4862 / ? | 线上验收通过后合入 main |
| [舜帝陵·东西钟鼓楼](lm.shundi_zhonggulou.md) `lm.shundi_zhonggulou` | 特色建筑 | v1 | main 已上线 | feat/zhongjinmen-zhonggulou-mobile-polish-pr102 / 默认开 (?sdlglb=0 回落程序化) | 2096 / ? | 线上验收通过后合入 main |
| [运城站 + 站前关公雕塑广场（可步入候车室）](lm.station.md) `lm.station` | 特色建筑 | v1 | main 已上线 | main / 默认开 (?lm6=0 关) | 30718 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城万达广场（可步入三层商业综合体）](lm.wanda.md) `lm.wanda` | 特色建筑 | v1 | main 已上线 | main / 默认开 (?lm6=0 关) | 30878 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [盐湖文化展馆地标母模 (W2-04)](lm.wave2_w2_04_saltlake_cultural_pavilion.md) `lm.wave2_w2_04_saltlake_cultural_pavilion` | 特色建筑 | v1 | main 已上线 | main / 默认 | 4884 / 1147 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [河东大剧院核心地标母模 (W3-04)](lm.wave3_w3_04_hedong_grand_theater.md) `lm.wave3_w3_04_hedong_grand_theater` | 特色建筑 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [园林八角亭地标母模 (W4-04)](lm.wave4_w4_04_park_octagon_pavilion.md) `lm.wave4_w4_04_park_octagon_pavilion` | 特色建筑 | v1 | main 已上线 | main / 默认 | 3664 / 852 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [池神庙核心古建地标母模 (W7-01)](lm.wave7_w7_01_sp_chishenmiao.md) `lm.wave7_w7_01_sp_chishenmiao` | 特色建筑 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [盬街核心文旅街区套件 (W7-02)](lm.wave7_w7_02_sp_gujie_kit.md) `lm.wave7_w7_02_sp_gujie_kit` | 特色建筑 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [盐湖观景水榭挑台套件 (W7-03)](lm.wave7_w7_03_sp_saltlake_deck.md) `lm.wave7_w7_03_sp_saltlake_deck` | 特色建筑 | v1 | main 已上线 | main / 默认 | 3532 / 830 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [解州关帝庙核心建筑套件 (W7-04)](lm.wave7_w7_04_sp_guandimiao.md) `lm.wave7_w7_04_sp_guandimiao` | 特色建筑 | v1 | main 已上线 | main / 默认 | 5000 / 1175 | 按 S4/S5 规划持续完善外立面与城区覆盖 |
| [解州关帝庙建筑群](lm.xiezhou.md) `lm.xiezhou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
| [钟楼 (程序生成楼阁)](lm.zhonglou.md) `lm.zhonglou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
| [运城盐湖彩虹门](sl.rainbow_arch.md) `sl.rainbow_arch` | 特色建筑 | v1 | main 已上线 | feat/saltlake-landmarks-pbr-pr95 / 默认开 (?slglb=0 回落程序化) | 3036 / ? | 用户审片前后对比图通过后合入 main |
| [运城盐湖驿站](sl.yizhan.md) `sl.yizhan` | 特色建筑 | v1 | main 已上线 | feat/saltlake-landmarks-pbr-pr95 / 默认开 (?slglb=0 回落程序化) | 1452 / ? | 用户审片前后对比图通过后合入 main |
| [运城盐湖岸线涉禽与鸥类（大白鹭/苍鹭/红嘴鸥等，MIT animaJS far 关节包）](bio.wildlife_riverside_far.md) `bio.wildlife_riverside_far` | 生态 | v1 | main 已上线 | main / 默认开 (?wildlife=0 关闭; 需 ?sl=1) | 2118 / 1092 | 用户审片同意后随 feat/weather-wildlife-phase1 并入 main |
| [运城城市广场与街区鸟群（鸽群/喜鹊/楼燕/斑鸠，MIT animaJS far 关节包）](bio.wildlife_streets_far.md) `bio.wildlife_streets_far` | 生态 | v1 | main 已上线 | main / 默认开 (?wildlife=0 关闭; 需 ?sl=1) | 2118 / 1092 | 用户审片同意后随 feat/weather-wildlife-phase1 并入 main |
| [运城夏夜公园萤火虫与暮色昆虫（lesser-glow-worm，MIT animaJS far 关节包）](bio.wildlife_twilight_far.md) `bio.wildlife_twilight_far` | 生态 | v1 | main 已上线 | main / 默认开 (?wildlife=0 关闭; 需 ?sl=1) | 2118 / 1092 | 用户审片同意后随 feat/weather-wildlife-phase1 并入 main |
| [运城盐湖游禽（大天鹅/绿头鸭/灰雁/骨顶鸡等，MIT animaJS far 关节包）](bio.wildlife_waterbirds_far.md) `bio.wildlife_waterbirds_far` | 生态 | v1 | main 已上线 | main / 默认开 (?wildlife=0 关闭; 需 ?sl=1) | 2118 / 1092 | 用户审片同意后随 feat/weather-wildlife-phase1 并入 main |
| [9F S5 运城写实四边无缝 PBR 贴图组 (7套×1024 WebP)](tex.9f_seamless_pbr_kit.md) `tex.9f_seamless_pbr_kit` | 纹理图集 | v2 | main 已上线 | main / 默认 | 套数 7 套 × 3 通道 (albedo/normal/roughness) | 按 S5 材质计划逐步挂接到街区建筑与老城立面 |
| [沥青/标线/井盖俯视图集（AI 自研）](tex.city_asphalt_manhole.md) `tex.city_asphalt_manhole` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 确认 xs.road / xs.decal 是否立项; 图集其余部分是否用于 M3 路面 |
| [候车亭立面组件图集（AI 自研）](tex.city_bus_shelter.md) `tex.city_bus_shelter` | 纹理图集 | v1 | main 已上线 | main / ?busst=1 (默认关) | — | 随 fu.bus_stop 一起验收 |
| [老小区外墙立面图集（AI 自研）](tex.city_old_res.md) `tex.city_old_res` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 随 M5 建筑语义确认 fac.old_res 是否单独立项 |
| [运城老城立面 Trim Sheet（AI 自研）](tex.city_oldtown_trim.md) `tex.city_oldtown_trim` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 随 M5 建筑语义确认它服务的老城立面资产 id |
| [晋南青砖灰瓦（AI 自研）](tex.city_qingbrick.md) `tex.city_qingbrick` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 随 M5 建筑语义确认它服务的资产 id |
| [沿街商铺图集（AI 自研）](tex.city_shopfront.md) `tex.city_shopfront` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 随 M5 建筑语义确认 fac.shopfront 是否单独立项 |
| [中条山灌木/盐湖芦苇 RGBA 图集（AI 自研）](tex.city_shrub_reed.md) `tex.city_shrub_reed` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关; 芦苇另需 ?sl=1) | — | 确认灌木/芦苇是否作为 ve.* 资产立项 (现只是 yctex 插片) |
| [人行道透水砖 + 盲道（AI 自研）](tex.city_sidewalk.md) `tex.city_sidewalk` | 纹理图集 | v1 | main 已上线 | main / ?yctex=1 (默认关) | — | 与 xs.walk / xs.tactile 的 CC0 图集 (tex.kit) 做一次取舍: 同一 slot 两套贴图 |
| [污渍/井盖贴花](tex.decals.md) `tex.decals` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [立面材质图集](tex.fac.md) `tex.fac` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [运城路面贴花 RGBA 图集（AI）](tex.ground_decals_ai.md) `tex.ground_decals_ai` | 纹理图集 | v1 | main 已上线 | main / 默认开 (?yctex=0 关) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [街道材质图集](tex.kit.md) `tex.kit` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [街道做旧 Trim Sheet（webp）](tex.kit_trim_v1.md) `tex.kit_trim_v1` | 纹理图集 | v1 | main 已上线 | main / 默认开 (?s3=0 关) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Trim 条带图集](tex.trim.md) `tex.trim` | 纹理图集 | v1 | main 已上线 | main / 默认开 (?trim=0 关) | — | —（14 槽运城做旧条带图集已合入 main） |
| [parkveg 共享树皮（c/n）](tex.veg_bark.md) `tex.veg_bark` | 纹理图集 | v1 | main 已上线 | main / 默认开 (?pveg=0 关) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [雨雪雾光晕 RGBA 精灵图集（AI）](tex.weather_vfx_ai.md) `tex.weather_vfx_ai` | 纹理图集 | v1 | main 已上线 | main / 默认开 (?yctex=0 关) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [10D 运城商圈办公盬街夜景 4x4 室内视差图集](tex.window_interior_10d_comm.md) `tex.window_interior_10d_comm` | 纹理图集 | v1 | main 已上线 | feat/city-phase2-night-commerce-skyline / ?iwin10d=0 关闭 | — | 按白昼反光效果评估是否联动日间图集 |
| [10D 运城昼间 4x4 室内视差窗景备份图集 (住宅+商圈)](tex.window_interior_10d_day.md) `tex.window_interior_10d_day` | 纹理图集 | v1 | main 已上线 | main / ?iwin10d=0 关闭 | — | 按白昼反光效果决定是否将 atlasesDay 联动进白天视差渲染通道 |
| [10D 运城住宅夜景 4x4 室内视差图集](tex.window_interior_10d_res.md) `tex.window_interior_10d_res` | 纹理图集 | v1 | main 已上线 | feat/city-phase2-night-commerce-skyline / ?iwin10d=0 关闭 | — | 按白昼反光效果评估是否联动日间图集 |
| [碱蓬(盐地碱蓬 红 / 碱蓬 绿, 盐湖盐生植物)](ve.jianpeng.md) `ve.jianpeng` | 草 | v1 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.jianpeng 点与 yctex AI 碱蓬卡 (?yctex=1&sl=1), 共享一个 saltmarsh 实例 (3 draws), 默认秋季; lab: saltmarshlab.html | 182 / 6 | 用户确认后: 盐湖落位 (卤水边红碱蓬带 / 堤埝内绿碱蓬斑块) 并接入地面 tint; Colab GPU 复核 |
| [芦苇(含芦花, 盐湖湿地芦苇荡)](ve.luwei.md) `ve.luwei` | 草 | v1 | main 已上线 | main / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.luwei 点与 yctex AI 芦苇卡, 共享 saltmarsh 实例, 默认秋季; lab: saltmarshlab.html | 76 / 6 | 用户确认后: 盐湖落位 (卤水边/畦沟/鸭子池芦苇带); Colab GPU 复核阴影与性能 |
| [麦冬(细叶麦冬, 树池/花坛边缘)](ve.maidong.md) `ve.maidong` | 草 | v1 | main 已上线 | main / veg-integrate: 默认开 (?veg2; ?gr5=0 关观景台花坛) — 观景台花坛边缘 + 替换 pv2 ve.maidong 点 (每点一小块簇); groundlab.html | 123534 / ? | 用户确认后: 城区树池/花坛边缘接入; 盐湖观景台镜头 |
| [草坪/麦冬](ve.turf.md) `ve.turf` | 草 | v6 | main 已上线 | main / veg-integrate: ?gr5 默认开 (?veg2; ?gr5=0 关) = 8–31 m 中环草丛 + 地面拉色 (gr5gp 默认 0.6) + 观景台麦冬; 城区 ?g4=1 草坪通道 (未在 GPU 上测) | 299280 / ? | 用户看对比图 (veg_kit4_groundpull.jpg) 后决定是否合并 ?gr5=1 / 拉色强度; 城区 GPU 验证 |
| [写实骨骼行人 长者](npc.rocketbox_elder.md) `npc.rocketbox_elder` | 行人 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 6842 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [写实骨骼行人 学生](npc.rocketbox_student.md) `npc.rocketbox_student` | 行人 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 8146 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [写实骨骼行人 青年女](npc.rocketbox_youth_female.md) `npc.rocketbox_youth_female` | 行人 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 8732 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [写实骨骼行人 青年男](npc.rocketbox_youth_male.md) `npc.rocketbox_youth_male` | 行人 | v1 | main 已上线 | feat/viaducts-and-10b-mobility / 默认开（?npc10b=0 回退） | 7440 / ? | 已合入 feat/viaducts-and-10b-mobility 主干级联审片并登记为 live_main |
| [人行道灰绿箱式变电站（10C自研MIT）](fu.s3mp_box_substation.md) `fu.s3mp_box_substation` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 72 / 72 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [共享电驴电子围栏停放框桩（10C自研MIT）](fu.s3mp_ebike_corral.md) `fu.s3mp_ebike_corral` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 508 / 508 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [城市公交电子站牌与模块化公厕微亭（10C自研MIT）](fu.s3mp_etransit_restroom.md) `fu.s3mp_etransit_restroom` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 96 / 96 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [市政红色地上消火栓（10C自研MIT）](fu.s3mp_fire_hydrant.md) `fu.s3mp_fire_hydrant` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 480 / 480 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [社区便民公告宣传栏（10C自研MIT）](fu.s3mp_notice_board.md) `fu.s3mp_notice_board` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 108 / 108 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [无商标社区智能快递柜（10C自研MIT）](fu.s3mp_parcel_locker.md) `fu.s3mp_parcel_locker` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 96 / 96 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [公园花岗岩石桌石凳组（10C自研MIT）](fu.s3mp_stone_table_set.md) `fu.s3mp_stone_table_set` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 500 / 500 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [盬街户外遮阳伞小摊位（10C自研MIT）](fu.s3mp_umbrella_stall.md) `fu.s3mp_umbrella_stall` | 街具 | v1 | main 已上线 | main / 默认开 (?s3mp=0 关; 需 ?s3=1) | 256 / 256 | 完成 RTX 2060 SUPER 实拍审片后待用户批复并入 main |
| [S3 校园/小区自研程序化 4×4 PBR 贴图集](tex.campus_pbr_atlas.md) `tex.campus_pbr_atlas` | 贴图图集 | v1 | main 已上线 | fix/completed-quality-pass-1217 / 默认开启（?s3tex=0 回退纯顶点色） | — | 2060S 同机位前后对比图审阅通过后随分支合入 main |
| [沥青路面材质](mat.asphalt.md) `mat.asphalt` | 道路 | v4 | main 已上线 | main / 默认开 (?rd5=0 关) | — | 默认开评估 (12-shot 无破坏 + 用户眼看) ; 封条 R5+ |
| [道路标线](mat.road_marks.md) `mat.road_marks` | 道路 | v2 | main 已上线 | main / 默认开 (?rd3=0 关) | — | road-3 亮度中性封条 |
| [运城 3D 高架桥与立交路灯系统](rd.viaducts_3d.md) `rd.viaducts_3d` | 道路 | v3 | main 已上线 | feat/city-phase2-night-commerce-skyline / 默认开（?via=0 回退） | 策略 分段程序化网格流式装配 + InstancedMesh 桥灯与光斑 | 2060S p2_02 实拍确认桥面光斑朝向正确且草坪零漏光 |
| [非机动车道](xs.bike.md) `xs.bike` | 道路断面 | v1 | main 已上线 | main / 默认开 (?xsec=0 关) | per_2m 2 | —（已合入 main 并通过单测） |
| [中心线/双黄线](xs.centre_line.md) `xs.centre_line` | 道路断面 | v1 | main 已上线 | main / 默认 | — | — |
| [建筑前区铺装](xs.forecourt.md) `xs.forecourt` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [路缘石](xs.kerb.md) `xs.kerb` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 6 | — |
| [机动车道](xs.lane.md) `xs.lane` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [中央分隔带(硬质)](xs.median.md) `xs.median` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [中央分车绿带](xs.median_green.md) `xs.median_green` | 道路断面 | v1 | main 已上线 | main / 默认开 (?xsec=0 关) | per_2m 2 | —（已合入 main 并通过单测） |
| [步行街整铺](xs.paving_ped.md) `xs.paving_ped` | 道路断面 | v1 | main 已上线 | main / 默认开 (?xsec=0 关) | per_2m 2 | —（已合入 main 并通过单测） |
| [两侧分车带(机非隔离带)](xs.side_sep.md) `xs.side_sep` | 道路断面 | v1 | main 已上线 | main / 默认开 (?xsec=0 关) | per_2m 2 | —（已合入 main 并通过单测） |
| [盲道](xs.tactile.md) `xs.tactile` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [树池](xs.tree_pit.md) `xs.tree_pit` | 道路断面 | v1 | main 已上线 | main / 默认 | 482 / 2 | — |
| [人行道(透水砖)](xs.walk.md) `xs.walk` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |

## 已撤出（22）

| 资产 | 类别 | 版本 | 日期 | 批准人 | 原因 |
|---|---|---|---|---|---|
| [Wave-2 救护车（CC0）](veh.w2_ambulance.md) `veh.w2_ambulance` | 公共载具 | v2 | 2026-12-16 | 用户 | Kenney 卡通低模急救车与写实 PBR 风格冲突，已从磁盘（app/public/models/m4/）与 glbkit.js 剔除，台账移入 withdrawn |
| [10C 国标地上式红色消火栓](fu.10c_fire_hydrant_cn.md) `fu.10c_fire_hydrant_cn` | 小摆件 | v2 | 2026-12-21 | 用户 | 已被主线实装资产 fu.s3mp_fire_hydrant 替代，避免重复记账（用户 2026-12-21 确认归档） |
| [10C 小区无商标智能快递柜](fu.10c_parcel_locker.md) `fu.10c_parcel_locker` | 小摆件 | v2 | 2026-12-21 | 用户 | 已被主线实装资产 fu.s3mp_parcel_locker 替代，避免重复记账（用户 2026-12-21 确认归档） |
| [10C 市政箱式变电站/配电箱](fu.10c_power_transformer.md) `fu.10c_power_transformer` | 小摆件 | v2 | 2026-12-21 | 用户 | 已被主线实装资产 fu.s3mp_box_substation 替代，避免重复记账（用户 2026-12-21 确认归档） |
| [10C 共享电驴/单车停车排架](fu.10c_shared_bike_dock.md) `fu.10c_shared_bike_dock` | 小摆件 | v2 | 2026-12-21 | 用户 | 已被主线实装资产 fu.s3mp_ebike_corral 替代，避免重复记账（用户 2026-12-21 确认归档） |
| [M4 轻量公交亭备选低模（CC0）](fu.bus_stop_cc0.md) `fu.bus_stop_cc0` | 小摆件 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 玩具风低模，与运城写实不符（stab-1 中本无 GLB 文件，只撤登记与引用） |
| [M4 充电站低模（CC0）](fu.charge_station.md) `fu.charge_station` | 小摆件 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 玩具风低模，与运城写实不符 |
| [Wave-2 公园长椅（CC0）](fu.w2_bench_painted.md) `fu.w2_bench_painted` | 小摆件 | v2 | 2026-12-13 | 用户 | Poly Haven 长椅像室内长凳，不像运城街道/公园长椅 |
| [Wave-2 消防栓（CC0）](fu.w2_hydrant.md) `fu.w2_hydrant` | 小摆件 | v2 | 2026-12-13 | 用户 | Poly Haven 美式消火栓，与国标 SS100 室外地上消火栓不符 |
| [M4 街边立体灌木丛低模（CC0）](ve.shrub_cc0.md) `ve.shrub_cc0` | 树木 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 玩具风低模，与运城写实不符 |
| [M4 公园乔木低模（CC0）](ve.tree_cc0.md) `ve.tree_cc0` | 树木 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 玩具风低模，与运城写实不符 |
| [Wave-3 公共图书馆（CC0）](bm.w3_biblioteca.md) `bm.w3_biblioteca` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 消防站（CC0）](bm.w3_bombeiros.md) `bm.w3_bombeiros` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 学校（CC0）](bm.w3_escola.md) `bm.w3_escola` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 医院（CC0）](bm.w3_hospital.md) `bm.w3_hospital` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 街角底商楼（CC0）](bm.w3_loja_esquina.md) `bm.w3_loja_esquina` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 生鲜超市（CC0）](bm.w3_mercado.md) `bm.w3_mercado` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 社区卫生站（CC0）](bm.w3_posto_saude.md) `bm.w3_posto_saude` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 市政办公楼（CC0）](bm.w3_prefeitura.md) `bm.w3_prefeitura` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 商业综合体副楼（CC0）](bm.w3_shopping.md) `bm.w3_shopping` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [Wave-3 大学楼（CC0）](bm.w3_universidade.md) `bm.w3_universidade` | 特色建筑 | v2 | 2026-12-13 | 用户 | kayquer kit-cidade 巴西低模玩具风（代码里放大 6.5–7 倍），与运城写实 1:1 不符 |
| [S3 共享 Trim（c/n/mr）](tex.s3_trim.md) `tex.s3_trim` | 纹理图集 | v2 | 2026-12-13 | 用户 | 来源不明（repack_s3_kit.py 不在仓库），疑似照片像素 |
