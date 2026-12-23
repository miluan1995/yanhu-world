# 特殊建筑现实身份审计（当前主线基线）

更新时间：2026-12-11  
基线：`main @ ac34bb6a872c01488afbeb61c43164b78dd27690`

本目录用于收集、复核建筑现实身份和 OSM 几何证据。**所有工具均为只读审计，不自动修改建筑类别、footprint、楼层高度、立面或 GLB。**

## 当前数据基线

- `app/public/data/buildings.json` SHA：`914beb0be1b2a0d5ed6093e57770b52057b6b44a`
- `app/public/data/facades.json` SHA：`3d6b3894d5771c8c26c177afcd4813ef51e2600f`
- `special_buildings_69.csv` 含 69 条建筑记录；本次逐项与当前 main 的 buildings.json 对照，69/69 ID 存在，69/69 index 完全一致。
- `industrial_identity_review.csv` 含 24 个工业原型建筑的证据摘要。
- CSV 中的 `current_class` 是待审计模型当前分类，不等于已证实的现实用途。

## 重点建筑结论

### B02293 — 原盐化四厂工业遗产地块候选，具体结构未知

- 项目局部中心：`(1634.51, 18.32)` m；WGS84 约 `111.008918E, 35.015125N`。
- footprint 面积 4,220.23 m²；模型高度 10.4 m。
- OSM `node/13476366218`“四厂”距 footprint 约 8.5 m，但不相交。它是场地背景线索，不是单体身份匹配。
- 公开材料把元明粉分公司与老盐化四厂联系起来；2026 政府资产接收方案另列盐化四厂、盐化铁路。它们支持工业遗产场地候选判断，不证明目标 footprint 是溶化车间、货运站台、仓库或脱硫塔。
- main 的规划数据将该点落入 `Z0065 / lu=VIL`，且属性为估算分区；它不是地籍宗地界线。
- 处理：保留“原盐化四厂工业遗产地块候选”，不指定具体楼栋身份，不改分类或几何。

### B05534 — 南风广场 OSM 几何冲突

- 项目局部中心：`(582.37, -1456.67)` m；WGS84 约 `110.997378E, 35.028420N`。
- footprint 面积 5,227.44 m²。
- OSM `way/255803272`“南风广场”有效 Polygon 完全覆盖 footprint：相交 5,227.44 m²，占建筑 footprint 100%；占 OSM 面积约 4.7391%。
- 这是严重的边界/几何冲突，不是“该建筑就是广场”的证明。
- 处理：保留冲突标记；不据此改成公园、广场或其他用途。

### B06475 — 红旗街电脑城边缘弱重叠，身份未解决

- footprint 面积 3,683.68 m²；模型高度 10.8 m。
- OSM `way/376498939`“电脑城”相交 393.58 m²，占 footprint 10.6843%，属于边缘弱重叠。
- OSM `way/473467133`“公园道壹号”住宅面域相交 1,775.21 m²，占 footprint 48.1914%；相交不等于小区产权归属。
- Wayback 2024-08-15 是影像发布版本；匹配到的源影像实际拍摄日期为 2024-04-09。影像有助于辨认轮廓和邻接关系，不能单独确认楼栋法定名称或用途。
- 处理：维持“身份未解决/当前工业分类未核实”，不赋予电脑城或公园道壹号身份。

## 铁路与四厂资产编号：禁止混用

- 房产证 `11216554`：铁路运输处（日化销售部），2021 资料记载面积 5,535.94 m²。
- 房产证 `11216556`：元明粉分公司四厂，2019 资料记载登记面积 13,714.84 m²。
- 两证主体/资产范围不同，不能互相替代。
- 铁路运输处土地 `00382 / 00383 / 00384` 与四厂北/南区土地 `00375 / 00376` 是不同组宗地。
- `00382` 与 `00384` 的四至描述均邻铁路，可形成区域约束，但缺少宗地图和界址点，不能直接画铁路中心线。
- 盐化铁路专线主线、四厂内部货运站台、铁路运输处站房及杜家坡铁路邻接宗地是不同资产对象。

## 重点建筑身份证据登记表

新增 `tools/facades/building_identity_evidence_register.csv`，按“一个建筑—多条证据”登记 B02293、B05534、B06475 的证据来源、日期、可支持结论、不可支持结论、空间关系、置信度和下一步取证项。该表是证据索引，不是身份认定结果：

- B02293：四厂 OSM 节点仅为邻近线索；房产证/资产接收资料目前只支持场地级结论，缺少宗地图与逐栋清单。
- B05534：南风广场 Polygon 全覆盖属于几何冲突，不构成用途证明；历史航拍仍需授权和控制点。
- B06475：电脑城及公园道壹号均为部分重叠；Wayback 源影像拍摄日与发布日分开记录，不据此确认身份。

新增记录不得直接写回 `buildings.json`、`facades.json` 或 GLB。证据日期未知时明确标注“当前 OSM 快照日期未记录”，不得伪造采集日期。

## 审计工具

- `fetch_osm_landuse.py`：获取 OSM landuse/amenity 面域，输出紧凑 OSM JSON。
- `audit_special_building_landuse.py`：将 69 栋 footprint 与 OSM landuse/amenity 面域叠加，输出覆盖率和候选关系。
- `fetch_industrial_identity_evidence.py`：为 24 个工业原型建筑检索附近 OSM 身份线索。
- `audit_building_osm_geometry_conflicts.py`：对选定建筑和 OSM way 几何做精确叠加，输出双向覆盖率。
- `fetch_wayback_evidence.py`：按指定位置/范围获取 Wayback 影像瓦片及元数据。
- 同目录 `test_*.py` 是离线单元测试；不访问 Overpass 或 Wayback 网络。

示例：

```bash
python tools/facades/fetch_osm_landuse.py --out assets/osm/osm_city.json
python tools/facades/audit_special_building_landuse.py \
  --buildings app/public/data/buildings.json \
  --osm assets/osm/osm_city.json \
  --ids tools/facades/special_buildings_69.csv \
  --out artifacts/special_building_landuse.csv
python -m unittest discover -s tools/facades -p 'test_*.py' -v
```

网络获取应遵守服务条款和速率限制；下载的影像需保留来源、发布时间、实际拍摄时间及授权状态。

## 验收原则

1. 位置/footprint 对齐优先于名称相似或最近 POI。
2. OSM polygon overlap 是空间关系证据，不等于产权、用途或建筑身份。
3. 影像发布时间不能代替实际拍摄日期；没有控制点的斜视照片不能直接坐标化。
4. “估算用途”“当前模型分类”“已核实现实身份”必须分开记录。
5. 只有直接空间证据、可追溯来源和独立复核齐备后，才考虑修改建筑属性。
6. 没有用户明确授权和证据门禁通过，不修改 main 建筑类别、footprint、facade 或 GLB。
