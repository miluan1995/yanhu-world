# 网上运城 · 可复用资产档案 (yanhu-asset/1)

更新: 2026-12-08 18:05 CST · 共 70 个资产 · main f887184

按类别: 小摆件 19 · 道路断面 12 · 建筑模块 11 · 树木 6 · 地面 4 · 纹理图集 4 · 特色建筑 3 · 公共载具 3 · 天空 2 · 道路 2 · 草 1 · 水 1 · 山 1 · 工具 1

按状态: main 已上线 48 · 缺口 13 · 仅分支 5 · 研究/未过 4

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
| [裸土（规划地面）](mat.bare_soil.md) `mat.bare_soil` | 地面 | v1 | 仅分支 | city-ground-g4-1 / ?plan=1&g4=1（默认关；需 CITY_PLAN=1 CITY_G4=1 先构建 app/public/data/city_p/） | — | R1: 村庄/工业/农田地面; 实拍照片复核颜色; OPEN 口径待用户确认 |
| [城市铺装灰（规划地面）](mat.paving_grey.md) `mat.paving_grey` | 地面 | v1 | 仅分支 | city-ground-g4-1 / ?plan=1&g4=1（默认关；需 CITY_PLAN=1 CITY_G4=1 先构建 app/public/data/city_p/） | — | R1: 道路/地块边界裁切; 实拍照片复核颜色; 评估默认开 |
| [草地底色（规划地面）](mat.turf.md) `mat.turf` | 地面 | v1 | 仅分支 | city-ground-g4-1 / ?plan=1&g4=1（默认关；需 CITY_PLAN=1 CITY_G4=1 先构建 app/public/data/city_p/） | — | R1: 与 ve.turf 草叶衔接; 实拍照片复核颜色; RES→草地口径待用户确认 |
| [天空穹顶/大气](env.sky.md) `env.sky` | 天空 | v2 | 仅分支 | sky-1e / ?sky2=1&s2apfix=1 (+s2aodv=1, s2ag=0) | — | F1 s2apfix gate |
| [国槐(行道树)](ve.guohuai.md) `ve.guohuai` | 树木 | v3 | 仅分支 | det-tree-1 / ?tree2=1 (&lookdev=tree&ldcam=2m|15m|80m|back) | 672 / ? | R3b: 叶卡 alphaTest/A2C + 密度 ×2–3 (≤300 叶 tris) + 冠幅收至 ≤3.2 m → 重拍 4 镜头; 骨架 R2 可采纳 |
| [运城公交 大运纯电动城市客车](veh.bus.md) `veh.bus` | 公共载具 | v0 | 研究/未过 | det-veh-1 / ?veh=1 | 12000 / ? | I6 坐公交; 建模 |
| [运城出租 比亚迪秦EV / 吉利帝豪EV](veh.taxi.md) `veh.taxi` | 公共载具 | v0 | 研究/未过 | det-veh-1 / ?veh=1 | 10000 / ? | I4 打车; I5 开出租; 建模 |
| [中条山远山](env.mtn.md) `env.mtn` | 山 | v2 | 研究/未过 | terrain-2 / ?tr2=1 (implies ?tr1=1) | — | det-mtn M0–M5 待批 |
| [运城鼓楼](lm.gulou.md) `lm.gulou` | 特色建筑 | v0 | 研究/未过 | lm-1 / — | — | 照片核对 → lm-2 构建 |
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
| [板楼标准开间](bm.bay_slab.md) `bm.bay_slab` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / ?bldg2=1 (默认关; R3 &bage=1, R4 &bage=2; merge-train-7) | 0 / 0 | R3 lookdev 目检 → 与 R2 一起合 main (默认关); 之后阳台/防盗网 |
| [2000s 白瓷砖住宅](bm.bay_tile_white.md) `bm.bay_tile_white` | 建筑模块 | v5 | main 已上线 | det-bldg-1 / ?bldg2=1 (默认关; R3 &bage=1, R4 &bage=2; merge-train-7) | 0 / 0 | R2 lookdev 目检 → 合 main |
| [防盗窗](bm.burglar_bar.md) `bm.burglar_bar` | 建筑模块 | v1.1 | main 已上线 | main / 默认 | 0 / 0 | det-bldg-1 R2: round(W/0.11) 栏 Ø20 + 阴影副本; 背街/老楼 0.15 m 笼 InstancedMesh ≤300 tris/窗, +1 draw |
| [立面杂物(落水管/招牌/雨棚/电线)](bm.clutter.md) `bm.clutter` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [楼层带/滴水](bm.floor_band.md) `bm.floor_band` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [屋顶部件](bm.roof_kit.md) `bm.roof_kit` | 建筑模块 | v1 | main 已上线 | main / 默认 | — | — |
| [底商门头](bm.shop_bay.md) `bm.shop_bay` | 建筑模块 | v1 | main 已上线 | main / 默认 | per_bay 0 | — |
| [法桐/悬铃木](ve.fatong.md) `ve.fatong` | 树木 | v1 | main 已上线 | main / 默认 | 900 / 40 | — |
| [绿篱(红叶石楠/金森女贞)](ve.hedge.md) `ve.hedge` | 树木 | v1 | main 已上线 | main / 默认 | per_m 40 | — |
| [远景低模树](ve.lowpoly_far.md) `ve.lowpoly_far` | 树木 | v1 | main 已上线 | main / 默认 | 30 / ? | — |
| [盐湖卤水水面](env.brine.md) `env.brine` | 水 | v3 | main 已上线 | main / 默认开 (defaults-on-1); ?wat2=0 = 旧外观; &swl= 岸线水位偏移 | 新增 0 (仅着色器) | det-water-1 R2+: W3 镜像 mip 模糊 / W2 Toksvig σ² (待 sky-1); 岸线 SDF → 弯月面 |
| [解州关帝庙建筑群](lm.xiezhou.md) `lm.xiezhou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
| [钟楼 (程序生成楼阁)](lm.zhonglou.md) `lm.zhonglou` | 特色建筑 | v1 | main 已上线 | main / 默认 | — | — |
| [污渍/井盖贴花](tex.decals.md) `tex.decals` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [立面材质图集](tex.fac.md) `tex.fac` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [街道材质图集](tex.kit.md) `tex.kit` | 纹理图集 | v1 | main 已上线 | main / 默认 | — | — |
| [草坪/麦冬](ve.turf.md) `ve.turf` | 草 | v5 | main 已上线 | main / 默认开 (defaults-on-1: R0 带亮度 + R1b 成簇草丛, 含 grass-2 视高草); 关闭 &gr4b=0 (或 ?gr4=0 / ?gr2=0) = 旧默认; ?gr4=1&gr4b=0 = 仅 R0; 旋钮 gr4ts/gr4tp/gr4br/gr4bt/gr4bl | 299280 / ? | 干草丛概率 under gr4b; 7.8 m 环外无草 |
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
| [分类垃圾桶](fu.bin.md) `fu.bin` | 小摆件 | v1 | 缺口 | — / 默认 | 200 / 12 | kit-2 后续轮 |
| [公交站亭](fu.bus_stop.md) `fu.bus_stop` | 小摆件 | v1 | 缺口 | — / 默认 | 1200 / 40 | kit-2 后续轮 |
| [庭院/步行街灯](fu.lamp_garden.md) `fu.lamp_garden` | 小摆件 | v1 | 缺口 | — / 默认 | 300 / 24 | kit-2 后续轮 |
| [门架标志](fu.sign_gantry.md) `fu.sign_gantry` | 小摆件 | v1 | 缺口 | — / 默认 | 400 / 40 | kit-2 后续轮 |
| [人行信号灯](fu.signal_ped.md) `fu.signal_ped` | 小摆件 | v1 | 缺口 | — / 默认 | 80 / 16 | kit-2 后续轮 |
| [墙段转角规则](bm.corner_run.md) `bm.corner_run` | 建筑模块 | v1 | 缺口 | — / 默认 | — | kit-2 后续轮 |
| [白蜡](ve.baila.md) `ve.baila` | 树木 | v1 | 缺口 | — / 默认 | 350 / 24 | kit-2 后续轮 |
| [大叶女贞(常绿乔木)](ve.nvzhen_tree.md) `ve.nvzhen_tree` | 树木 | v1 | 缺口 | — / 默认 | 350 / 24 | kit-2 后续轮 |
| [Trim 条带图集](tex.trim.md) `tex.trim` | 纹理图集 | v0 | 缺口 | — / 默认 | — | kit-3 trim.py |
| [非机动车道](xs.bike.md) `xs.bike` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [中央分车绿带](xs.median_green.md) `xs.median_green` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [步行街整铺](xs.paving_ped.md) `xs.paving_ped` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
| [两侧分车带(机非隔离带)](xs.side_sep.md) `xs.side_sep` | 道路断面 | v1 | 缺口 | — / 默认 | per_2m 2 | kit-2 后续轮 |
