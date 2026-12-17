# 网上运城 · 可复用资产档案 (yanhu-asset/1)

更新: 2026-12-13 CST (modkit-withdraw-1) · 共 126 个资产 · main f887184

按类别: 小摆件 23 · 树木 23 · 建筑模块 17 · 纹理图集 16 · 道路断面 12 · 公共载具 10 · 特色建筑 9 · 地面 5 · 草 4 · 天空 2 · 道路 2 · 水 1 · 山 1 · 工具 1

按状态: main 已上线 54 · 仅分支 33 · main 上 flag 后（默认关） 29 · 缺口 9 · 研究/未过 1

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
| [裸土（规划地面）](mat.bare_soil.md) `mat.bare_soil` | 地面 | v2 | 仅分支 | city-ground-g4-r1 / 默认开（?g4=0 关；city/ 与 city_p/ 两套瓦片均以 CITY_G4=1 构建） | — | R2: 农田（FARM crop_strip 在三种材质里没有对应物）; 实拍照片复核颜色 |
| [城市铺装灰（规划地面）](mat.paving_grey.md) `mat.paving_grey` | 地面 | v2 | 仅分支 | city-ground-g4-r1 / 默认开（?g4=0 关；city/ 与 city_p/ 两套瓦片均以 CITY_G4=1 构建） | — | R2: 道路/地块边界裁切（步行道/路缘带）; 实拍照片复核颜色; 评估默认开 |
| [草地底色（规划地面）](mat.turf.md) `mat.turf` | 地面 | v1 | 仅分支 | city-ground-g4-1 / 默认开（?g4=0 关；city/ 与 city_p/ 两套瓦片均以 CITY_G4=1 构建） | — | R1: 与 ve.turf 草叶衔接; 实拍照片复核颜色 |
| [天空穹顶/大气](env.sky.md) `env.sky` | 天空 | v2 | 仅分支 | sky-1e / ?sky2=1&s2apfix=1 (+s2aodv=1, s2ag=0) | — | F1 s2apfix gate |
| [S3 电动车棚](bm.s3_ebike_shed.md) `bm.s3_ebike_shed` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 932 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [S3 小区大门](bm.s3_estate_gate.md) `bm.s3_estate_gate` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 856 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [S3 小区围墙 4 m 段](bm.s3_estate_wall_4m.md) `bm.s3_estate_wall_4m` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 672 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [S3 公园亭廊组](bm.s3_park_pavilion_set.md) `bm.s3_park_pavilion_set` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 1704 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [S3 校门与门前广场](bm.s3_school_gate_court.md) `bm.s3_school_gate_court` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 732 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [S3 单元门雨棚](bm.s3_unit_canopy.md) `bm.s3_unit_canopy` | 建筑模块 | v2 | 仅分支 | modkit-withdraw-1 / ?s3=1 (默认关, stab-1) | 724 / ? | 合入 stab-1 后再定 S3 材质方案（用户审片前保持 ?s3=1 默认关） |
| [白蜡](ve.baila.md) `ve.baila` | 树木 | v2 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.baila 槽 (公园组团) 与 cityassembler 白蜡行道树; lab: specieslab.html?sp=baila&ft=1 | ? / 6 | 用户确认后接入魏风街等路段或 pv2 槽位 (flag) |
| [垂柳 (Salix babylonica, 水岸/公园, 旧行道树)](ve.chuiliu.md) `ve.chuiliu` | 树木 | v2 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.chuiliu 槽 (公园 + 盐湖东岸 ≤12, mature, 近景 ≤38 m); lab: trees6lab.html?sp=chuiliu | 14444 / 6 | 用户审片后: 接入禹都湖/涑水河岸 (flag); 秋季替身复测; 补 L1 中景 |
| [法桐/悬铃木 (二球悬铃木 行道树)](ve.fatong.md) `ve.fatong` | 树木 | v2 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2, ?veg2=0 关) — 替换 pv2 ve.fatong 槽 (钟楼广场锚点, mature, 近景 ≤38 m + 替身) 与 cityassembler 法桐行道树 (?m3all=1, young, 每格 1 draw 替身 + 全局近景池); lab: specieslab.html?sp=fatong | 12984 / 6 | 用户审片后: 选定路段 (河东街) 接入 ftree2 池 (flag); 补 L1 中景 (少而大的卡) 与冬季裸枝季相 |
| [国槐(行道树)](ve.guohuai.md) `ve.guohuai` | 树木 | v3 | 仅分支 | det-tree-1 / ?tree2=1 (&lookdev=tree&ldcam=2m|15m|80m|back) | 672 / ? | R3b: 叶卡 alphaTest/A2C + 密度 ×2–3 (≤300 叶 tris) + 冠幅收至 ≤3.2 m → 重拍 4 镜头; 骨架 R2 可采纳 |
| [大叶女贞(常绿乔木)](ve.nvzhen_tree.md) `ve.nvzhen_tree` | 树木 | v2 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.nvzhen_tree 槽与 cityassembler 女贞行道树; lab: specieslab.html?sp=nvzhen&ft=1 | ? / 6 | 用户确认后接入魏风街等路段或 pv2 槽位 (flag) |
| [造型球(红叶石楠球/金叶女贞球/大叶黄杨毛球)](ve.topiary_ball.md) `ve.topiary_ball` | 树木 | v2 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.hongye_shinan / ve.jinsen_nvzhen 单丛 (钟楼花盆 + 公园): 红叶石楠球 / 金叶女贞球, 实例化 (每种 3 draws); ?v2topi=1 = v1 暗色 (aba1a94); ?veg2=0 = 备份; lab: topiarylab.html | 2388 / 224 | 用户确认后合批并接入公园/路口节点 (flag) |
| [通用近景真树+远景替身套件](ve.tree_kit.md) `ve.tree_kit` | 树木 | v1 | 仅分支 | veg-integrate / veg-integrate: ?slimp / ?ftree2 默认开 (?veg2; =0 关) — 盐湖大道 4 排国槐替身 + 城区瓦片国槐近景池/替身; 另给 pv2 国槐 glb 套替身 (公园/城区) | ? / 6 | 用户确认后: 套到法桐/其它树种; GPU 实景复核 |
| [雪松 (Cedrus deodara, 广场/机关前庭/陵园常绿)](ve.xuesong.md) `ve.xuesong` | 树木 | v3 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.xuesong 槽 (公园组团, mature, 近景 ≤38 m); ?v2cedar=1 = v2 灰蓝绿 (aba1a94); ?veg2=0 = 备份; lab: trees6lab.html?sp=xuesong | 11614 / 6 | 用户审片后: 接入烈士陵园/机关前庭 (flag); 如需更修长的喜马拉雅雪松感可再减层宽/增层数; 补 L1 中景 |
| [银杏 (Ginkgo biloba, 行道树/公园, 实生雄株)](ve.yinxing.md) `ve.yinxing` | 树木 | v1 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.yinxing 槽 (公园组团, mature, 近景 ≤38 m); lab: trees6lab.html?sp=yinxing | 11516 / 6 | 用户审片后: 选定场景 (雪松→烈士陵园/机关前庭, 垂柳→禹都湖/涑水河岸, 银杏→西高速口/人民北路) 接入池 (flag); 补 L1 中景与更好的远景替身 |
| [运城盐湖国际机场航站楼（可步入出发大厅）](lm.airport.md) `lm.airport` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 26308 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城博物馆（可步入室内外一体）](lm.museum.md) `lm.museum` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 56392 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [南风广场主雕塑](lm.nanfeng.md) `lm.nanfeng` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 5396 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城北站（可步入室内外一体）](lm.north_station.md) `lm.north_station` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 43664 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城站 + 站前关公雕塑广场（可步入候车室）](lm.station.md) `lm.station` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 30718 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [运城万达广场（可步入三层商业综合体）](lm.wanda.md) `lm.wanda` | 特色建筑 | v1 | 仅分支 | city-landmarks-glb-1209 / ?lm6=1（非 shot URL 默认开; ?lm6=0 关; ?spot= / ?lmcam= 只载单座） | 30878 / ? | 跑渲染门禁后合 main; 把 .blend 源文件入库或记录其归属 |
| [碱蓬(盐地碱蓬 红 / 碱蓬 绿, 盐湖盐生植物)](ve.jianpeng.md) `ve.jianpeng` | 草 | v1 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.jianpeng 点与 yctex AI 碱蓬卡 (?yctex=1&sl=1), 共享一个 saltmarsh 实例 (3 draws), 默认秋季; lab: saltmarshlab.html | 182 / 6 | 用户确认后: 盐湖落位 (卤水边红碱蓬带 / 堤埝内绿碱蓬斑块) 并接入地面 tint; Colab GPU 复核 |
| [芦苇(含芦花, 盐湖湿地芦苇荡)](ve.luwei.md) `ve.luwei` | 草 | v1 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2) — 替换 pv2 ve.luwei 点与 yctex AI 芦苇卡, 共享 saltmarsh 实例, 默认秋季; lab: saltmarshlab.html | 76 / 6 | 用户确认后: 盐湖落位 (卤水边/畦沟/鸭子池芦苇带); Colab GPU 复核阴影与性能 |
| [麦冬(细叶麦冬, 树池/花坛边缘)](ve.maidong.md) `ve.maidong` | 草 | v1 | 仅分支 | veg-integrate / veg-integrate: 默认开 (?veg2; ?gr5=0 关观景台花坛) — 观景台花坛边缘 + 替换 pv2 ve.maidong 点 (每点一小块簇); groundlab.html | 123534 / ? | 用户确认后: 城区树池/花坛边缘接入; 盐湖观景台镜头 |
| [草坪/麦冬](ve.turf.md) `ve.turf` | 草 | v6 | 仅分支 | veg-integrate / veg-integrate: ?gr5 默认开 (?veg2; ?gr5=0 关) = 8–31 m 中环草丛 + 地面拉色 (gr5gp 默认 0.6) + 观景台麦冬; 城区 ?g4=1 草坪通道 (未在 GPU 上测) | 299280 / ? | 用户看对比图 (veg_kit4_groundpull.jpg) 后决定是否合并 ?gr5=1 / 拉色强度; 城区 GPU 验证 |
| [中条山远山](env.mtn.md) `env.mtn` | 山 | v2 | 研究/未过 | terrain-2 / ?tr2=1 (implies ?tr1=1) | — | det-mtn M0–M5 待批 |
| [运城公交 大运纯电动城市客车](veh.bus.md) `veh.bus` | 公共载具 | v2 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 12000 / ? | 合并 main 并接入1路/6路沿线停靠载客 |
| [运城出租 比亚迪秦EV / 吉利帝豪EV](veh.taxi.md) `veh.taxi` | 公共载具 | v2 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 10000 / ? | 合并 main 并接入招手打车/巡游路线 |
| [Wave-2 救护车（CC0）](veh.w2_ambulance.md) `veh.w2_ambulance` | 公共载具 | v1 | main 上 flag 后（默认关） | main / 无（代码未引用） (默认关, stab-1) | 2804 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [N0 G4 地面权重图](tex.n0_g4.md) `tex.n0_g4` | 地面 | v1 | main 上 flag 后（默认关） | main / ?g4n0=1 (默认关, stab-1) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [分类垃圾桶](fu.bin.md) `fu.bin` | 小摆件 | v3 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 200 / 12 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [公交站亭](fu.bus_stop.md) `fu.bus_stop` | 小摆件 | v3 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 1200 / 40 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [庭院/步行街灯](fu.lamp_garden.md) `fu.lamp_garden` | 小摆件 | v3 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 300 / 24 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [门架标志](fu.sign_gantry.md) `fu.sign_gantry` | 小摆件 | v3 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 400 / 40 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [人行信号灯](fu.signal_ped.md) `fu.signal_ped` | 小摆件 | v3 | main 上 flag 后（默认关） | main / ?sl=1&bgrade=1 (默认关, stab-1) | 80 / 16 | 补作者与贴图来源；用户审片后再决定是否默认开 |
| [Wave-2 室外空调外机（CC0）](fu.w2_aircon_exterior.md) `fu.w2_aircon_exterior` | 小摆件 | v1 | main 上 flag 后（默认关） | main / ?glbkit=1 (默认关, stab-1) | 1993 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 混凝土防撞墩（CC0）](fu.w2_barrier_concrete.md) `fu.w2_barrier_concrete` | 小摆件 | v1 | main 上 flag 后（默认关） | main / ?glbkit=1 (默认关, stab-1) | 1998 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 交通锥（CC0）](fu.w2_construction_cone.md) `fu.w2_construction_cone` | 小摆件 | v1 | main 上 flag 后（默认关） | main / ?glbkit=1 (默认关, stab-1) | 66 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [Wave-2 安防泛光灯（CC0）](fu.w2_floodlight_security.md) `fu.w2_floodlight_security` | 小摆件 | v1 | main 上 flag 后（默认关） | main / ?glbkit=1 (默认关, stab-1) | 741 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 白蜡](ve.pv2_baila.md) `ve.pv2_baila` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 垂柳](ve.pv2_chuiliu.md) `ve.pv2_chuiliu` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 法桐](ve.pv2_fatong.md) `ve.pv2_fatong` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 2284 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 国槐](ve.pv2_guohuai.md) `ve.pv2_guohuai` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 红叶石楠](ve.pv2_hongye_shinan.md) `ve.pv2_hongye_shinan` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 352 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 碱蓬](ve.pv2_jianpeng.md) `ve.pv2_jianpeng` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 192 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 金森女贞](ve.pv2_jinsen_nvzhen.md) `ve.pv2_jinsen_nvzhen` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 352 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 芦苇](ve.pv2_luwei.md) `ve.pv2_luwei` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 160 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 麦冬](ve.pv2_maidong.md) `ve.pv2_maidong` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 192 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 大叶女贞](ve.pv2_nvzhen_tree.md) `ve.pv2_nvzhen_tree` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 1930 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 雪松](ve.pv2_xuesong.md) `ve.pv2_xuesong` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 3920 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg v2 银杏](ve.pv2_yinxing.md) `ve.pv2_yinxing` | 树木 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | 1594 / ? | 用户审片/渲染门禁通过后再决定是否默认开 |
| [运城路面贴花 RGBA 图集（AI）](tex.ground_decals_ai.md) `tex.ground_decals_ai` | 纹理图集 | v1 | main 上 flag 后（默认关） | main / ?yctex=1 (默认关, stab-1) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [街道做旧 Trim Sheet（webp）](tex.kit_trim_v1.md) `tex.kit_trim_v1` | 纹理图集 | v1 | main 上 flag 后（默认关） | main / ?s3=1（s3campus 引用） (默认关, stab-1) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [parkveg 共享树皮（c/n）](tex.veg_bark.md) `tex.veg_bark` | 纹理图集 | v1 | main 上 flag 后（默认关） | main / ?pveg=1 (默认关, stab-1) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [雨雪雾光晕 RGBA 精灵图集（AI）](tex.weather_vfx_ai.md) `tex.weather_vfx_ai` | 纹理图集 | v1 | main 上 flag 后（默认关） | main / ?yctex=1 (默认关, stab-1) | — | 用户审片/渲染门禁通过后再决定是否默认开 |
| [共享电动车 小蓝 (小彬/唐·大唐)](veh.ebike.md) `veh.ebike` | 公共载具 | v1 | main 已上线 | main / ?veh=1 (默认关) | 668 / ? | I2 骑行/解锁 (解锁卡、头盔、P点还车); v2 真实小蓝网格 (保留 presets.js 尺寸 + seat_/entry_ empties) |
| [盐滩/堤坝地面](env.saltflat.md) `env.saltflat` | 地面 | v1 | main 已上线 | main / 默认 | — | — |
| [积云](env.clouds.md) `env.clouds` | 天空 | v1 | main 已上线 | main / 默认 | — | — |
| [石墩/阻车桩](fu.bollard.md) `fu.bollard` | 小摆件 | v4 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) | 150 / 16 | 已合 main (?propd=1 默认关); 夜景反光带待入镜验证 |
| [小区围墙栅栏](fu.fence_xiaoqu.md) `fu.fence_xiaoqu` | 小摆件 | v1 | main 已上线 | main / 默认 | 348 / 24 | — |
| [单挑路灯](fu.lamp_cobra.md) `fu.lamp_cobra` | 小摆件 | v4 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) | 880 / 40 | 已合 main (?propd=1 默认关); 闪烁需动图确认; 默认开待用户裁定 |
| [双挑路灯(中央分隔带)](fu.lamp_double.md) `fu.lamp_double` | 小摆件 | v2 | main 已上线 | kit-2 / ?kitv=2 (默认关; merge-train-8) | 892 / 52 | — |
| [宫灯杆](fu.lamp_lantern.md) `fu.lamp_lantern` | 小摆件 | v1 | main 已上线 | main / 默认 | 508 / 60 | — |
| [井盖/雨水箅](fu.manhole.md) `fu.manhole` | 小摆件 | v1 | main 已上线 | main / 默认 | 2 / 2 | — |
| [花箱](fu.planter.md) `fu.planter` | 小摆件 | v1 | main 已上线 | main / 默认 | 60 / 12 | — |
| [市政隔离护栏](fu.rail_median.md) `fu.rail_median` | 小摆件 | v1 | main 已上线 | main / 默认 | 584 / 36 | det-prop R3 减面 |
| [人行道护栏](fu.rail_ped.md) `fu.rail_ped` | 小摆件 | v4 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) (+?kitv=2 for kit 布置) | 216 / 24 | 已合 main (?kitv=2 下 bar 0.13; ?propd=1 默认关); 110 mm 净距近景待验 |
| [悬臂指路标志](fu.sign_F.md) `fu.sign_F` | 小摆件 | v1 | main 已上线 | main / 默认 | 140 / 26 | — |
| [单柱标志](fu.sign_post.md) `fu.sign_post` | 小摆件 | v1 | main 已上线 | main / 默认 | 136 / 40 | — |
| [悬臂信号灯](fu.signal_cantilever.md) `fu.signal_cantilever` | 小摆件 | v1 | main 已上线 | main / 默认 | 100 / 24 | — |
| [波形梁护栏](fu.wbeam.md) `fu.wbeam` | 小摆件 | v1 | main 已上线 | main / 默认 | 152 / 24 | — |
| [街具磨损材质(着色器)](mat.propwear.md) `mat.propwear` | 小摆件 | v2 | main 已上线 | det-prop-1 / ?propd=1 (默认关; merge-train-8) | 0 / 0 | 已合 main (?propd=1 默认关); 时间稳定性(动图)待验 |
| [建筑 lookdev 台](tool.lookdev.bldg.md) `tool.lookdev.bldg` | 工具 | v1 | main 已上线 | det-bldg-1 / &bcam=2m|15m|80m|night (shots lookdev_bldg_*) | 0 / 0 | — |
| [空调外机](bm.ac_unit.md) `bm.ac_unit` | 建筑模块 | v1.1 | main 已上线 | main / 默认 | 12 / 0 | det-bldg-1 R3: 1P 0.78×0.54×0.26 / 2P 0.90×0.68×0.34 + 2 托架 + 前脸着色, ≤60 tris, draw +0 |
| [封闭阳台开间](bm.bay_balcony.md) `bm.bay_balcony` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [老式红砖/青砖低层](bm.bay_low_brick.md) `bm.bay_low_brick` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [板楼标准开间](bm.bay_slab.md) `bm.bay_slab` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / ?bldg2=1 (默认关; R3 &bage=1, R4 &bage=2; merge-train-7); R5 & bage=3 (58c0301, main) | 0 / 0 | R3 lookdev 目检 → 与 R2 一起合 main (默认关); 之后阳台/防盗网 |
| [2000s 白瓷砖住宅](bm.bay_tile_white.md) `bm.bay_tile_white` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / ?bldg2=1 (默认关; R3 &bage=1, R4 &bage=2; merge-train-7); R5 & bage=3 (58c0301, main) | 0 / 0 | R2 lookdev 目检 → 合 main |
| [防盗窗](bm.burglar_bar.md) `bm.burglar_bar` | 建筑模块 | v1.1 | main 已上线 | main / 默认 | 0 / 0 | det-bldg-1 R2: round(W/0.11) 栏 Ø20 + 阴影副本; 背街/老楼 0.15 m 笼 InstancedMesh ≤300 tris/窗, +1 draw |
| [立面杂物(落水管/招牌/雨棚/电线)](bm.clutter.md) `bm.clutter` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [楼层带/滴水](bm.floor_band.md) `bm.floor_band` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [屋顶部件](bm.roof_kit.md) `bm.roof_kit` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [底商门头](bm.shop_bay.md) `bm.shop_bay` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [绿篱(红叶石楠/金森女贞)](ve.hedge.md) `ve.hedge` | 树木 | v1 | main 已上线 | main / 默认 | per_m 40 | — |
| [远景低模树](ve.lowpoly_far.md) `ve.lowpoly_far` | 树木 | v1 | main 已上线 | main / 默认 | 30 / ? | — |
| [盐湖卤水水面](env.brine.md) `env.brine` | 水 | v3 | main 已上线 | main / 默认开 (defaults-on-1); ?wat2=0 = 旧外观; &swl= 岸线水位偏移 | 新增 0 (仅着色器) | det-water-1 R2+: W3 镜像 mip 模糊 / W2 Toksvig σ² (待 sky-1); 岸线 SDF → 弯月面 |
| [解州关帝庙建筑群](lm.xiezhou.md) `lm.xiezhou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
| [钟楼 (程序生成楼阁)](lm.zhonglou.md) `lm.zhonglou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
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
| [街道材质图集](tex.kit.md) `tex.kit` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [沥青路面材质](mat.asphalt.md) `mat.asphalt` | 道路 | v4 | main 已上线 | main / ?rd5=1 (默认关; &rd5t=iq 手机 2-tap) | — | 默认开评估 (12-shot 无破坏 + 用户眼看) ; 封条 R5+ |
| [道路标线](mat.road_marks.md) `mat.road_marks` | 道路 | v2 | main 已上线 | main / ?rd3=1 (默认关) | — | road-3 亮度中性封条 |
| [中心线/双黄线](xs.centre_line.md) `xs.centre_line` | 道路断面 | v1 | main 已上线 | main / 默认 | — | — |
| [建筑前区铺装](xs.forecourt.md) `xs.forecourt` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [路缘石](xs.kerb.md) `xs.kerb` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 6 | — |
| [机动车道](xs.lane.md) `xs.lane` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [中央分隔带(硬质)](xs.median.md) `xs.median` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [盲道](xs.tactile.md) `xs.tactile` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [树池](xs.tree_pit.md) `xs.tree_pit` | 道路断面 | v1 | main 已上线 | main / 默认 | 482 / 2 | — |
| [人行道(透水砖)](xs.walk.md) `xs.walk` | 道路断面 | v1 | main 已上线 | main / 默认 | per_2m 2 | — |
| [运城公交 大运纯电客车(上一版PBR外观)](veh.bus_pbr_v1.md) `veh.bus_pbr_v1` | 公共载具 | v2 | 缺口 | stab-1 / —（文件已撤出） | 45000 / ? | 用自研（Blender 程序化或 CC0）版本重做后再登记 |
| [运城出租 比亚迪秦EV(上一版PBR外观)](veh.taxi_pbr_v1.md) `veh.taxi_pbr_v1` | 公共载具 | v2 | 缺口 | stab-1 / —（文件已撤出） | 38000 / ? | 用自研（Blender 程序化或 CC0）版本重做后再登记 |
| [墙段转角规则](bm.corner_run.md) `bm.corner_run` | 建筑模块 | v1 | 缺口 | — / 默认 | — | kit-2 后续轮 |
| [运城鼓楼](lm.gulou.md) `lm.gulou` | 特色建筑 | v2 | 缺口 | stab-1 / —（文件已撤出） | — | 用自研（Blender 程序化或 CC0）版本重做后再登记 |
| [Trim 条带图集](tex.trim.md) `tex.trim` | 纹理图集 | v0 | 缺口 | — / 默认 | — | kit-3 trim.py |
| [非机动车道](xs.bike.md) `xs.bike` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [中央分车绿带](xs.median_green.md) `xs.median_green` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [步行街整铺](xs.paving_ped.md) `xs.paving_ped` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [两侧分车带(机非隔离带)](xs.side_sep.md) `xs.side_sep` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |

## 已撤出（17）

| 资产 | 类别 | 版本 | 日期 | 批准人 | 原因 |
|---|---|---|---|---|---|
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
