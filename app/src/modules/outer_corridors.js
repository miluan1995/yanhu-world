// modules/outer_corridors.js — Outer-district street-by-street real-photo fidelity engine (MIT, self-authored).
// Modular declarative specs allow Area A (东城核心新区), B, C, D to be added cleanly with zero new binary assets
// and zero dynamic PointLight/SpotLight actors. Uses exact city_atlas.json dual-carriageway pairing so medians,
// guardrails, Y-arm LED lamps, hedges, cedar/cypress groves & brick-red bike lanes hug actual road centerlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createClusteredTreeGroup, createConiferTreeGroup } from './vegetation.js';
import { addLampPool, updateLampPoolY } from './lightpool.js';
import { buildSuburbTraffic } from './suburb_traffic.js';
import { SPOTS, pointInPad } from '../core/spot_registry.js';

const CELL = 500;
const ACTIVE_R = 2;
const EVICT_DIST = 1450;
const MAX_CACHED = 14;
const BUILDS_PER_TICK = 2;

export const AREA_A_CORRIDOR_SPECS = [
  {
    id: 'E01_xueyuan_rd',
    roadName: '学苑路',
    displayName: '学苑路',
    bounds: { x0: 1550, x1: 3250, z0: -4350, z1: -880 },
    medianKind: 'gold_fence',
    sideBeltWidth: 2.2,
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    bikeLane: 'junction_red',
    busShelters: [
      { id: 'xueyuan_hosp_w_bus', x: 2730.4, z: -1786.9, yaw: -2.732 },
    ],
    streetNameSigns: [
      { id: 'xueyuan_rd_sign', title: '学苑路', sub: 'XUEYUAN RD', x: 2724.0, z: -1801.6, yaw: -2.732 },
    ],
    junctionCuts: [
      [2676, -1935, 36],
      [2828, -1589, 40],
      [2262, -2890, 36],
      [2085, -3318, 30],
      [2096, -3274, 52],
      [3105, -1020, 42],
    ],
    viaductCuts: [
      [1585, -4322, 2008, -3470, 16],
    ],
    underpassLampPools: true,
  },
  {
    id: 'E02_hedong_east_ext',
    roadName: '河东东街',
    displayName: '河东东街东延',
    bounds: { x0: 2470, x1: 10650, z0: -9920, z1: -1700 },
    medianKind: 'green_belt',
    sideBeltWidth: 2.6,
    lampPos: 'center',
    lampStyle: 'silver_y',
    treePalette: 'cedar_broadleaf',
    bikeLane: 'full_red',
    busShelters: [
      { id: 'hosp_bus', x: 3360, z: -2310, side: -1 },
      { id: 'mus_bus', x: 3120, z: -2175, side: 1 },
    ],
    gantries: [
      { id: 'hedong_east_gateway_gantry', x: 2593.6, z: -1898.3, yaw: 1.921, span: 25.3, title: '河东东街 · 东城新区  ↑', sub: '市中心医院 · 运城博物馆 · 万达广场  ↑' },
    ],
    monolith: { id: 'hospital_monolith', text: '运城市中心医院', sub: 'YUNCHENG CENTRAL HOSPITAL', style: 'granite', x: 3420, z: -2300, side: -1, offset: 14.5 },
    junctionCuts: [
      [2676, -1935, 38],
      [3257, -2243, 38],
      [3845, -2590, 36],
      [4700, -3072, 34],
      [5297, -3838, 42],
      [6448, -5032, 42],
      [7866, -6539, 42],
    ],
    viaductCuts: [
      [4975, -3410, 5212, -3651, 16],
      [7362, -5968, 7462, -5969, 22],
    ],
    underpassLampPools: true,
  },
  {
    id: 'E03_hongqi_east_ext',
    roadName: '红旗东街',
    displayName: '红旗东街东延',
    bounds: { x0: 2770, x1: 9520, z0: -5400, z1: -1380 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.8,
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'park_dense',
    bikeLane: 'none',
    sideGuardrail: 'green_white_arch',
    busShelters: [
      { id: 'hongqi_e_yudu_bus', x: 3570.5, z: -1971.4, yaw: -1.065 },
    ],
    streetNameSigns: [
      { id: 'hongqi_e_sign', title: '红旗东街', sub: 'HONGQI EAST ST', x: 3563.5, z: -1967.5, yaw: -1.065 },
    ],
    junctionCuts: [
      [2828, -1589, 42],
      [3414, -1909, 38],
      [4120, -2310, 34],
      [4897, -2723, 42],
      [5802, -3227, 42],
    ],
    viaductCuts: [
      [3202, -1805, 3240, -1785, 20],
    ],
    underpassLampPools: true,
  },
  {
    id: 'E04_yuxi_rd',
    roadName: '禹西路',
    displayName: '禹西路',
    bounds: { x0: 1640, x1: 3460, z0: -4250, z1: -1880 },
    medianKind: 'split_wanda_green_south_gold',
    sideBeltWidth: 2.3,
    lampPos: 'auto',
    lampStyle: 'charcoal_y_flat',
    treePalette: 'broadleaf_cypress',
    bikeLane: 'junction_red',
    busShelters: [
      { id: 'yuxi_wanda_bus', x: 2909.1, z: -2999.7, yaw: -2.727 },
    ],
    monolith: { id: 'museum_monolith', text: '運城博物館', sub: 'YUNCHENG MUSEUM', style: 'dark_slate', x: 3128, z: -2605, side: 1, offset: 14.5 },
    streetNameSigns: [
      { id: 'yuxi_sign_museum', title: '禹西路', sub: 'YU XI LU', x: 3060, z: -2695, side: -1 },
      { id: 'yuxi_sign_wanda', title: '禹西路', sub: 'YU XI LU', x: 2875, z: -3110, side: 1 },
    ],
    junctionCuts: [
      [3414, -1909, 38],
      [3257, -2243, 38],
      [2820, -3217, 42],
      [1857, -4144, 34],
    ],
    viaductCuts: [
      [1802, -4186, 1841, -4167, 22],
      [1645, -4226, 1665, -4216, 20],
    ],
    underpassLampPools: true,
  },
  {
    id: 'E05_puan_st',
    roadName: '辅安街',
    displayName: '铺安街',
    bounds: { x0: 1600, x1: 8220, z0: -8100, z1: -2510 },
    medianKind: 'wanda_green_belt',
    sideBeltWidth: 2.4,
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_cypress_plum',
    bikeLane: 'junction_red',
    busShelters: [
      { id: 'puan_wanda_bus', x: 3057.7, z: -3359.5, yaw: 2.085 },
    ],
    streetNameSigns: [
      { id: 'puan_st_sign', title: '铺安街', sub: 'PUAN ST', x: 3044.0, z: -3351.8, yaw: 2.085 },
    ],
    junctionCuts: [
      [1632, -2533, 40],
      [2262, -2890, 36],
      [2820, -3217, 42],
      [3980, -3860, 34],
      [4640, -4446, 42],
      [5900, -5680, 42],
    ],
  },
];

export const AREA_B_BATCH1_SPECS = [
  {
    id: 'B01_zhongyin_north_rd',
    roadName: '中银北路',
    displayName: '中银北路',
    bounds: { x0: -820, x1: 820, z0: -6820, z1: -2980 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.0,
    bikeLane: 'west_red',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_plum',
    busShelters: [
      { id: 'zhongyin_n_bus', x: 312.9, z: -4164.5, yaw: -2.763 },
    ],
    streetNameSigns: [
      { id: 'zhongyin_n_sign', title: '中银北路', sub: 'ZHONGYIN NORTH RD', x: 318.8, z: -4149.8, yaw: -2.763 },
    ],
    junctionCuts: [
      [-82, -5197, 38],
      [235, -4391, 38],
      [781, -3000, 36],
    ],
  },
  {
    id: 'B02_renmin_north_rd',
    roadName: '人民北路',
    displayName: '人民北路',
    bounds: { x0: -1800, x1: 320, z0: -7720, z1: -2600 },
    medianKind: 'double_yellow',
    sideBeltWidth: 0,
    oneSlabBollards: true,
    lampPos: 'side',
    lampStyle: 'silver_t_or_single',
    treePalette: 'plane_whitewash',
    pedOverpass: { id: 'renmin_n_overpass', x: -395, z: -4355, yaw: 0.42 },
    busShelters: [
      { id: 'renmin_n_bus', x: -445, z: -4460, side: 1, yaw: 0.42 },
    ],
    streetNameSigns: [
      { id: 'renmin_n_sign', title: '人民北路', sub: 'RENMIN NORTH RD', x: -1286.4, z: -6461.9, yaw: 0.375 },
    ],
    junctionCuts: [
      [-677, -4961, 38],
      [-320, -4190, 38],
    ],
  },
  {
    id: 'B03_tiaoshan_st',
    roadName: '条山街',
    displayName: '条山街',
    bounds: { x0: -4250, x1: 1420, z0: -4820, z1: -2820 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.4,
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'cypress_plum_broadleaf',
    busShelters: [
      { id: 'tiaoshan_west_bus', x: -2901.5, z: -3365.4, yaw: 1.857 },
    ],
    streetNameSigns: [
      { id: 'tiaoshan_st_sign', title: '条山街', sub: 'TIAOSHAN ST', x: -2894.7, z: -3342.0, yaw: 1.857 },
    ],
    junctionCuts: [
      [235, -4391, 38],
      [-320, -4190, 38],
      [-1225, -3851, 38],
    ],
  },
];

export const AREA_B_BATCH2_SPECS = [
  {
    id: 'B04_jiefang_north_rd',
    roadName: '解放北路',
    displayName: '解放北路',
    bounds: { x0: -4950, x1: -580, z0: -12900, z1: -2290 },
    medianKind: 'split_sushui_gold_north_yellow',
    sideBeltWidth: 2.3,
    bikeLane: 'none',
    orangeBollards: true,
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_poplar_cypress',
    pedOverpass: { id: 'jiefang_n_desheng_bridge', style: 'desheng_wing', x: -1096.8, z: -3547.2, yaw: 0.378, span: 28.0 },
    gantries: [
      { id: 'jiefang_n_northstation_gantry', x: -1365.7, z: -4234.3, yaw: 0.404, span: 22.7, title: '解放北路 · 运城北站  ↑', sub: '涑水东街  ←   条山街  →' },
    ],
    busShelters: [
      { id: 'jiefang_n_station_bus', x: -1347.7, z: -4153.0, yaw: -2.786 },
    ],
    streetNameSigns: [
      { id: 'jiefang_n_sign', title: '解放北路', sub: 'JIEFANG NORTH RD', x: -1342.1, z: -4138.2, yaw: -2.786 },
    ],
    junctionCuts: [
      [-1225, -3851, 40],
      [-1535, -4621, 44],
      [-3162, -8595, 42],
    ],
    viaductCuts: [
      [-2937, -7942, -2893, -8026, 22],
      [-2660, -7405, -2600, -7272, 22],
      [-1865, -5435, -1840, -5405, 18],
      [-640, -2345, -600, -2320, 18],
    ],
    underpassLampPools: true,
  },
  {
    id: 'B05_sushui_east_st',
    roadName: '涑水东街',
    displayName: '涑水东街',
    bounds: { x0: -3220, x1: 3780, z0: -7900, z1: -3920 },
    medianKind: 'auto_green_or_yellow',
    sideBeltWidth: 2.4,
    bikeLane: 'full_red',
    bikePosts: 'stone_bollard',
    sideGuardrail: 'burgundy_ornate',
    lampPos: 'side',
    lampStyle: 'silver_y',
    warmLamp: true,
    treePalette: 'broadleaf_pine_sphere',
    islandTotems: [
      { id: 'sushui_renmin_totem', x: -652, z: -4982, yaw: -1.20 },
      { id: 'sushui_zhongyin_totem', x: -45, z: -5224, yaw: -1.20 },
    ],
    busShelters: [
      { id: 'sushui_e_bus', x: 419.5, z: -5409.7, yaw: 1.948 },
    ],
    streetNameSigns: [
      { id: 'sushui_e_sign', title: '涑水东街', sub: 'SUSHUI EAST ST', x: 434.3, z: -5415.5, yaw: 1.948 },
    ],
    junctionCuts: [
      [-1535, -4621, 44],
      [-677, -4961, 42],
      [-69, -5202, 42],
      [1012, -5632, 40],
      [3729, -7852, 42],
    ],
    viaductCuts: [
      [1632, -6170, 2007, -6513, 20],
    ],
  },
];

export const AREA_C_BATCH1_SPECS = [
  {
    id: 'C01_airport_ave',
    roadName: '机场大道',
    displayName: '机场大道',
    bounds: { x0: 780, x1: 5260, z0: -9160, z1: -2950 },
    medianKind: 'airport_median',
    sideBeltWidth: 2.6,
    bikeLane: 'north_red',
    lampPos: 'center',
    lampStyle: 'silver_y',
    treePalette: 'cedar_broadleaf',
    gantries: [
      { id: 'airport_gantry_xueyuan', x: 1941.0, z: -4318.0, yaw: 2.410, span: 35.0, title: '机场路 · 关公机场', sub: 'YUNCHENG GUANGONG AIRPORT  ↑' },
      { id: 'airport_gantry_anyi', x: 3502.4, z: -6774.7, yaw: -0.688, span: 36.0, title: '运城张孝机场 · 空港新区', sub: 'AIRPORT EXPRESSWAY  ↑' },
    ],
    busShelters: [
      { id: 'airport_ave_bus', x: 2636.5, z: -5322.1, yaw: 2.770 },
    ],
    streetNameSigns: [
      { id: 'airport_ave_sign', title: '机场大道', sub: 'AIRPORT AVE', x: 2628.1, z: -5300.7, yaw: 2.770 },
    ],
    junctionCuts: [
      [1733, -4080, 44],
      [3204, -6429, 44],
      [4045, -7445, 44],
    ],
    viaductCuts: [
      [4525, -8018, 4563, -7985, 22],
      [5140, -9143, 5227, -8963, 22],
      [5165, -9032, 5178, -9020, 20],
      [1795, -4185, 1830, -4145, 22],
      [1640, -4018, 1685, -3970, 28],
    ],
    underpassLampPools: true,
  },
  {
    id: 'C02_shundi_st',
    roadName: '舜帝街',
    displayName: '舜帝街',
    bounds: { x0: 90, x1: 6030, z0: -11320, z1: -7560 },
    medianKind: 'shundi_planter_median',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'auto',
    lampStyle: 'charcoal_y_flat',
    treePalette: 'cedar_broadleaf',
    gantries: [
      { id: 'shundi_gantry_airport', x: 3516.7, z: -10550.7, yaw: 1.849, span: 35.0, title: '舜帝街 · 空港新区', sub: 'SHUNDI ST / AIRPORT DISTRICT  ↑' },
    ],
    busShelters: [
      { id: 'shundi_airport_bus', x: 2861.4, z: -10340.4, yaw: -1.297 },
    ],
    junctionCuts: [
      [1227, -8601, 42],
      [2018, -9651, 42],
      [3830, -10649, 40],
      [4455, -10810, 40],
    ],
  },
  {
    id: 'C03_anyi_east_rd',
    roadName: '安邑东路',
    displayName: '安邑东路',
    bounds: { x0: 1200, x1: 7420, z0: -10020, z1: -4020 },
    medianKind: 'double_yellow',
    sideBeltWidth: 3.0,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_single_led',
    treePalette: 'cedar_plum_broadleaf',
    hvPylons: true,
    junctionCuts: [
      [6448, -5032, 42],
      [4045, -7445, 44],
      [3729, -7852, 42],
      [2018, -9651, 42],
    ],
  },
];

export const AREA_C_BATCH2_SPECS = [
  {
    id: 'C04_xueyuan_north_rd',
    roadName: '学苑北路',
    displayName: '学苑北路',
    bounds: { x0: -1380, x1: 1630, z0: -9140, z1: -4280 },
    medianKind: 'split_xueyuan_n_gold_north_green',
    sideBeltWidth: 2.5,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'xueyuan_n_sign', title: '学苑北路', sub: 'XUEYUAN N RD · 迎宾街', x: 769.0, z: -6178.0, yaw: 0.41 },
    ],
    junctionCuts: [
      [1582, -4321, 44],
      [1375, -4799, 40],
      [1012, -5632, 44],
      [133, -7607, 44],
      [-1104, -8911, 44],
    ],
  },
  {
    id: 'C05_anyi_west_rd',
    roadName: '安邑西路',
    displayName: '安邑西路',
    bounds: { x0: 640, x1: 7640, z0: -9020, z1: -3740 },
    medianKind: 'auto_green_or_yellow_85',
    sideBeltWidth: 2.4,
    bikeLane: 'none',
    sideGuardrail: 'gold_side_fence',
    lampPos: 'auto',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    hvPylons: true,
    gantries: [
      { id: 'anyi_west_gantry', x: 2779.6, z: -7005.3, yaw: -2.518, span: 29.0, title: '安邑西路 · 机场大道', sub: 'ANYI WEST RD / AIRPORT AVE  ↑' },
    ],
    junctionCuts: [
      [5297, -3838, 42],
      [4640, -4446, 42],
      [3935, -5397, 42],
      [3215, -6413, 44],
      [2670, -7172, 42],
      [1227, -8601, 44],
      [695, -8970, 56],
    ],
  },
  {
    id: 'C06_liuhe_east_rd',
    roadName: '柳河东路',
    displayName: '柳河东路',
    bounds: { x0: 4400, x1: 7910, z0: -10870, z1: -6490 },
    medianKind: 'liuhe_median',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_cypress',
    hvPylons: true,
    streetNameSigns: [
      { id: 'liuhe_e_shundi_sign', title: '↑ 柳河东路（舜帝街）', sub: 'LIUHE EAST RD', x: 4829.5, z: -9913.5, yaw: -2.752 },
    ],
    junctionCuts: [
      [7866, -6539, 42],
      [5511, -8495, 42],
      [5195, -9040, 44],
      [4455, -10810, 44],
    ],
    viaductCuts: [
      [5059, -9334, 5140, -9143, 18],
      [5140, -9143, 5227, -8963, 18],
      [5227, -8963, 5340, -8778, 18],
      [5340, -8778, 5447, -8601, 18],
      [5042, -9370, 5062, -9332, 20],
    ],
    underpassLampPools: true,
  },
];

export const AREA_C_BATCH3_SPECS = [
  {
    id: 'C07_yudu_east_ext',
    roadName: '禹都东街',
    displayName: '禹都东街东延',
    bounds: { x0: 1314, x1: 4909, z0: -5759, z1: -2434 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.4,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_single_led',
    treePalette: 'plane_whitewash_cedar',
    junctionCuts: [
      [2096, -3274, 42],
      [2465, -3698, 42],
      [3935, -5397, 42],
    ],
  },
  {
    id: 'C08_taozhugong_st',
    roadName: '陶朱公街',
    displayName: '陶朱公街',
    bounds: { x0: 4786, x1: 9345, z0: -10652, z1: -8163 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.4,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'cedar_broadleaf',
    hvPylons: true,
    streetNameSigns: [
      { id: 'taozhugong_sign', title: '陶朱公街', sub: 'TAOZHUGONG ST · 柳河东路', x: 5672.0, z: -8582.0, yaw: -1.019 },
    ],
    junctionCuts: [
      [5511, -8495, 42],
      [4826, -8358, 40],
    ],
  },
  {
    id: 'C09_yingbin_st',
    roadName: '迎宾街',
    displayName: '迎宾街',
    bounds: { x0: -1844, x1: -498, z0: -9772, z1: -7660 },
    medianKind: 'auto_green_or_yellow_85',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    yingbinBollards: true,
    lampPos: 'side',
    lampStyle: 'charcoal_single_warm',
    warmLamp: true,
    treePalette: 'cedar_broadleaf',
    junctionCuts: [
      [-1093, -8904, 44],
      [-1767, -7700, 42],
    ],
  },
  {
    id: 'C10_weifeng_st',
    roadName: '魏风街',
    displayName: '魏风街',
    bounds: { x0: 2458, x1: 4533, z0: -3525, z1: -2303 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_lantern',
    treePalette: 'broadleaf_plum',
    junctionCuts: [
      [2498, -2347, 40],
      [3064, -2656, 42],
    ],
  },
];

export const AREA_D_BATCH1_SPECS = [
  {
    id: 'D01_shenghui_rd',
    roadName: '圣惠路',
    displayName: '圣惠路',
    bounds: { x0: -4233, x1: -1778, z0: -6204, z1: -372 },
    medianKind: 'auto_green_or_yellow_85',
    sideBeltWidth: 2.2,
    bikeLane: 'full_red',
    bikePosts: 'stone_bollard',
    lampPos: 'auto',
    lampStyle: 'charcoal_y_flat',
    treePalette: 'broadleaf_dense',
    gantries: [
      { id: 'shenghui_bridge_gantry', x: -2921.4, z: -3286.2, yaw: -2.779, span: 29.0, title: '圣惠路 · 圣惠桥', sub: 'SHENGHUI RD / SHENGHUI BRIDGE  ↑' },
    ],
    busShelters: [
      { id: 'shenghui_west_bus', x: -2383.6, z: -1839.6, yaw: 0.357 },
    ],
    streetNameSigns: [
      { id: 'shenghui_rd_sign', title: '圣惠路', sub: 'SHENGHUI RD', x: -2378.4, z: -1825.6, yaw: 0.357 },
    ],
    junctionCuts: [
      [-2311, -1680, 44],
      [-1818, -417, 44],
      [-2936, -3340, 42],
      [-3167, -3969, 44],
    ],
    viaductCuts: [
      [-4178, -6101, -4128, -6131, 22],
      [-4030, -5858, -3950, -5906, 28],
    ],
    underpassLampPools: true,
  },
  {
    id: 'D02_shenghui_south_rd',
    roadName: '圣惠南路',
    displayName: '圣惠南路',
    bounds: { x0: -2173, x1: -1354, z0: -457, z1: 2678 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    yellowBollards: true,
    lampPos: 'side',
    lampStyle: 'white_y',
    treePalette: 'broadleaf_dense',
    busShelters: [
      { id: 'shenghui_s_bus', x: -1396.7, z: 1122.0, yaw: -0.051 },
    ],
    streetNameSigns: [
      { id: 'shenghui_s_sign', title: '圣惠南路', sub: 'SHENGHUI SOUTH RD', x: -1424.9, z: 1120.5, yaw: -0.051 },
    ],
    junctionCuts: [
      [-1818, -417, 44],
      [-2132, 2637, 44],
    ],
    viaductCuts: [
      [-1798, -342, -1569, 311, 18],
    ],
    underpassLampPools: true,
  },
  {
    id: 'D03_huancheng_north_rd',
    roadName: '环城北路',
    displayName: '环城北路',
    bounds: { x0: -8286, x1: -2892, z0: -8703, z1: -6946 },
    medianKind: 'white_fence',
    sideBeltWidth: 2.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_y_lantern',
    treePalette: 'plane_whitewash',
    gantries: [
      { id: 'huancheng_n_gantry', x: -4709.9, z: -7934.5, yaw: -1.173, span: 30.0, title: '环城北路 · 高铁北站', sub: 'NORTH RING RD / NORTH STATION  ↑' },
    ],
    junctionCuts: [
      [-3162, -8595, 44],
    ],
  },
  {
    id: 'D04_gongnong_west_st',
    roadName: '工农西街',
    displayName: '工农西街',
    bounds: { x0: -2357, x1: -571, z0: -2374, z1: -1648 },
    medianKind: 'curb_median',
    sideBeltWidth: 2.0,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_pit',
    junctionCuts: [
      [-612, -2334, 44],
      [-2311, -1680, 44],
    ],
    viaductCuts: [
      [-355, -2409, -875, -2224, 20],
    ],
    underpassLampPools: true,
  },
];

export const AREA_D_BATCH2_SPECS = [
  {
    id: 'D05_subei_line',
    roadName: '苏北线',
    displayName: '苏北线',
    bounds: { x0: -16952, x1: 5631, z0: -12843, z1: -5678 },
    medianKind: 'green_fence',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_led',
    treePalette: 'broadleaf_poplar_cypress',
    gantries: [
      { id: 'subei_g209_gantry', x: -4415.8, z: -6306.1, yaw: -1.948, span: 24.0, title: 'G209 苏北线 · 圣惠北路', sub: 'G209 NATIONAL HIGHWAY  ↑' },
    ],
    junctionCuts: [
      [-4185, -6164, 44],
      [5362, -6172, 44],
    ],
  },
  {
    id: 'D06_yunlin_line',
    roadName: '运临线',
    displayName: '运临线',
    bounds: { x0: -12217, x1: -1792, z0: -453, z1: 3049 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'yunlin_sign', title: '运临线 · 临猗方向', sub: 'YUNLIN RD (LINYI)  ←', x: -2260.0, z: -245.0, yaw: 2.000 },
    ],
    junctionCuts: [
      [-1832, -412, 46],
    ],
  },
  {
    id: 'D07_houan_hwy',
    roadName: '侯安公路',
    displayName: '侯安公路',
    bounds: { x0: 3858, x1: 9668, z0: -17688, z1: -5410 },
    medianKind: 'none',
    sideBeltWidth: 1.4,
    sideGuardrail: 'silver_wbeam',
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    urbanLampsZ: -9200,
    treePalette: 'suburban_sparse',
    junctionCuts: [
      [5165, -8280, 40],
      [5306, -8797, 40],
    ],
    viaductCuts: [
      [4752, -7781, 4859, -7688, 26],
      [5305, -8855, 5335, -8825, 20],
    ],
    underpassLampPools: true,
  },
  {
    id: 'D08_fudan_ave',
    roadName: '复旦大街',
    displayName: '复旦大街',
    bounds: { x0: -7800, x1: -2744, z0: -12600, z1: -10817 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.8,
    bikeLane: 'none',
    fudanBollards: true,
    lampPos: 'side',
    lampStyle: 'silver_green_accent_single',
    treePalette: 'cedar_broadleaf',
    junctionCuts: [
      [-4531, -11985, 44],
    ],
  },
];

export const AREA_E_FINAL_SPECS = [
  {
    id: 'E06_yuntong_line',
    roadName: '运潼线',
    displayName: '运潼线',
    bounds: { x0: -6696, x1: -2092, z0: 2597, z1: 5832 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    yuntongPosts: true,
    lampPos: 'side',
    lampStyle: 'white_single_led',
    urbanLampsMaxZ: 3050,
    treePalette: 'cypress_dense',
    junctionCuts: [
      [-2132, 2637, 44],
    ],
  },
  {
    id: 'E07_houfeng_line',
    roadName: '侯风线',
    displayName: '侯风线',
    bounds: { x0: 5180, x1: 6771, z0: -12968, z1: -9070 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_single_led',
    urbanLampsZ: -11400,
    treePalette: 'plane_whitewash_sparse',
    junctionCuts: [
      [5220, -9110, 42],
      [5981, -11248, 42],
    ],
    viaductCuts: [
      [6228, -11944, 6309, -12145, 22],
    ],
  },
  {
    id: 'E08_kangjie_north_rd',
    roadName: '康杰北路',
    displayName: '康杰北路',
    bounds: { x0: 3788, x1: 4877, z0: -10689, z1: -8318 },
    medianKind: 'green_belt',
    sideBeltWidth: 2.6,
    bikeLane: 'none',
    dualToneHedge: true,
    lampPos: 'center',
    lampStyle: 'silver_y',
    warmLamp: true,
    treePalette: 'plane_whitewash_cedar',
    streetNameSigns: [
      { id: 'kangjie_n_sign', title: '康杰北路', sub: 'KANGJIE NORTH RD', x: 4261.5, z: -9625.0, yaw: 0.409 },
    ],
    junctionCuts: [
      [3830, -10649, 44],
      [4826, -8358, 42],
      [4820, -8380, 42],
    ],
  },
];

export const AREA_F_BATCH1_SPECS = [
  {
    id: 'F01_gongnong_east_st',
    roadName: '工农东街',
    displayName: '工农东街',
    bounds: { x0: -655, x1: 810, z0: -2985, z1: -2270 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_led',
    treePalette: 'broadleaf_dense',
    hvPylons: true,
    junctionCuts: [
      [-612, -2334, 44],
      [-374, -2403, 36],
      [272, -2633, 44],
      [768, -2938, 46],
    ],
    viaductCuts: [
      [-355, -2409, -875, -2224, 20],
    ],
    underpassLampPools: true,
  },
  {
    id: 'F02_hanxin_rd',
    roadName: '韩信路',
    displayName: '韩信路',
    bounds: { x0: 3975, x1: 4945, z0: -3940, z1: -2670 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.4,
    sideGuardrail: 'charcoal_low_rail',
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    pedOverpass: { id: 'hanxin_yujing_overpass', style: 'hanxin_glass', x: 4592.0, z: -3281.1, yaw: 0.495, span: 28.0 },
    junctionCuts: [
      [4897, -2723, 44],
      [4703, -3075, 48],
      [4484, -3479, 42],
      [4019, -3888, 44],
    ],
    viaductCuts: [
      [4357, -3675, 4411, -3650, 20],
    ],
    underpassLampPools: true,
  },
  {
    id: 'F03_zhouxi_rd',
    roadName: '周西路',
    displayName: '周西路',
    bounds: { x0: 3290, x1: 4080, z0: -3540, z1: -2195 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'plane_whitewash',
    junctionCuts: [
      [4028, -2248, 42],
      [3843, -2590, 44],
      [3620, -2984, 42],
      [3333, -3494, 44],
    ],
  },
  {
    id: 'F04_dayu_st',
    roadName: '大禹街',
    displayName: '大禹街',
    bounds: { x0: -2230, x1: 2885, z0: -9150, z1: -6195 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 2.6,
    dualToneHedge: true,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_y_flat',
    treePalette: 'broadleaf_dense',
    gantries: [
      { id: 'dayu_east_signal_gantry', x: 2049.9, z: -8535.2, yaw: 2.195, span: 28.0, title: '大禹街 · 东延主干道', sub: 'DAYU ST / AN-YI WEST RD  ↑' },
    ],
    busShelters: [
      { id: 'dayu_st_bus', x: 2153.6, z: -8590.3, yaw: -0.947 },
    ],
    streetNameSigns: [
      { id: 'dayu_st_sign', title: '大禹街', sub: 'DAYU ST', x: 2160.0, z: -8594.9, yaw: -0.947 },
    ],
    junctionCuts: [
      [-2182, -6237, 44],
      [-1319, -6569, 44],
      [-756, -6788, 44],
      [317, -7218, 44],
      [1649, -8248, 44],
      [2272, -8695, 44],
      [2838, -9103, 44],
    ],
  },
];

export const AREA_F_BATCH2_SPECS = [
  {
    id: 'F05_anyi_rd',
    roadName: '安邑路',
    displayName: '安邑路',
    bounds: { x0: 2230, x1: 6680, z0: -8740, z1: -3630 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_cypress',
    busShelters: [
      { id: 'anyi_rd_bus', x: 6185.9, z: -4354.0, yaw: 0.833 },
    ],
    streetNameSigns: [
      { id: 'anyi_rd_sign', title: '安邑路', sub: 'ANYI RD', x: 6172.6, z: -4339.3, yaw: 0.833 },
    ],
    junctionCuts: [
      [6626, -3684, 42],
      [6337, -4201, 42],
      [6127, -4394, 36],
      [5915, -4586, 44],
      [5372, -5049, 42],
      [3143, -7520, 44],
      [2961, -7758, 36],
      [2760, -8022, 38],
      [2272, -8695, 44],
    ],
  },
  {
    id: 'F06_simawengong_rd',
    roadName: '司马温公路',
    displayName: '司马温公路',
    bounds: { x0: 5840, x1: 8220, z0: -10420, z1: -8010 },
    medianKind: 'none',
    sideBeltWidth: 2.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'plane_whitewash_redband',
    streetNameSigns: [
      { id: 'simawengong_sign', title: '司马温公路', sub: 'S SiMaWen GongLu N', x: 6798.7, z: -8879.1, yaw: 0.554 },
    ],
    junctionCuts: [
      [5882, -10377, 44],
      [6308, -9686, 40],
      [6621, -9178, 44],
      [6973, -8610, 40],
      [8176, -8060, 44],
    ],
  },
  {
    id: 'F07_yingtai_rd',
    roadName: '迎太路',
    displayName: '迎太路',
    bounds: { x0: 1745, x1: 2805, z0: -4985, z1: -4060 },
    medianKind: 'auto_green_or_none_yingtai',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'auto',
    lampStyle: 'silver_y',
    warmLamp: true,
    treePalette: 'broadleaf_dense',
    junctionCuts: [
      [2164, -4617, 46],
      [2759, -4103, 44],
    ],
  },
  {
    id: 'F08_peixiang_rd',
    roadName: '裵相路',
    displayName: '裴相路',
    bounds: { x0: 5575, x1: 6780, z0: -9680, z1: -7800 },
    medianKind: 'none',
    sideBeltWidth: 2.6,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'cedar_broadleaf',
    streetNameSigns: [
      { id: 'peixiang_sign', title: '裴相路', sub: 'PEIXIANG RD · 运城幼专', x: 6273.7, z: -8576.0, yaw: 0.558 },
    ],
    junctionCuts: [
      [5617, -9635, 44],
      [5788, -9364, 40],
      [6104, -8860, 44],
      [6459, -8292, 40],
    ],
  },
];

export const AREA_G_BATCH1_SPECS = [
  {
    id: 'G01_juntun_st',
    roadName: '军屯街',
    displayName: '军屯街',
    bounds: { x0: 2240, x1: 3715, z0: -8725, z1: -7635 },
    medianKind: 'none',
    sideBeltWidth: 2.2,
    dualToneHedge: true,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_single_led',
    treePalette: 'broadleaf_dense',
    hvPylons: true,
    junctionCuts: [
      [2288, -7681, 44],
      [2760, -8022, 40],
      [3322, -8432, 44],
    ],
  },
  {
    id: 'G02_baiyuan_east_st',
    roadName: '柏园东街',
    displayName: '柏园东街',
    bounds: { x0: 5475, x1: 7015, z0: -8650, z1: -7670 },
    medianKind: 'none',
    sideBeltWidth: 2.0,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_cypress',
    hvPylons: true,
    junctionCuts: [
      [5514, -7710, 42],
      [5676, -7808, 36],
      [5864, -7925, 44],
      [6459, -8292, 42],
      [6973, -8610, 44],
    ],
  },
  {
    id: 'G03_kangjie_south_rd',
    roadName: '康杰南路',
    displayName: '康杰南路',
    bounds: { x0: 5125, x1: 6030, z0: -8320, z1: -6925 },
    medianKind: 'none',
    sideBeltWidth: 2.2,
    sideGuardrail: 'charcoal_low_rail',
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    junctionCuts: [
      [5165, -8280, 44],
      [5514, -7710, 42],
    ],
  },
  {
    id: 'G04_huochang_rd',
    roadName: '货场路',
    displayName: '货场路',
    bounds: { x0: -2610, x1: -1205, z0: -2505, z1: -545 },
    medianKind: 'none',
    sideBeltWidth: 2.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_plum',
    junctionCuts: [
      [-2569, -2349, 44],
      [-1909, -1856, 44],
      [-1360, -610, 42],
    ],
  },
];

export const AREA_G_BATCH2_SPECS = [
  {
    id: 'G05_huayuan_west_st',
    roadName: '花园西街',
    displayName: '花园西街',
    bounds: { x0: 5395, x1: 6725, z0: -9960, z1: -9105 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'plane_whitewash_sparse',
    streetNameSigns: [
      { id: 'huayuan_w_sign', title: '花园西街', sub: 'HUAYUAN WEST ST', x: 6088.6, z: -9557.0, yaw: -1.018 },
    ],
    junctionCuts: [
      [5435, -9145, 44],
      [5788, -9364, 42],
      [6308, -9686, 44],
    ],
  },
  {
    id: 'G06_weisi_rd',
    roadName: '纬四路',
    displayName: '纬四路',
    bounds: { x0: 2435, x1: 3555, z0: -8195, z1: -7370 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'weisi_rd_sign', title: '纬四路', sub: 'WEISI RD', x: 3048.9, z: -7828.2, yaw: -0.949 },
    ],
    junctionCuts: [
      [2485, -7415, 44],
      [2961, -7758, 42],
      [3513, -8154, 44],
    ],
  },
  {
    id: 'G07_yongle_st',
    roadName: '永乐街',
    displayName: '永乐街',
    bounds: { x0: 345, x1: 1575, z0: -4490, z1: -3965 },
    medianKind: 'double_yellow',
    sideBeltWidth: 2.2,
    yellowBollards: true,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    junctionCuts: [
      [392, -4009, 44],
      [1525, -4442, 44],
    ],
  },
  {
    id: 'G08_leida_st',
    roadName: '雷达街',
    displayName: '雷达街',
    bounds: { x0: 3480, x1: 4680, z0: -10410, z1: -9865 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_cypress',
    streetNameSigns: [
      { id: 'leida_st_sign', title: '雷达街', sub: 'LEIDA ST', x: 3990.6, z: -10091.8, yaw: -1.204 },
    ],
    junctionCuts: [
      [4073, -10118, 44],
      [4629, -10363, 44],
    ],
  },
];

export const AREA_G_FINAL_SPECS = [
  {
    id: 'G09_kudong_rd',
    roadName: '库东路',
    displayName: '库东路',
    bounds: { x0: 2165, x1: 2900, z0: -6725, z1: -5770 },
    medianKind: 'none',
    sideBeltWidth: 2.0,
    sideGuardrail: 'charcoal_low_rail',
    yellowBollards: true,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_led',
    treePalette: 'broadleaf_dense',
    junctionCuts: [
      [2841, -5821, 46],
      [2208, -6679, 44],
    ],
  },
  {
    id: 'G10_guanghua_rd',
    roadName: '光华路',
    displayName: '光华路',
    bounds: { x0: 6085, x1: 6980, z0: -5015, z1: -4350 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'guanghua_rd_sign', title: '光华路', sub: 'GUANGHUA RD', x: 6508.6, z: -4661.1, yaw: 2.194 },
    ],
    junctionCuts: [
      [6127, -4394, 42],
      [6687, -4795, 44],
    ],
  },
  {
    id: 'G11_mianbei_st',
    roadName: '棉北街',
    displayName: '棉北街',
    bounds: { x0: -1105, x1: -125, z0: -3835, z1: -3400 },
    medianKind: 'double_yellow',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    warmLamp: true,
    treePalette: 'none',
    gantries: [
      { id: 'mianbei_huanghe_nightmarket_arch', style: 'nightmarket_red', x: -256.0, z: -3755.3, yaw: 1.953, span: 19.0, title: '黄 河 夜 市', sub: 'HUANGHE NIGHT MARKET · 棉北街' },
    ],
    junctionCuts: [
      [-1056, -3445, 44],
      [-168, -3791, 44],
    ],
  },
];

export const AREA_H_SEAM_EXT_SPECS = [
  {
    id: 'H01_hongqi_west_ext',
    roadName: '红旗西街',
    displayName: '红旗西街西延',
    bounds: { x0: -2020, x1: -1260, z0: 150, z1: 560 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    busShelters: [
      { id: 'hongqi_w_ext_bus', x: -1684.0, z: 373.0, yaw: 1.966 },
    ],
    streetNameSigns: [
      { id: 'hongqi_w_ext_sign', title: '红旗西街', sub: 'HONGQI WEST ST', x: -1669.3, z: 366.9, yaw: 1.966 },
    ],
    junctionCuts: [
      [-1560, 333, 56],
    ],
  },
  {
    id: 'H02_hedong_west_ext',
    roadName: '河东西街',
    displayName: '河东西街西延',
    bounds: { x0: -1870, x1: -1646, z0: -510, z1: -390 },
    medianKind: 'gold_fence',
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_y_lantern',
    treePalette: 'broadleaf_plum',
    gantries: [
      { id: 'hedong_west_ext_gantry', x: -1710.0, z: -454.2, yaw: 1.812, span: 28.0, title: '凤凰路 · 解放路 · 人民路  ↑', sub: '城西花园 · 货场西路  →' },
    ],
    streetNameSigns: [
      { id: 'hedong_w_sign', title: '河东西街', sub: 'HEDONG WEST ST', x: -1740.7, z: -428.2, yaw: 1.805 },
    ],
    junctionCuts: [
      [-1821, -421, 44],
    ],
  },
  {
    id: 'H03_binhu_east_ext',
    roadName: '滨湖大道',
    displayName: '滨湖大道东延',
    bounds: { x0: 2920, x1: 7220, z0: -2890, z1: -680 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 2.0,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_warm',
    warmLamp: true,
    treePalette: 'broadleaf_dense',
    junctionCuts: [
      [3181, -910, 44],
    ],
  },
];

export const AREA_H_FINAL_SPECS = [
  {
    id: 'H04_gongnong_st',
    roadName: '工农街',
    displayName: '工农街',
    bounds: { x0: -1032, x1: -253, z0: -2475, z1: -2142 },
    medianKind: 'green_belt',
    sideBeltWidth: 2.4,
    bikeLane: 'none',
    lampPos: 'center',
    lampStyle: 'silver_y',
    treePalette: 'broadleaf_dense',
    gantries: [
      { id: 'gongnong_viaduct_gantry', x: -915.0, z: -2209.5, yaw: -1.242, span: 22.0, title: '工农街高架 · 解放北路  ↑', sub: '老运临路 · 工农西街  ←   河东东街  →' },
    ],
    streetNameSigns: [
      { id: 'gongnong_st_sign', title: '工农街', sub: 'GONGNONG ST', x: -947.5, z: -2213.5, yaw: 1.900 },
    ],
    junctionCuts: [
      [-997, -2187, 42],
      [-628, -2318, 44],
      [-293, -2440, 40],
    ],
    viaductCuts: [
      [-355, -2409, -875, -2224, 18],
    ],
    underpassLampPools: true,
  },
  {
    id: 'H05_laoyunlin_rd',
    roadName: '老运临路',
    displayName: '老运临路',
    bounds: { x0: -2126, x1: -956, z0: -3653, z1: -2142 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'plane_whitewash',
    streetNameSigns: [
      { id: 'laoyunlin_rd_sign', title: '老运临路', sub: 'LAOYUNLIN RD', x: -1483.1, z: -3111.2, yaw: 0.624 },
    ],
    junctionCuts: [
      [-997, -2187, 44],
      [-1318, -2807, 36],
      [-2090, -3617, 44],
    ],
  },
  {
    id: 'H06_buqing_rd',
    roadName: '步青路',
    displayName: '步青路',
    bounds: { x0: 2509, x1: 3155, z0: -3091, z1: -1711 },
    medianKind: 'none',
    sideBeltWidth: 0,
    fudanBollards: true,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'buqing_rd_sign', title: '步青路', sub: 'BUQING RD', x: 2853.5, z: -2360.2, yaw: 0.420 },
    ],
    junctionCuts: [
      [3120, -1747, 42],
      [2973, -2076, 40],
      [2789, -2488, 38],
      [2547, -3048, 40],
    ],
  },
  {
    id: 'H07_gangcai_mid_rd',
    roadName: '钢材中路',
    displayName: '钢材中路',
    bounds: { x0: 5289, x1: 5711, z0: -8415, z1: -7773 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_led',
    treePalette: 'none',
    streetNameSigns: [
      { id: 'gangcai_mid_sign', title: '钢材中路', sub: 'GANGCAI MID RD', x: 5498.0, z: -8085.8, yaw: 0.551 },
    ],
    junctionCuts: [
      [5676, -7808, 40],
      [5325, -8379, 40],
    ],
  },
  {
    id: 'H08_xingyuan_st',
    roadName: '兴源街',
    displayName: '兴源街',
    bounds: { x0: -1353, x1: -833, z0: -3018, z1: -2772 },
    medianKind: 'none',
    sideBeltWidth: 0,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'white_single_led',
    treePalette: 'none',
    streetNameSigns: [
      { id: 'xingyuan_st_sign', title: '兴源街', sub: 'XINGYUAN ST', x: -1095.8, z: -2886.1, yaw: 1.951 },
    ],
    junctionCuts: [
      [-881, -2978, 40],
      [-1318, -2807, 36],
    ],
  },
];

export const AREA_I_COMMUNITY_SPECS = [
  {
    id: 'I01_huochang_west_rd',
    roadName: '货场西路',
    displayName: '货场西路',
    bounds: { x0: -1710, x1: -1348, z0: -624, z1: -419 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 2.2,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_plum',
    streetNameSigns: [
      { id: 'huochang_w_sign', title: '货场西路', sub: 'HUOCHANG WEST RD', x: -1515.4, z: -549.0, yaw: 1.963 },
    ],
    junctionCuts: [
      [-1675, -472, 38],
      [-1393, -567, 38],
    ],
    viaductCuts: [
      [-1572, -488, -1340, -545, 22],
    ],
    underpassLampPools: true,
  },
  {
    id: 'I02_xingyi_rd',
    roadName: '形意路',
    displayName: '形意路',
    bounds: { x0: 3862, x1: 4214, z0: -3858, z1: -3269 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 1.6,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'charcoal_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'xingyi_rd_sign', title: '形意路', sub: 'XINGYI RD', x: 4020.5, z: -3575.1, yaw: -2.649 },
    ],
    junctionCuts: [
      [4169, -3319, 38],
      [3897, -3822, 40],
    ],
  },
  {
    id: 'I03_chenguang_rd',
    roadName: '晨光路',
    displayName: '晨光路',
    bounds: { x0: 3857, x1: 4165, z0: -3167, z1: -2722 },
    medianKind: 'double_yellow',
    forceCenterYellow: true,
    sideBeltWidth: 1.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'broadleaf_dense',
    streetNameSigns: [
      { id: 'chenguang_rd_sign', title: '晨光路', sub: 'CHENGUANG RD', x: 4040.1, z: -2936.2, yaw: 0.538 },
    ],
    junctionCuts: [
      [3893, -3132, 38],
      [4130, -2757, 40],
    ],
  },
  {
    id: 'I04_harvard_ave',
    roadName: '哈佛大道',
    displayName: '哈佛大道',
    bounds: { x0: 3762, x1: 4280, z0: -9584, z1: -9319 },
    medianKind: 'none',
    sideBeltWidth: 1.8,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'silver_single_led',
    treePalette: 'suburban_sparse',
    treeExtraOffset: 1.1,
    streetNameSigns: [
      { id: 'harvard_ave_sign', title: '哈佛大道', sub: 'HARVARD AVE', x: 4039.7, z: -9471.7, yaw: 1.983 },
    ],
    junctionCuts: [],
  },
  {
    id: 'I05_shangye_st',
    roadName: '商业街',
    displayName: '商业街',
    bounds: { x0: 4219, x1: 4497, z0: -10788, z1: -10252 },
    medianKind: 'none',
    sideBeltWidth: 0,
    sideTreeClear: 1.4,
    sidePlanters: true,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'pool_only',
    warmLamp: true,
    treePalette: 'none',
    streetNameSigns: [
      { id: 'shangye_st_sign', title: '商业街', sub: 'SHANGYE ST', x: 4374.2, z: -10499.0, yaw: 0.419 },
    ],
    junctionCuts: [
      [4259, -10741, 40],
      [4461, -10287, 36],
    ],
  },
  {
    id: 'I06_shangye_west_st',
    roadName: '商业西街',
    displayName: '商业西街',
    bounds: { x0: 4087, x1: 4372, z0: -10750, z1: -10196 },
    medianKind: 'none',
    sideBeltWidth: 0,
    sideTreeClear: 1.4,
    sidePlanters: true,
    oneSlabBollards: false,
    bikeLane: 'none',
    lampPos: 'side',
    lampStyle: 'pool_only',
    warmLamp: true,
    treePalette: 'none',
    streetNameSigns: [
      { id: 'shangye_w_sign', title: '商业西街', sub: 'SHANGYE WEST ST', x: 4245.2, z: -10455.5, yaw: 0.414 },
    ],
    junctionCuts: [
      [4128, -10703, 40],
      [4336, -10231, 36],
    ],
  },
];

export const ALL_OUTER_CORRIDOR_SPECS = [
  ...AREA_A_CORRIDOR_SPECS,
  ...AREA_B_BATCH1_SPECS,
  ...AREA_B_BATCH2_SPECS,
  ...AREA_C_BATCH1_SPECS,
  ...AREA_C_BATCH2_SPECS,
  ...AREA_C_BATCH3_SPECS,
  ...AREA_D_BATCH1_SPECS,
  ...AREA_D_BATCH2_SPECS,
  ...AREA_E_FINAL_SPECS,
  ...AREA_F_BATCH1_SPECS,
  ...AREA_F_BATCH2_SPECS,
  ...AREA_G_BATCH1_SPECS,
  ...AREA_G_BATCH2_SPECS,
  ...AREA_G_FINAL_SPECS,
  ...AREA_H_SEAM_EXT_SPECS,
  ...AREA_H_FINAL_SPECS,
  ...AREA_I_COMMUNITY_SPECS,
];

const CORRIDOR_WAYFINDING_SIGNS_PR168 = {
  E02_hedong_east_ext:    { id: 'e02_hedong_east_ext_sign',    title: '河东东街', sub: 'HEDONG EAST ST',     x: 8887.9,   z: -7764.1,  yaw: 2.452 },
  C02_shundi_st:          { id: 'c02_shundi_st_sign',          title: '舜帝街',   sub: 'SHUNDI ST',          x: 3731.1,   z: -10592.7, yaw: 1.855 },
  C03_anyi_east_rd:       { id: 'c03_anyi_east_rd_sign',       title: '安邑东路', sub: 'ANYI EAST RD',       x: 3795.0,   z: -7744.2,  yaw: 0.624 },
  C05_anyi_west_rd:       { id: 'c05_anyi_west_rd_sign',       title: '安邑西路', sub: 'ANYI WEST RD',       x: 2937.3,   z: -6814.3,  yaw: -2.515 },
  C07_yudu_east_ext:      { id: 'c07_yudu_east_ext_sign',      title: '禹都东街', sub: 'YUDU EAST ST',       x: 4537.3,   z: -5713.8,  yaw: -1.524 },
  C09_yingbin_st:         { id: 'c09_yingbin_st_sign',         title: '迎宾街',   sub: 'YINGBIN ST',         x: -1227.8,  z: -8694.3,  yaw: 2.543 },
  C10_weifeng_st:         { id: 'c10_weifeng_st_sign',         title: '魏风街',   sub: 'WEIFENG ST',         x: 3599.4,   z: -2951.5,  yaw: 2.079 },
  D03_huancheng_north_rd: { id: 'd03_huancheng_north_rd_sign', title: '环城北路', sub: 'HUANCHENG NORTH RD', x: -5629.6,  z: -7537.8,  yaw: 1.918 },
  D04_gongnong_west_st:   { id: 'd04_gongnong_west_st_sign',   title: '工农西街', sub: 'GONGNONG WEST ST',   x: -1506.1,  z: -1984.4,  yaw: 1.919 },
  D05_subei_line:         { id: 'd05_subei_line_sign',         title: '苏北线',   sub: 'SUBEI LINE',         x: -11494.4, z: -8673.4,  yaw: -2.114 },
  D07_houan_hwy:          { id: 'd07_houan_hwy_sign',          title: '侯安公路', sub: 'HOUAN HWY',          x: 8963.0,   z: -15501.6, yaw: 2.695 },
  D08_fudan_ave:          { id: 'd08_fudan_ave_sign',          title: '复旦大街', sub: 'FUDAN AVE',          x: -5352.0,  z: -11734.0, yaw: -1.250 },
  E06_yuntong_line:       { id: 'e06_yuntong_line_sign',       title: '运潼线',   sub: 'YUNTONG LINE',       x: -2371.8,  z: 2846.2,   yaw: 2.272 },
  E07_houfeng_line:       { id: 'e07_houfeng_line_sign',       title: '侯风线',   sub: 'HOUFENG LINE',       x: 5613.4,   z: -10194.5, yaw: 2.800 },
  F01_gongnong_east_st:   { id: 'f01_gongnong_east_st_sign',   title: '工农东街', sub: 'GONGNONG EAST ST',   x: 422.0,    z: -2671.3,  yaw: 1.913 },
  F02_hanxin_rd:          { id: 'f02_hanxin_rd_sign',          title: '韩信路',   sub: 'HANXIN RD',          x: 4532.6,   z: -3423.6,  yaw: -2.645 },
  F03_zhouxi_rd:          { id: 'f03_zhouxi_rd_sign',          title: '周西路',   sub: 'ZHOUXI RD',          x: 3700.9,   z: -2876.9,  yaw: -2.619 },
  F07_yingtai_rd:         { id: 'f07_yingtai_rd_sign',         title: '迎太路',   sub: 'YINGTAI RD',         x: 2046.7,   z: -4733.3,  yaw: -2.282 },
  G01_juntun_st:          { id: 'g01_juntun_st_sign',          title: '军屯街',   sub: 'JUNTUN ST',          x: 3006.1,   z: -8190.6,  yaw: 2.205 },
  G02_baiyuan_east_st:    { id: 'g02_baiyuan_east_st_sign',    title: '柏园东街', sub: 'BAIYUAN EAST ST',    x: 6300.8,   z: -8185.4,  yaw: 2.124 },
  G03_kangjie_south_rd:   { id: 'g03_kangjie_south_rd_sign',   title: '康杰南路', sub: 'KANGJIE SOUTH RD',   x: 5898.5,   z: -7069.9,  yaw: 0.555 },
  G04_huochang_rd:        { id: 'g04_huochang_rd_sign',        title: '货场路',   sub: 'HUOCHANG RD',        x: -1980.3,  z: -1979.2,  yaw: -2.545 },
  G07_yongle_st:          { id: 'g07_yongle_st_sign',          title: '永乐街',   sub: 'YONGLE ST',          x: 962.9,    z: -4211.2,  yaw: 1.953 },
  G09_kudong_rd:          { id: 'g09_kudong_rd_sign',          title: '库东路',   sub: 'KUDONG RD',          x: 2523.9,   z: -6253.8,  yaw: -2.518 },
  G11_mianbei_st:         { id: 'g11_mianbei_st_sign',         title: '棉北街',   sub: 'MIANBEI ST',         x: -605.0,   z: -3608.5,  yaw: 1.943 },
  H03_binhu_east_ext:     { id: 'h03_binhu_east_ext_sign',     title: '滨湖大道', sub: 'BINHU AVE',          x: 5000.7,   z: -2035.2,  yaw: -1.133 },
};
for (const sp of ALL_OUTER_CORRIDOR_SPECS) {
  if (!sp.streetNameSigns?.length && CORRIDOR_WAYFINDING_SIGNS_PR168[sp.id]) {
    sp.streetNameSigns = [CORRIDOR_WAYFINDING_SIGNS_PR168[sp.id]];
  }
}

export function computeCenterLampPoolParams(sep) {
  const wideCenter = sep >= 15;
  const cPoolH = wideCenter ? 12.8 : 11.2;
  const cPoolK = wideCenter ? 1.05 : 0.95;
  const cReach = sep >= 14
    ? Math.min(11.0, Math.max(0.6, +(sep * 0.50 - 0.35 * cPoolH).toFixed(2)))
    : 0.6;
  return { cPoolH, cPoolK, cReach };
}

export function computeJunctionLampPoolPositions(cx, cz, cr) {
  if (!(cr >= 36)) return [];
  const r = Math.min(28, Math.max(16, +(cr * 0.58).toFixed(2)));
  const d = +(r * Math.SQRT1_2).toFixed(2);
  const out = [
    { x: cx, z: cz, yaw: 0, h: 15.0, k: 1.05, double: true },
  ];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const ux = -sx * Math.SQRT1_2;
    const uz = -sz * Math.SQRT1_2;
    out.push({
      x: +(cx + sx * d).toFixed(2),
      z: +(cz + sz * d).toFixed(2),
      yaw: +Math.atan2(uz, -ux).toFixed(4),
      h: 14.0,
      k: 1.05,
      double: false,
    });
  }
  return out;
}

export function isFlatAtGradeJunction(cy, sy, cornerYs = [], { maxLift = 1.5, maxRelief = 1.2 } = {}) {
  if (!Number.isFinite(cy)) return false;
  if (Number.isFinite(sy) && Math.abs(sy - cy) > maxLift) return false;
  let lo = cy, hi = cy;
  for (const qy of cornerYs) {
    if (!Number.isFinite(qy)) return false;
    if (qy < lo) lo = qy;
    if (qy > hi) hi = qy;
  }
  return (hi - lo) <= maxRelief;
}

export function shouldEmitCutNightPool({
  inN0 = false,
  inJunction = false,
  inViaduct = false,
  inCompactKeepout = false,
  inLandmarkPad = false,
  underpassLampPools = false,
  hasHardKeepout = false,
} = {}) {
  if (inN0 || inJunction || hasHardKeepout) return null;
  if (underpassLampPools && !inLandmarkPad && (inViaduct || inCompactKeepout)) return 'underpass';
  if (inLandmarkPad && !inViaduct) return 'frontage';
  return null;
}

export function filterCompactKeepouts(keepouts, maxSpan = 180) {
  if (!Array.isArray(keepouts)) return [];
  const out = [];
  for (const k of keepouts) {
    const bb = k?.bb;
    if (!Array.isArray(bb) || bb.length !== 4) continue;
    const x0 = Math.min(bb[0], bb[2]), x1 = Math.max(bb[0], bb[2]);
    const z0 = Math.min(bb[1], bb[3]), z1 = Math.max(bb[1], bb[3]);
    if (Math.max(x1 - x0, z1 - z0) <= maxSpan) out.push({ x0, x1, z0, z1 });
  }
  return out;
}

export function computePairedMedianGap(sep, outerOffset) {
  if (!(sep > 0) || !(outerOffset > 0)) return 0;
  return Math.max(0, +(2 * sep - 2 * outerOffset).toFixed(2));
}

export function computeEffectiveGreenGap(sep, outerOffset) {
  const raw = computePairedMedianGap(sep, outerOffset);
  if (!(sep >= 10.5)) return raw;
  return Math.max(raw, +(sep - 6.0).toFixed(2));
}

export function isNearOuterGantry(spec, x, z, clearRadius = 22) {
  const list = spec?.gantries;
  if (!Array.isArray(list) || !list.length) return false;
  const r2 = clearRadius * clearRadius;
  for (let i = 0; i < list.length; i++) {
    const g = list[i];
    const dx = x - g.x;
    const dz = z - g.z;
    if (dx * dx + dz * dz <= r2) return true;
  }
  return false;
}

const LANDMARK_PAD_SPECS = [
  SPOTS.hospital?.padSpec,
  SPOTS.museum?.padSpec,
  SPOTS.wanda?.padSpec,
  SPOTS.college?.padSpec,
  SPOTS.busterminal?.padSpec,
  SPOTS.northstation?.padSpec,
  SPOTS.airport?.padSpec,
].filter(Boolean);

function inBounds(x, z, b) {
  return !!b && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
}

export function isOuterCorridorOwned(roadName, x, z, specs = ALL_OUTER_CORRIDOR_SPECS) {
  const n = String(roadName || '').trim();
  if (!n) return false;
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    if (s.roadName === n && inBounds(x, z, s.bounds)) return true;
  }
  return false;
}

function resampleLine(pts, step = 8) {
  if (!Array.isArray(pts) || pts.length < 2) return [];
  const out = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) {
      out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
  }
  return out;
}

function nearestOnWay(x, z, tx, tz, way) {
  const p = way.p;
  let best = 1e9, bx = x, bz = z, bDot = 1;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1];
    const [cx, cz] = p[i];
    const dx = cx - ax, dz = cz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(px - x, pz - z);
    if (d < best) {
      best = d;
      bx = px;
      bz = pz;
      bDot = (dx * tx + dz * tz) / len;
    }
  }
  return { d: best, x: bx, z: bz, dot: bDot };
}

function segHash(x, z) {
  return Math.abs(Math.sin(x * 0.0173 + z * 0.0231) * 43758.5453) % 1;
}

export function extractOuterCorridorRuns(atlasRoads, spec, n0Bounds = null) {
  if (!Array.isArray(atlasRoads) || !spec) return [];
  const ex0 = n0Bounds ? n0Bounds.x0 - 16 : -836;
  const ex1 = n0Bounds ? n0Bounds.x1 + 16 : 2479;
  const ez0 = n0Bounds ? n0Bounds.z0 - 16 : -2314;
  const ez1 = n0Bounds ? n0Bounds.z1 + 16 : 1713;
  const inN0 = (x, z) => x >= ex0 && x <= ex1 && z >= ez0 && z <= ez1;

  const ways = atlasRoads.filter((r) => {
    if (!r || (r.n || '').trim() !== spec.roadName || !Array.isArray(r.p) || r.p.length < 2) return false;
    return r.p.some(([x, z]) => inBounds(x, z, spec.bounds) && !inN0(x, z));
  });
  if (!ways.length) return [];

  const pairedKeys = new Set();
  const runs = [];

  for (let wi = 0; wi < ways.length; wi++) {
    const wayA = ways[wi];
    const hwA = Math.max(3.5, Number(wayA.w || 10) * 0.5);
    const pts = resampleLine(wayA.p, 8);
    if (pts.length < 3) continue;

    let cur = null;
    const flush = () => {
      if (cur && cur.length >= 2) runs.push({ spec, samples: cur });
      cur = null;
    };

    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      if (!inBounds(x, z, spec.bounds) || inN0(x, z)) { flush(); continue; }
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      const dtx = pNext[0] - pPrev[0], dtz = pNext[1] - pPrev[1];
      const dtl = Math.hypot(dtx, dtz) || 1;
      const tx = dtx / dtl, tz = dtz / dtl;

      let bestOpp = null;
      let bestOppIdx = -1;
      for (let wj = 0; wj < ways.length; wj++) {
        if (wj === wi) continue;
        const n = nearestOnWay(x, z, tx, tz, ways[wj]);
        if (n.dot < -0.35 && n.d >= 5.0 && n.d <= 28.0) {
          if (!bestOpp || n.d < bestOpp.d) { bestOpp = n; bestOppIdx = wj; }
        }
      }

      if (bestOpp) {
        // Deduplicate opposing way pairs by emitting only from the smaller way index
        if (bestOppIdx < wi) {
          const oppKey = `${bestOppIdx}:${Math.round(bestOpp.x / 10)}:${Math.round(bestOpp.z / 10)}`;
          if (pairedKeys.has(oppKey)) { flush(); continue; }
        }
        const mx = (x + bestOpp.x) * 0.5;
        const mz = (z + bestOpp.z) * 0.5;
        if (!inBounds(mx, mz, spec.bounds) || inN0(mx, mz)) { flush(); continue; }
        const hwB = Math.max(3.5, Number(ways[bestOppIdx].w || 10) * 0.5);
        const outerOffset = bestOpp.d * 0.5 + Math.max(hwA, hwB);
        const gapShift = bestOpp.d > 0 ? (0.5 * (hwA - hwB)) / bestOpp.d : 0;
        const gapDx = +((bestOpp.x - x) * gapShift).toFixed(2);
        const gapDz = +((bestOpp.z - z) * gapShift).toFixed(2);
        pairedKeys.add(`${wi}:${Math.round(x / 10)}:${Math.round(z / 10)}`);
        if (!cur) cur = [];
        cur.push({ x: mx, z: mz, tx, tz, nx: -tz, nz: tx, sep: bestOpp.d, outerOffset, gapDx, gapDz, paired: true });
      } else {
        if (!cur) cur = [];
        cur.push({ x, z, tx, tz, nx: -tz, nz: tx, sep: 0, outerOffset: hwA, paired: false });
      }
    }
    flush();
  }
  return runs;
}

function addBox(arr, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  arr.push(g.index ? g.toNonIndexed() : g);
}

function addCyl(arr, rTop, rBot, h, seg, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  arr.push(g.index ? g.toNonIndexed() : g);
}

function addCone(arr, r, h, seg, x, y, z) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  arr.push(g.index ? g.toNonIndexed() : g);
}

function addSphere(arr, r, sx, sy, sz, x, y, z) {
  const g = new THREE.SphereGeometry(r, 7, 5);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  arr.push(g.index ? g.toNonIndexed() : g);
}

function disposeGroup(grp) {
  const geos = new Set();
  grp.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
  });
  for (const g of geos) g.dispose?.();
}

function makeMonolithTex(title, sub, style) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const ctx = cv.getContext('2d');
  if (style === 'dark_slate') {
    ctx.fillStyle = '#263038';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#9aa8b4';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = '#e8dec4';
  } else {
    ctx.fillStyle = '#c8c3b8';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#8d887d';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = '#7a1f1c';
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Microsoft YaHei", "SimHei", serif';
  ctx.fillText(title, 256, 82, 460);
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = style === 'dark_slate' ? '#b8c3cc' : '#3a424c';
  ctx.fillText(sub, 256, 138, 440);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeStreetSignTex(title, sub) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#154b8a';
  ctx.fillRect(0, 0, 384, 128);
  ctx.strokeStyle = '#e8eff7';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 372, 116);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 48px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 192, 52);
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#dce8f6';
  ctx.fillText(sub, 192, 96);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createOuterRoadTreeClearFn(atlasRoads, n0Bounds = null, specs = ALL_OUTER_CORRIDOR_SPECS, viaductSpans = null) {
  if (!Array.isArray(atlasRoads) || !atlasRoads.length) return () => false;
  const ex0 = n0Bounds ? n0Bounds.x0 - 16 : -836;
  const ex1 = n0Bounds ? n0Bounds.x1 + 16 : 2479;
  const ez0 = n0Bounds ? n0Bounds.z0 - 16 : -2314;
  const ez1 = n0Bounds ? n0Bounds.z1 + 16 : 1713;
  const ROAD_CELL = 64;
  const CLASSES = new Set(['trunk', 'primary', 'secondary']);
  const grid = new Map();
  let maxHw = 14;
  const addSeg = (ax, az, bx, bz, hw) => {
    if (hw > maxHw) maxHw = hw;
    const rec = [ax, az, bx, bz, hw];
    const gx0 = Math.floor((Math.min(ax, bx) - hw - 1) / ROAD_CELL);
    const gx1 = Math.floor((Math.max(ax, bx) + hw + 1) / ROAD_CELL);
    const gz0 = Math.floor((Math.min(az, bz) - hw - 1) / ROAD_CELL);
    const gz1 = Math.floor((Math.max(az, bz) + hw + 1) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(rec);
      }
    }
  };
  for (const r of atlasRoads) {
    if (!r || !CLASSES.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    if (/高速/.test(r.n || '')) continue;
    if (!r.p.some(([px, pz]) => pz <= 1350 && !(px >= ex0 && px <= ex1 && pz >= ez0 && pz <= ez1))) continue;
    // Strict interior half-width + slight shoulder margin for wide outer dual arterials
    const hw = Math.max(3.6, Number(r.w || 10) * 0.5 + 0.3);
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1];
      const [bx, bz] = r.p[i];
      if (az > 1360 && bz > 1360) continue;
      addSeg(ax, az, bx, bz, hw);
    }
  }
  // Clear stray base-tile trees inside both paired medians and unpaired lanes across all owned corridors
  for (const spec of specs || []) {
    const runs = extractOuterCorridorRuns(atlasRoads, spec, n0Bounds);
    for (const run of runs) {
      const pts = run.samples;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (a.z > 1360 && b.z > 1360) continue;
        if (a.paired && b.paired && a.sep >= 5) {
          const hwMed = Math.min(Math.max(3.6, a.outerOffset - 1.2), Math.max(4.0, a.sep * 0.5 + 1.5));
          addSeg(a.x, a.z, b.x, b.z, hwMed);
        } else {
          const sideClear = Math.max(
            spec.sideTreeClear || 0,
            spec.sideBeltWidth > 0 ? Math.min(1.6, spec.sideBeltWidth * 0.85) : (a.outerOffset <= 5.5 ? 1.4 : 0.3),
          );
          const hwLane = Math.max(3.6, a.outerOffset + sideClear);
          addSeg(a.x, a.z, b.x, b.z, hwLane);
        }
      }
    }
  }
  // Clear stray base-tile and community trees encroaching on elevated viaduct decks & noise barriers
  if (Array.isArray(viaductSpans)) {
    for (const s of viaductSpans) {
      if (!s || (Number(s.zmax) || 0) < 3.5 || !Array.isArray(s.pts) || s.pts.length < 2) continue;
      const hw = Math.max(4.5, (Number(s.w) || 10) * 0.5 + 3.4);
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i];
        if (!Array.isArray(a) || !Array.isArray(b)) continue;
        if (Math.max(Number(a[2]) || 0, Number(b[2]) || 0) < 1.0) continue;
        if (a[1] > 1360 && b[1] > 1360) continue;
        addSeg(a[0], a[1], b[0], b[1], hw);
      }
    }
  }
  return (x, z) => {
    if (z > 1350 || (x >= ex0 && x <= ex1 && z >= ez0 && z <= ez1)) return false;
    // Also clear the narrow median gap between paired outer dual carriageways for owned corridors
    const pad = maxHw + 4;
    const gx0 = Math.floor((x - pad) / ROAD_CELL), gx1 = Math.floor((x + pad) / ROAD_CELL);
    const gz0 = Math.floor((z - pad) / ROAD_CELL), gz1 = Math.floor((z + pad) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = grid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
          const ex = x - (s[0] + dx * t), ez = z - (s[1] + dz * t);
          if (ex * ex + ez * ez < s[4] * s[4]) return true;
        }
      }
    }
    return false;
  };
}

export function createCachedHeightSampler(sampleFn, gridStep = 16, getGen = () => 0) {
  const cache = new Map();
  let lastGen = getGen();
  return (x, z) => {
    const gen = getGen();
    if (gen !== lastGen) {
      cache.clear();
      lastGen = gen;
    }
    const key = `${Math.round(x / gridStep)},${Math.round(z / gridStep)}`;
    if (cache.has(key)) return cache.get(key);
    const val = sampleFn(x, z);
    if (cache.size > 4096) cache.clear();
    cache.set(key, val);
    return val;
  };
}

export function buildOuterCorridorTrafficTracks(atlasRoads, specs = ALL_OUTER_CORRIDOR_SPECS, n0Bounds = null, { maxTracks = 20 } = {}) {
  if (!Array.isArray(atlasRoads) || !atlasRoads.length) return [];
  const ex0 = n0Bounds ? n0Bounds.x0 - 16 : -836;
  const ex1 = n0Bounds ? n0Bounds.x1 + 16 : 2479;
  const ez0 = n0Bounds ? n0Bounds.z0 - 16 : -2314;
  const ez1 = n0Bounds ? n0Bounds.z1 + 16 : 1713;
  const CLASSES = new Set(['trunk', 'primary', 'secondary']);
  const viaductCapsules = [];
  for (const sp of specs || []) {
    for (const c of sp.viaductCuts || []) viaductCapsules.push(c);
  }
  const inViaduct = (x, z) => {
    for (let i = 0; i < viaductCapsules.length; i++) {
      const [ax, az, bx, bz, rad] = viaductCapsules[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const ex = x - (ax + dx * t), ez = z - (az + dz * t);
      if (ex * ex + ez * ez < rad * rad) return true;
    }
    return false;
  };
  const candidates = [];
  for (const r of atlasRoads) {
    if (!r || !CLASSES.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const name = (r.n || '').trim();
    if (!name || /高速/.test(name)) continue;
    const w = Math.min(12, Math.max(7, Number(r.w || 9)));
    let cur = null;
    const flush = () => {
      if (cur && cur.len >= 360 && cur.segs.length) candidates.push(cur);
      cur = null;
    };
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      if (mx < -4200 || mx > 7200 || mz < -10800 || mz > 1250 || (mx >= ex0 && mx <= ex1 && mz >= ez0 && mz <= ez1)) { flush(); continue; }
      if (!isOuterCorridorOwned(name, mx, mz, specs) || inViaduct(mx, mz)) { flush(); continue; }
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 2) continue;
      if (!cur) cur = { segs: [], len: 0, w };
      cur.segs.push([ax, az, bx, bz, L, cur.len]);
      cur.len += L;
    }
    flush();
  }
  candidates.sort((a, b) => b.len - a.len);
  return candidates.slice(0, maxTracks);
}

export function initOuterCorridors(scene, {
  atlas,
  camera,
  lighting,
  placement = null,
  worldExtent = null,
  specs = ALL_OUTER_CORRIDOR_SPECS,
} = {}) {
  if (!scene || !atlas?.roads?.length || !camera) return null;

  const n0x0 = (worldExtent?.x0 ?? -820) - 16;
  const n0x1 = (worldExtent?.x1 ?? 2463) + 16;
  const n0z0 = (worldExtent?.z0 ?? -2298) - 16;
  const n0z1 = (worldExtent?.z1 ?? 1697) + 16;
  const inN0 = (x, z) => x >= n0x0 && x <= n0x1 && z >= n0z0 && z <= n0z1;

  // Pre-extract all runs and bucket them into 500 m streaming cells
  const cellRuns = new Map();
  let totalRuns = 0;
  for (const spec of specs) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, worldExtent);
    for (const run of runs) {
      totalRuns++;
      const seen = new Set();
      for (const s of run.samples) {
        const ck = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
        if (seen.has(ck)) continue;
        seen.add(ck);
        let arr = cellRuns.get(ck);
        if (!arr) { arr = []; cellRuns.set(ck, arr); }
        arr.push(run);
      }
    }
  }
  if (!totalRuns) return null;

  const root = new THREE.Group();
  root.name = 'outer-corridors-areaA';
  scene.add(root);

  // Shared materials (zero per-cell material bloat -> minimal shader programs)
  const mats = {
    curb: new THREE.MeshStandardMaterial({ color: 0xb8b3aa, roughness: 0.86 }),
    goldFence: new THREE.MeshStandardMaterial({ color: 0xd1ad5c, roughness: 0.36, metalness: 0.62 }),
    fenceBase: new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.72, metalness: 0.32 }),
    greenRail: new THREE.MeshStandardMaterial({ color: 0x24553d, roughness: 0.56, metalness: 0.35 }),
    whiteRail: new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.50, metalness: 0.15 }),
    yellowLine: new THREE.MeshStandardMaterial({ color: 0xdeb238, emissive: 0xdeb238, emissiveIntensity: 0, roughness: 0.76, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    redLane: new THREE.MeshStandardMaterial({ color: 0x8f3a36, roughness: 0.84, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    asphaltPatch: new THREE.MeshStandardMaterial({ color: 0x4a4b4e, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    yellowPost: new THREE.MeshStandardMaterial({ color: 0xe2b128, roughness: 0.48 }),
    hedge: new THREE.MeshStandardMaterial({ color: 0x34552b, roughness: 0.92 }),
    redShrub: new THREE.MeshStandardMaterial({ color: 0x6b282b, roughness: 0.88 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x544032, roughness: 0.94 }),
    cedar: new THREE.MeshStandardMaterial({ color: 0x2c4b30, roughness: 0.92 }),
    plum: new THREE.MeshStandardMaterial({ color: 0x6b3544, roughness: 0.88 }),
    silverPole: new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.38, metalness: 0.65 }),
    charcoalPole: new THREE.MeshStandardMaterial({ color: 0x363b42, roughness: 0.44, metalness: 0.62 }),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffe4b8, emissiveIntensity: 0, roughness: 0.25 }),
    shelterRoof: new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.78 }),
    shelterRed: new THREE.MeshStandardMaterial({ color: 0x7c2620, roughness: 0.58 }),
    shelterGlow: new THREE.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffd592, emissiveIntensity: 0, roughness: 0.3 }),
    signFrame: new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.55, metalness: 0.3 }),
    stoneBollard: new THREE.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.82 }),
    whitewash: new THREE.MeshStandardMaterial({ color: 0xeae8e2, roughness: 0.90 }),
    redDeck: new THREE.MeshStandardMaterial({ color: 0xc42c26, roughness: 0.72 }),
    bridgeGlow: new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xffc878, emissiveIntensity: 0, roughness: 0.3 }),
    orangePost: new THREE.MeshStandardMaterial({ color: 0xe86b1c, roughness: 0.48 }),
    burgundyRail: new THREE.MeshStandardMaterial({ color: 0x5c2228, roughness: 0.56, metalness: 0.35 }),
    cyanBridgeGlow: new THREE.MeshStandardMaterial({ color: 0x4ef2ff, emissive: 0x22d8f0, emissiveIntensity: 0, roughness: 0.25 }),
    pinkFlower: new THREE.MeshStandardMaterial({ color: 0xe06896, roughness: 0.85 }),
    blueSculpture: new THREE.MeshStandardMaterial({ color: 0x1b63b8, roughness: 0.35, metalness: 0.2 }),
    lanternRed: new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xff3a24, emissiveIntensity: 0, roughness: 0.42 }),
  };
  const attachHedgeFoliageShader = (mat, hookKey) => {
    mat.userData.hookKey = hookKey;
    mat.customProgramCacheKey = () => hookKey;
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHfW;\nvarying vec3 vHfN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHfW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHfN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vHfW;
varying vec3 vHfN;
float hfH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hfN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hfH(i), hfH(i + vec3(1,0,0)), f.x), mix(hfH(i + vec3(0,1,0)), hfH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hfH(i + vec3(0,0,1)), hfH(i + vec3(1,0,1)), f.x), mix(hfH(i + vec3(0,1,1)), hfH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 p = vHfW;
  float fw = max(max(fwidth(p.x), fwidth(p.y)), fwidth(p.z));
  float fLeaf = 1.0 - smoothstep(0.05, 0.28, fw);
  float cMac = hfN(p * 1.4);
  float cLeaf = hfN(p * 6.5 + 3.7);
  float topLight = mix(0.84, 1.12, smoothstep(-0.2, 0.85, vHfN.y));
  vec3 hueJit = mix(vec3(0.92, 0.98, 0.88), vec3(1.10, 1.04, 0.84), cMac);
  float dapple = 0.86 + 0.28 * mix(0.5, cLeaf, fLeaf);
  diffuseColor.rgb *= hueJit * topLight * dapple;
}`);
    };
  };
  attachHedgeFoliageShader(mats.hedge, 'outer-hedge-foliage-v1');
  attachHedgeFoliageShader(mats.redShrub, 'outer-redshrub-foliage-v1');
  mats.redLane.userData.wetKind = 'asphalt';
  mats.asphaltPatch.userData.wetKind = 'asphalt';
  const nightMats = [
    { mat: mats.lampGlow, maxI: 2.35 },
    { mat: mats.shelterGlow, maxI: 1.05 },
    { mat: mats.bridgeGlow, maxI: 1.25 },
    { mat: mats.cyanBridgeGlow, maxI: 1.45 },
    { mat: mats.lanternRed, maxI: 1.35 },
    { mat: mats.yellowLine, maxI: 0.28 },
  ];
  const staticFeaturesDone = new Set();
  const emittedJunctionPools = [];

  const makeGantryTex = (title, sub, style = 'blue') => {
    if (typeof document === 'undefined') return null;
    const isRedArch = style === 'nightmarket_red';
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 192;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = isRedArch ? '#9c1b1b' : '#0d569e';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.strokeStyle = isRedArch ? '#f2cc66' : '#edf4fc';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 172);
    ctx.fillStyle = isRedArch ? '#ffeb9c' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 58px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(title, 512, 78, 940);
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = isRedArch ? '#ffe8c8' : '#d9eafb';
    ctx.fillText(sub, 512, 140, 940);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  const sampleOuterY = (x, z) => {
    const cy = window.__city?.heightAt?.(x, z);
    if (!Number.isFinite(cy)) return null;
    const sy = window.__yhSurfaceGroundAt?.(x, z);
    return Number.isFinite(sy) && sy > cy && sy - cy <= 14 ? sy : cy;
  };

  const samplePoolY = (px, pz, ax, az, fallbackY) => {
    const y0 = sampleOuterY(px, pz);
    if (y0 === null) return fallbackY !== null ? fallbackY + 0.06 : null;
    const nx = -az, nz = ax;
    const pts = [
      [px + ax * 8, pz + az * 8],
      [px - ax * 8, pz - az * 8],
      [px + nx * 5, pz + nz * 5],
      [px - nx * 5, pz - nz * 5],
    ];
    let top = y0;
    for (const [qx, qz] of pts) {
      const qy = sampleOuterY(qx, qz);
      if (qy !== null && qy > top) top = qy;
    }
    return Math.min(top, y0 + 0.30) + 0.08;
  };

  // Sample ground height directly (bypassing overhead viaduct decks returned by __yhSurfaceGroundAt)
  const sampleUnderpassPoolY = (px, pz, ax, az, fallbackY) => {
    const cy = window.__city?.heightAt?.(px, pz);
    if (!Number.isFinite(cy)) return fallbackY !== null ? fallbackY + 0.08 : null;
    const nx = -az, nz = ax;
    let top = cy;
    for (const [qx, qz] of [
      [px + ax * 8, pz + az * 8],
      [px - ax * 8, pz - az * 8],
      [px + nx * 5, pz + nz * 5],
      [px - nx * 5, pz - nz * 5],
    ]) {
      const qy = window.__city?.heightAt?.(qx, qz);
      if (Number.isFinite(qy) && qy > top) top = qy;
    }
    return Math.min(top, cy + 0.30) + 0.08;
  };

  const _probe = new THREE.Vector3();
  const hitsBuilding = (x, z, y, r = 0.85) => {
    const push = window.__city?.pushOut;
    if (!push) return false;
    _probe.set(x, 0, z);
    push(_probe, r, y);
    return Math.hypot(_probe.x - x, _probe.z - z) > 0.05;
  };

  // Spatial grid of cross-roads so medians, side hedges, rails & lamps cut cleanly at EVERY minor & major junction
  const ROAD_CELL = 64;
  const CROSS_CLASSES = new Set(['motorway', 'motorway_link', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
  const compactKeepouts = filterCompactKeepouts(atlas.keepouts, 180);
  const inCompactKeepout = (x, z, pad = 2.0) => {
    for (let i = 0; i < compactKeepouts.length; i++) {
      const b = compactKeepouts[i];
      if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) return true;
    }
    return false;
  };
  const otherRoadGrid = new Map();
  let maxCrossHw = 14;
  for (const r of atlas.roads) {
    if (!r || !CROSS_CLASSES.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const rn = String(r.n || '').trim();
    const hw = Math.max(3.5, Number(r.w || 8) * 0.5);
    if (hw > maxCrossHw) maxCrossHw = hw;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1];
      const [bx, bz] = r.p[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      const rec = [ax, az, bx, bz, hw, rn, ux, uz];
      const gx0 = Math.floor((Math.min(ax, bx) - hw - 4) / ROAD_CELL);
      const gx1 = Math.floor((Math.max(ax, bx) + hw + 4) / ROAD_CELL);
      const gz0 = Math.floor((Math.min(az, bz) - hw - 4) / ROAD_CELL);
      const gz1 = Math.floor((Math.max(az, bz) + hw + 4) / ROAD_CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = `${gx},${gz}`;
          let arr = otherRoadGrid.get(k);
          if (!arr) { arr = []; otherRoadGrid.set(k, arr); }
          arr.push(rec);
        }
      }
    }
  }
  const segDist2 = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const ex = x - (ax + dx * t), ez = z - (az + dz * t);
    return ex * ex + ez * ez;
  };
  const inCrossRoad = (x, z, ownName, pad = 2.5, tx = 0, tz = 0) => {
    const qPad = maxCrossHw + pad + 1;
    const gx0 = Math.floor((x - qPad) / ROAD_CELL), gx1 = Math.floor((x + qPad) / ROAD_CELL);
    const gz0 = Math.floor((z - qPad) / ROAD_CELL), gz1 = Math.floor((z + qPad) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = otherRoadGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s[5] && s[5] === ownName) continue;
          // Ignore parallel frontage/auxiliary segments (both unnamed and named "*辅路" / same-prefix lanes)
          const isParallel = (tx || tz) && Math.abs(s[6] * tx + s[7] * tz) > 0.82;
          if (isParallel && (!s[5] || s[5].startsWith(ownName) || /辅路$/.test(s[5]))) continue;
          const lim = s[4] + pad;
          if (segDist2(x, z, s[0], s[1], s[2], s[3]) < lim * lim) return true;
        }
      }
    }
    return false;
  };

  const inViaductCut = (spec, x, z) => {
    for (const [ax, az, bx, bz, r] of spec.viaductCuts || []) {
      if (segDist2(x, z, ax, az, bx, bz) < r * r) return true;
    }
    return false;
  };

  const inJunctionCut = (spec, x, z) => {
    for (const [cx, cz, cr] of spec.junctionCuts || []) {
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < cr * cr) return true;
    }
    return false;
  };

  const inLandmarkPad = (x, z) => {
    for (const pad of LANDMARK_PAD_SPECS) {
      if (pointInPad(pad, x, z)) return true;
    }
    return false;
  };

  const inNonViaductCut = (spec, x, z, tx = 0, tz = 0) => {
    if (inN0(x, z)) return true;
    for (const [cx, cz, cr] of spec.junctionCuts || []) {
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < cr * cr) return true;
    }
    for (const pad of LANDMARK_PAD_SPECS) {
      if (pointInPad(pad, x, z)) return true;
    }
    const kpTag = placement?.inKeepout?.(x, z, 2.0);
    if (kpTag && kpTag !== 'keepout') return true;
    if (inCompactKeepout(x, z, 2.0)) return true;
    if (inCrossRoad(x, z, spec.roadName, 3.0, tx, tz)) return true;
    return false;
  };

  const inCut = (spec, x, z, tx = 0, tz = 0) => {
    if (inViaductCut(spec, x, z)) return true;
    return inNonViaductCut(spec, x, z, tx, tz);
  };

  const resolveMedianKind = (spec, x, z, sep = 0) => {
    if (spec.medianKind === 'split_wanda_green_south_gold') {
      return z < -2500 ? 'green_belt' : 'gold_fence';
    }
    if (spec.medianKind === 'split_sushui_gold_north_yellow') {
      return z > -4621 ? 'gold_fence' : 'double_yellow';
    }
    if (spec.medianKind === 'split_xueyuan_n_gold_north_green') {
      return z > -7607 ? 'gold_fence' : 'green_belt';
    }
    if (spec.medianKind === 'auto_green_or_yellow_85') {
      return sep >= 8.5 ? 'green_belt' : 'double_yellow';
    }
    if (spec.medianKind === 'auto_green_or_none_yingtai') {
      return sep >= 8.0 ? 'green_belt' : 'none';
    }
    if (spec.medianKind === 'liuhe_median') {
      return sep >= 8 ? 'curb_median' : 'double_yellow';
    }
    if (spec.medianKind === 'auto_green_or_yellow') {
      return sep >= 11 ? 'green_belt' : 'double_yellow';
    }
    if (spec.medianKind === 'airport_median') {
      return sep >= 9.5 ? 'green_belt' : 'curb_median';
    }
    if (spec.medianKind === 'shundi_planter_median') {
      return sep >= 6.5 ? 'planter_median' : 'double_yellow';
    }
    if (spec.medianKind === 'wanda_green_belt') {
      return x >= 2550 && x <= 3600 ? 'green_belt' : 'none';
    }
    return spec.medianKind;
  };

  const built = new Map();
  let clockTick = 0;

  const pushLampGeo = (lampStyle, isCenter, x, y, z, yaw, xOff, gxP, gyP, gzP, arrPole, arrGlow, poolArr, poolK = 1.48, poolH = 10.6, poolYaw = yaw, doublePool = false, warmOverride = false, centerReach = 0.6, arrLantern = null, arrAccent = null) => {
    const h = isCenter ? 10.2 : 9.6;
    let warm = !!warmOverride;
    if (lampStyle !== 'pool_only') {
      addBox(arrPole, 0.56, 0.34, 0.56, x, y + 0.17, z, yaw);
      addCyl(arrPole, 0.09, 0.15, h, 8, x, y + h * 0.5, z);
      const armY = y + h - 0.5;
      if (lampStyle === 'charcoal_y_flat') {
      // Deep charcoal Y-forked flat/bent modern LED arms
      for (const sd of [-1, 1]) {
        const ax = x + Math.cos(yaw) * sd * xOff;
        const az = z - Math.sin(yaw) * sd * xOff;
        addCyl(arrPole, 0.055, 0.075, 1.35, 6, x + Math.cos(yaw) * sd * 0.42, armY - 0.32, z - Math.sin(yaw) * sd * 0.42, 0, yaw, sd * -0.58);
        addBox(arrPole, 1.65, 0.08, 0.10, ax + Math.cos(yaw) * sd * 0.38, armY + 0.08, az - Math.sin(yaw) * sd * 0.38, yaw);
        addBox(arrGlow, 0.86, 0.09, 0.30, ax + Math.cos(yaw) * sd * 0.96, armY + 0.02, az - Math.sin(yaw) * sd * 0.96, yaw);
      }
    } else if (lampStyle === 'silver_t_flat') {
      // Silver-white horizontal T-arm dual LED (人民北路城区天桥段)
      addBox(arrPole, 3.8, 0.09, 0.10, x, armY + 0.18, z, yaw);
      for (const sd of [-1, 1]) {
        const ex = Math.cos(yaw) * sd, ez = -Math.sin(yaw) * sd;
        addBox(arrGlow, 0.88, 0.09, 0.30, x + ex * 1.65, armY + 0.10, z + ez * 1.65, yaw);
      }
    } else if (lampStyle === 'silver_single_warm') {
      // Silver-white single curved warm LED arm (人民北路北延段)
      const dx = gxP - x, dz = gzP - z, dl = Math.hypot(dx, dz) || 1;
      const ux = dx / dl, uz = dz / dl;
      addBox(arrPole, 0.10, 0.09, 2.2, x + ux * 1.0, armY + 0.32, z + uz * 1.0, Math.atan2(ux, uz));
      addBox(arrGlow, 0.34, 0.10, 0.86, x + ux * 1.95, armY + 0.24, z + uz * 1.95, Math.atan2(ux, uz));
      warm = true;
    } else if (lampStyle === 'white_single_led' || lampStyle === 'silver_single_led' || lampStyle === 'charcoal_single_led' || lampStyle === 'silver_green_accent_single') {
      // Single-arm upward LED pole pointing inward (安邑东路 / 学苑北路 / 苏北线 / 运临线 / 复旦大街绿饰臂)
      const dx = gxP - x, dz = gzP - z, dl = Math.hypot(dx, dz) || 1;
      const ux = dx / dl, uz = dz / dl;
      const ayaw = Math.atan2(ux, uz);
      addBox(arrPole, 0.10, 0.09, 2.4, x + ux * 1.1, armY + 0.35, z + uz * 1.1, ayaw);
      addBox(arrGlow, 0.34, 0.10, 0.90, x + ux * 2.15, armY + 0.28, z + uz * 2.15, ayaw);
      if (lampStyle === 'silver_green_accent_single' && arrAccent) {
        addBox(arrAccent, 0.08, 0.55, 1.35, x + ux * 0.62, armY - 0.12, z + uz * 0.62, ayaw);
      }
    } else if (lampStyle === 'charcoal_single_warm' || lampStyle === 'charcoal_single_lantern') {
      // Dark charcoal curved/slanted single-arm pole (迎宾街暖光 / 魏风街红灯笼)
      const dx = gxP - x, dz = gzP - z, dl = Math.hypot(dx, dz) || 1;
      const ux = dx / dl, uz = dz / dl;
      const ayaw = Math.atan2(ux, uz);
      addBox(arrPole, 0.10, 0.09, 2.3, x + ux * 1.05, armY + 0.32, z + uz * 1.05, ayaw);
      addBox(arrGlow, 0.34, 0.10, 0.88, x + ux * 2.05, armY + 0.24, z + uz * 2.05, ayaw);
      if (lampStyle === 'charcoal_single_warm') warm = true;
      if (lampStyle === 'charcoal_single_lantern' && arrLantern) {
        addSphere(arrLantern, 0.30, 1.15, 0.92, 1.15, x + ux * 0.45, armY - 1.1, z + uz * 0.45);
        addSphere(arrLantern, 0.26, 1.15, 0.92, 1.15, x + ux * 0.45, armY - 1.9, z + uz * 0.45);
      }
    } else if (lampStyle === 'white_y' || lampStyle === 'white_y_lantern') {
      // White swept-up Y-arm dual LED lamp (圣惠南路 / 环城北路红灯笼)
      for (const sd of [-1, 1]) {
        const ex = Math.cos(yaw) * sd, ez = -Math.sin(yaw) * sd;
        addCyl(arrPole, 0.055, 0.075, 2.25, 6, x + ex * 0.88, armY + 0.18, z + ez * 0.88, 0, yaw, sd * -1.24);
        addBox(arrGlow, 0.92, 0.09, 0.32, x + ex * 1.88, armY + 0.52, z + ez * 1.88, yaw);
      }
      if (lampStyle === 'white_y_lantern' && arrLantern) {
        addSphere(arrLantern, 0.32, 1.15, 0.90, 1.15, x, y + 5.8, z);
        addSphere(arrLantern, 0.28, 1.15, 0.90, 1.15, x, y + 6.7, z);
      }
    } else {
      // Silver-white swept-up Y-arm dual LED lamp
      for (const sd of [-1, 1]) {
        const ex = Math.cos(yaw) * sd, ez = -Math.sin(yaw) * sd;
        addCyl(arrPole, 0.055, 0.075, 2.25, 6, x + ex * 0.88, armY + 0.18, z + ez * 0.88, 0, yaw, sd * -1.24);
        addBox(arrGlow, 0.92, 0.09, 0.32, x + ex * 1.88, armY + 0.52, z + ez * 1.88, yaw);
      }
    }
    }
    const tw = 0.35 * poolH;
    const reach = doublePool ? centerReach : 0;
    const alongX = Math.sin(yaw), alongZ = Math.cos(yaw);
    for (const dirSign of (doublePool ? [1, -1] : [1])) {
      const effYaw = dirSign > 0 ? poolYaw : poolYaw + Math.PI;
      const dxT = -Math.cos(effYaw), dzT = Math.sin(effYaw);
      const peakX = gxP + dxT * (reach + tw);
      const peakZ = gzP + dzT * (reach + tw);
      const poolY = samplePoolY(peakX, peakZ, alongX, alongZ, gyP) ?? (gyP + 0.06);
      const ph = addLampPool(gxP, poolY, gzP, effYaw, { reach, h: poolH, k: poolK, double: false, warm });
      if (ph) poolArr.push({ ph, x: peakX, z: peakZ, ax: alongX, az: alongZ });
    }
  };

  const buildCell = (gx, gz, carryPools = null) => {
    const key = `${gx},${gz}`;
    const runs = cellRuns.get(key);
    if (!runs?.length) return null;

    const x0 = gx * CELL, x1 = x0 + CELL, z0 = gz * CELL, z1 = z0 + CELL;
    const gCurb = [], gGold = [], gBase = [], gGreenRail = [], gWhiteRail = [];
    const gYellowLine = [], gRedLane = [], gYellowPost = [], gAsphaltPatch = [];
    const gHedge = [], gRedShrub = [], gTrunk = [], gCedar = [], gPlum = [];
    const gSilver = [], gCharcoal = [], gGlow = [], gBollard = [], gWhiteWash = [];
    const gOrangePost = [], gBurgundyRail = [], gPinkFlower = [], gLantern = [];
    const gRedBand = [];
    const broadleafPts = [], coniferPts = [], plumPts = [];
    const poolHandles = Array.isArray(carryPools) ? carryPools.slice() : [];
    let probe = null;
    let sawValidHeight = false;
    let missedHeights = 0;
    let segCount = 0, lampCount = 0;

    for (const run of runs) {
      const { spec, samples } = run;
      const isCharcoal = spec.lampStyle === 'charcoal_y_flat'
        || spec.lampStyle === 'charcoal_single_warm'
        || spec.lampStyle === 'charcoal_single_lantern'
        || spec.lampStyle === 'charcoal_single_led';
      const isWhitePole = spec.lampStyle === 'white_single_led'
        || spec.lampStyle === 'white_y'
        || spec.lampStyle === 'white_y_lantern';
      const arrPole = isCharcoal ? gCharcoal : (isWhitePole ? gWhiteRail : gSilver);
      const sideW = Number.isFinite(spec.sideBeltWidth) ? spec.sideBeltWidth : 2.4;

      // Sample continuous y along the run so medians & hedges follow exact road slopes without step lips
      const sampleYs = samples.map((s) => sampleOuterY(s.x, s.z));

      for (let i = 0; i + 1 < samples.length; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        if (Math.floor(mx / CELL) !== gx || Math.floor(mz / CELL) !== gz) continue;
        if (inCut(spec, mx, mz, a.tx, a.tz)) {
          if (i % 3 === 0) {
            const kpTag = placement?.inKeepout?.(mx, mz, 2.0);
            const cutPoolKind = shouldEmitCutNightPool({
              inN0: inN0(mx, mz),
              inJunction: inJunctionCut(spec, mx, mz),
              inViaduct: inViaductCut(spec, mx, mz),
              inCompactKeepout: inCompactKeepout(mx, mz, 2.0),
              inLandmarkPad: inLandmarkPad(mx, mz),
              underpassLampPools: !!spec.underpassLampPools,
              hasHardKeepout: !!(kpTag && kpTag !== 'keepout'),
            });
            const allowCutPool = cutPoolKind === 'underpass'
              || (cutPoolKind === 'frontage'
                && (!Number.isFinite(spec.urbanLampsZ) || mz >= spec.urbanLampsZ)
                && (!Number.isFinite(spec.urbanLampsMaxZ) || mz <= spec.urbanLampsMaxZ));
            const baseY = cutPoolKind === 'underpass'
              ? window.__city?.heightAt?.(mx, mz)
              : (cutPoolKind === 'frontage' ? sampleOuterY(mx, mz) : NaN);
            if (cutPoolKind && allowCutPool && Number.isFinite(baseY)) {
              const isUnder = cutPoolKind === 'underpass';
              const ySampler = isUnder ? sampleUnderpassPoolY : samplePoolY;
              const upYaw = Math.atan2(b.x - a.x, b.z - a.z);
              const alongX = Math.sin(upYaw), alongZ = Math.cos(upYaw);
              const useCenterCut = a.paired && (spec.lampPos === 'center' || (spec.lampPos === 'auto' && resolveMedianKind(spec, mx, mz, a.sep) === 'green_belt'));
              if (useCenterCut) {
                const { cPoolH, cPoolK, cReach } = computeCenterLampPoolParams(a.sep);
                const tw = 0.35 * cPoolH;
                for (const dirSign of [1, -1]) {
                  const effYaw = dirSign > 0 ? upYaw : upYaw + Math.PI;
                  const peakX = mx + -Math.cos(effYaw) * (cReach + tw);
                  const peakZ = mz + Math.sin(effYaw) * (cReach + tw);
                  const py = ySampler(peakX, peakZ, alongX, alongZ, baseY) ?? (baseY + 0.08);
                  const ph = addLampPool(mx, py, mz, effYaw, { reach: cReach, h: cPoolH, k: cPoolK, double: false, warm: !!spec.warmLamp });
                  if (ph) poolHandles.push({ ph, x: peakX, z: peakZ, ax: alongX, az: alongZ, underpass: isUnder });
                }
              } else {
                const kerbOff = Math.max(2.2, a.outerOffset - 0.6);
                const upH = ((a.paired && a.sep >= 12) || a.outerOffset >= 12.0) ? 11.4 : 10.6;
                const tw = 0.35 * upH;
                for (const sd of [-1, 1]) {
                  const gxP = mx + a.nx * sd * kerbOff;
                  const gzP = mz + a.nz * sd * kerbOff;
                  const effYaw = sd > 0 ? upYaw + Math.PI : upYaw;
                  const peakX = gxP + -Math.cos(effYaw) * tw;
                  const peakZ = gzP + Math.sin(effYaw) * tw;
                  const py = ySampler(peakX, peakZ, alongX, alongZ, baseY) ?? (baseY + 0.08);
                  const ph = addLampPool(gxP, py, gzP, effYaw, { reach: 0, h: upH, k: 1.0, double: false, warm: !!spec.warmLamp });
                  if (ph) poolHandles.push({ ph, x: peakX, z: peakZ, ax: alongX, az: alongZ, underpass: isUnder });
                }
              }
            }
          }
          continue;
        }

        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 1.5 || segLen > 22) continue;
        const ya = sampleYs[i], yb = sampleYs[i + 1];
        if (ya === null || yb === null) { missedHeights++; continue; }
        const y = (ya + yb) * 0.5;
        const slopePitch = -Math.atan2(yb - ya, segLen);
        sawValidHeight = true;
        if (!probe) probe = [mx, mz, y];
        segCount++;

        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const mk = resolveMedianKind(spec, mx, mz, a.sep);
        const nx = a.nx, nz = a.nz;

        // Raise slightly (+0.26 m) for road-edge green belts; keep center green belt flush & smooth
        if (a.paired) {
          const innerGap = computePairedMedianGap(a.sep, a.outerOffset);
          const isCurbOrPlanter = mk === 'curb_median' || mk === 'planter_median';
          if (innerGap >= 0.8 && (mk === 'gold_fence' || mk === 'white_fence' || mk === 'green_fence' || mk === 'double_yellow' || isCurbOrPlanter)) {
            const patchW = Math.min(innerGap + 0.55, 11.5);
            const patchY = isCurbOrPlanter ? y + 0.11 : y + 0.02;
            const patchH = isCurbOrPlanter ? 0.08 : 0.04;
            addBox(gAsphaltPatch, patchW, patchH, segLen + 0.40, mx, patchY, mz, yaw, slopePitch);
          }
          if (mk === 'gold_fence') {
            addBox(gBase, 0.36, 0.14, segLen + 0.35, mx, y + 0.07, mz, yaw, slopePitch);
            addBox(gGold, 0.10, 0.10, segLen + 0.35, mx, y + 0.96, mz, yaw, slopePitch);
            addBox(gGold, 0.08, 0.08, segLen + 0.35, mx, y + 0.30, mz, yaw, slopePitch);
            for (let k = -1; k <= 1; k++) {
              const t = k * (segLen * 0.32);
              const py = ya + (yb - ya) * (0.5 + k * 0.32);
              addBox(gGold, 0.06, 0.72, 0.06, mx + a.tx * t, py + 0.62, mz + a.tz * t, yaw);
            }
          } else if (mk === 'white_fence') {
            addBox(gBase, 0.36, 0.14, segLen + 0.35, mx, y + 0.07, mz, yaw, slopePitch);
            addBox(gWhiteRail, 0.10, 0.10, segLen + 0.35, mx, y + 0.96, mz, yaw, slopePitch);
            addBox(gWhiteRail, 0.08, 0.08, segLen + 0.35, mx, y + 0.30, mz, yaw, slopePitch);
            for (let k = -1; k <= 1; k++) {
              const t = k * (segLen * 0.32);
              const py = ya + (yb - ya) * (0.5 + k * 0.32);
              addBox(gWhiteRail, 0.06, 0.72, 0.06, mx + a.tx * t, py + 0.62, mz + a.tz * t, yaw);
            }
          } else if (mk === 'green_fence') {
            addBox(gCurb, 0.42, 0.18, segLen + 0.35, mx, y + 0.09, mz, yaw, slopePitch);
            addBox(gGreenRail, 0.12, 0.22, segLen + 0.35, mx, y + 0.84, mz, yaw, slopePitch);
            addBox(gGreenRail, 0.10, 0.14, segLen + 0.35, mx, y + 0.46, mz, yaw, slopePitch);
            for (let k = -1; k <= 1; k++) {
              const t = k * (segLen * 0.32);
              const py = ya + (yb - ya) * (0.5 + k * 0.32);
              addBox(gGreenRail, 0.08, 0.78, 0.08, mx + a.tx * t, py + 0.56, mz + a.tz * t, yaw);
            }
          } else if (mk === 'green_belt') {
            const hSeg = Math.max(segLen, 8.2);
            const greenGap = computeEffectiveGreenGap(a.sep, a.outerOffset);
            const gx = mx + (a.gapDx || 0);
            const gz = mz + (a.gapDz || 0);
            if (greenGap > 2.6) {
              const curbW = Math.min(greenGap + 0.45, 12.6);
              addBox(gCurb, curbW, 0.18, hSeg + 0.35, gx, y + 0.09, gz, yaw, slopePitch);
              addBox(gHedge, Math.max(1.2, curbW - 0.36), 0.18, hSeg + 0.32, gx, y + 0.19, gz, yaw, slopePitch);
              const mw = Math.min(2.8, Math.max(1.8, greenGap * 0.38));
              addBox(gHedge, mw, 0.56, hSeg + 0.30, gx, y + 0.48, gz, yaw, slopePitch);
            } else {
              const mw = Math.min(2.6, Math.max(1.5, a.sep * 0.24));
              addBox(gCurb, mw, 0.22, hSeg + 0.35, gx, y + 0.11, gz, yaw, slopePitch);
              addBox(gHedge, mw - 0.38, 0.56, hSeg + 0.30, gx, y + 0.48, gz, yaw, slopePitch);
            }
            if ((spec.id === 'C01_airport_ave' || spec.id === 'C04_xueyuan_north_rd' || spec.id === 'C05_anyi_west_rd') && i % 4 === 2) {
              addSphere(gHedge, 0.56, 1.05, 0.85, 1.05, mx, y + 0.98, mz);
            }
            if (spec.id === 'E08_kangjie_north_rd' && i % 5 === 2) {
              coniferPts.push([mx, y - 0.06, mz, 0.88, 0.95]);
            }
          } else if (mk === 'curb_median') {
            addBox(gCurb, 1.6, 0.20, segLen + 0.35, mx, y + 0.10, mz, yaw, slopePitch);
            const cLineY = innerGap >= 0.8 ? y + 0.165 : y + 0.035;
            for (const dOff of [-0.95, 0.95]) {
              addBox(gYellowLine, 0.12, 0.03, segLen + 0.35, mx + nx * dOff, cLineY, mz + nz * dOff, yaw, slopePitch);
            }
          } else if (mk === 'planter_median') {
            addBox(gCurb, 1.5, 0.22, segLen + 0.35, mx, y + 0.11, mz, yaw, slopePitch);
            if (i % 3 === 1) {
              addCyl(gWhiteWash, 0.36, 0.24, 0.72, 8, mx, y + 0.58, mz);
              addSphere(gPinkFlower, 0.46, 1.0, 0.72, 1.0, mx, y + 1.05, mz);
            }
          } else if (mk === 'double_yellow') {
            const yLineY = innerGap >= 0.8 ? y + 0.055 : y + 0.035;
            for (const dOff of [-0.14, 0.14]) {
              addBox(gYellowLine, 0.14, 0.03, segLen + 0.35, mx + nx * dOff, yLineY, mz + nz * dOff, yaw, slopePitch);
            }
          }
        } else if (mk === 'double_yellow' && (a.outerOffset >= 6.5 || (spec.forceCenterYellow && a.outerOffset >= 4.5))) {
          if (spec.forceCenterYellow) {
            addBox(gAsphaltPatch, 0.24, 0.022, segLen + 0.12, mx, y + 0.032, mz, yaw, slopePitch);
          }
          for (const dOff of [-0.14, 0.14]) {
            addBox(gYellowLine, 0.14, 0.028, segLen + 0.08, mx + nx * dOff, y + 0.045, mz + nz * dOff, yaw, slopePitch);
          }
        }

        // 2. Side green belts OR 1-slab bollards + outer park-setback hedge + brick-red bike lane
        const hasSideBelt = sideW > 0;
        const beltOff = a.outerOffset + sideW * 0.55 + 0.55;
        for (const sd of [-1, 1]) {
          if (hasSideBelt) {
            const sx = mx + nx * sd * beltOff;
            const sz = mz + nz * sd * beltOff;
            if (!hitsBuilding(sx, sz, y, 0.9) && !inCrossRoad(sx, sz, spec.roadName, 2.2, a.tx, a.tz)) {
              addBox(gCurb, sideW, 0.24, segLen + 0.35, sx, y + 0.12, sz, yaw, slopePitch);
              addBox(gHedge, Math.max(0.9, sideW - 0.55), 0.62, segLen + 0.30, sx, y + 0.52, sz, yaw, slopePitch);
              if (spec.sideGuardrail === 'green_white_arch') {
                const rx = mx + nx * sd * (a.outerOffset + 0.50);
                const rz = mz + nz * sd * (a.outerOffset + 0.50);
                addBox(gGreenRail, 0.07, 0.68, segLen + 0.25, rx, y + 0.52, rz, yaw, slopePitch);
                addBox(gWhiteRail, 0.10, 0.08, segLen + 0.25, rx, y + 0.88, rz, yaw, slopePitch);
              } else if (spec.sideGuardrail === 'burgundy_ornate') {
                const rx = mx + nx * sd * (a.outerOffset + sideW + 1.05);
                const rz = mz + nz * sd * (a.outerOffset + sideW + 1.05);
                addBox(gBurgundyRail, 0.08, 0.72, segLen + 0.25, rx, y + 0.54, rz, yaw, slopePitch);
                addBox(gGold, 0.10, 0.06, segLen + 0.25, rx, y + 0.92, rz, yaw, slopePitch);
              } else if (spec.sideGuardrail === 'gold_side_fence' && mz < -5800) {
                const rx = mx + nx * sd * (a.outerOffset + 0.50);
                const rz = mz + nz * sd * (a.outerOffset + 0.50);
                addBox(gBase, 0.28, 0.12, segLen + 0.25, rx, y + 0.06, rz, yaw, slopePitch);
                addBox(gGold, 0.08, 0.08, segLen + 0.25, rx, y + 0.88, rz, yaw, slopePitch);
                addBox(gGold, 0.07, 0.07, segLen + 0.25, rx, y + 0.28, rz, yaw, slopePitch);
                if (i % 2 === 0) addBox(gGold, 0.055, 0.64, 0.055, rx, y + 0.56, rz, yaw);
              } else if (spec.sideGuardrail === 'silver_wbeam') {
                const rx = mx + nx * sd * (a.outerOffset + 0.45);
                const rz = mz + nz * sd * (a.outerOffset + 0.45);
                addBox(gSilver, 0.08, 0.28, segLen + 0.25, rx, y + 0.62, rz, yaw, slopePitch);
                if (i % 2 === 0) addBox(gSilver, 0.07, 0.66, 0.07, rx, y + 0.33, rz, yaw);
              } else if (spec.sideGuardrail === 'charcoal_low_rail') {
                const rx = mx + nx * sd * (a.outerOffset + 0.48);
                const rz = mz + nz * sd * (a.outerOffset + 0.48);
                addBox(gCharcoal, 0.07, 0.08, segLen + 0.25, rx, y + 0.72, rz, yaw, slopePitch);
                addBox(gCharcoal, 0.06, 0.06, segLen + 0.25, rx, y + 0.34, rz, yaw, slopePitch);
                if (i % 2 === 0) addBox(gCharcoal, 0.06, 0.74, 0.06, rx, y + 0.37, rz, yaw);
              }
              if (spec.fudanBollards && i % 3 === 0) {
                const bx = mx + nx * sd * (a.outerOffset + 0.40);
                const bz = mz + nz * sd * (a.outerOffset + 0.40);
                addCyl(i % 6 === 0 ? gOrangePost : gBollard, 0.14, 0.16, 0.72, 8, bx, y + 0.36, bz);
              }
              if (spec.orangeBollards && mz > -4621 && i % 3 === 0) {
                const bx = mx + nx * sd * (a.outerOffset + 0.38);
                const bz = mz + nz * sd * (a.outerOffset + 0.38);
                addCyl(gOrangePost, 0.06, 0.07, 0.76, 6, bx, y + 0.38, bz);
              }
              if (spec.yellowBollards && i % 3 === 0) {
                const bx = mx + nx * sd * (a.outerOffset + 0.38);
                const bz = mz + nz * sd * (a.outerOffset + 0.38);
                addCyl(gYellowPost, 0.06, 0.07, 0.76, 6, bx, y + 0.38, bz);
              }
              if (spec.yingbinBollards && i % 2 === 0) {
                const bx = mx + nx * sd * (a.outerOffset + 0.42);
                const bz = mz + nz * sd * (a.outerOffset + 0.42);
                if (i % 4 === 0) addCyl(gYellowPost, 0.065, 0.075, 0.78, 6, bx, y + 0.39, bz);
                else addSphere(gBollard, 0.24, 1.0, 1.0, 1.0, bx, y + 0.24, bz);
              }
              if (spec.dualToneHedge && i % 2 === 1) {
                const rx = mx + nx * sd * (beltOff - sideW * 0.22);
                const rz = mz + nz * sd * (beltOff - sideW * 0.22);
                addBox(gRedShrub, 0.65, 0.56, segLen + 0.28, rx, y + 0.54, rz, yaw, slopePitch);
              }
              if (i % 5 === 2 && segHash(sx, sz) > 0.55) {
                addSphere(gRedShrub, 0.44, 1.05, 0.60, 1.0, sx, y + 0.88, sz);
              }
            }
            // Extra outer setback green buffer along sparse Area A frontages (学苑路 / 禹西路)
            if ((spec.id === 'E01_xueyuan_rd' || spec.id === 'E04_yuxi_rd') && i % 3 === 0) {
              const ox = mx + nx * sd * (a.outerOffset + sideW + 3.4);
              const oz = mz + nz * sd * (a.outerOffset + sideW + 3.4);
              if (!hitsBuilding(ox, oz, y, 1.4) && !inCrossRoad(ox, oz, spec.roadName, 2.6, a.tx, a.tz)) {
                addBox(gHedge, 2.4, 0.42, segLen + 1.2, ox, y + 0.21, oz, yaw, slopePitch);
              }
            }
          } else if (spec.oneSlabBollards) {
            if (i % 2 === 0) {
              const bx = mx + nx * sd * (a.outerOffset + 0.45);
              const bz = mz + nz * sd * (a.outerOffset + 0.45);
              if (!hitsBuilding(bx, bz, y, 0.5) && !inCrossRoad(bx, bz, spec.roadName, 2.0, a.tx, a.tz)) {
                addCyl(gCharcoal, 0.06, 0.07, 0.72, 6, bx, y + 0.36, bz);
              }
            }
            const hx = mx + nx * sd * (a.outerOffset + 4.5);
            const hz = mz + nz * sd * (a.outerOffset + 4.5);
            if (!hitsBuilding(hx, hz, y, 1.2) && !inCrossRoad(hx, hz, spec.roadName, 2.4, a.tx, a.tz)) {
              addBox(gCurb, 2.2, 0.20, segLen + 0.35, hx, y + 0.10, hz, yaw, slopePitch);
              addBox(gHedge, 1.75, 0.56, segLen + 0.30, hx, y + 0.44, hz, yaw, slopePitch);
            }
          } else if (spec.yuntongPosts && i % 3 === 0) {
            const bx = mx + nx * sd * (a.outerOffset + 0.55);
            const bz = mz + nz * sd * (a.outerOffset + 0.55);
            if (!hitsBuilding(bx, bz, y, 0.5) && !inCrossRoad(bx, bz, spec.roadName, 2.0, a.tx, a.tz)) {
              addCyl(i % 6 === 0 ? gOrangePost : gWhiteRail, 0.08, 0.09, 0.78, 6, bx, y + 0.39, bz);
            }
          } else if (spec.sidePlanters && i % 2 === 0) {
            const px = mx + nx * sd * (a.outerOffset + 1.45);
            const pz = mz + nz * sd * (a.outerOffset + 1.45);
            const pyPl = sampleOuterY(px, pz) ?? y;
            if (!hitsBuilding(px, pz, pyPl, 0.75) && !inCrossRoad(px, pz, spec.roadName, 2.4, a.tx, a.tz)) {
              addBox(gCurb, 0.72, 0.46, 1.85, px, pyPl + 0.23, pz, yaw, slopePitch);
              addBox(gHedge, 0.56, 0.34, 1.65, px, pyPl + 0.54, pz, yaw, slopePitch);
              const flowerArr = (i % 4 === 0) ? gPinkFlower : gRedShrub;
              for (const fOff of [-0.46, 0.46]) {
                addSphere(flowerArr, 0.22, 1.15, 0.72, 1.15, px + a.tx * fOff, pyPl + 0.74, pz + a.tz * fOff);
              }
            }
          }

          const wantRedBike = spec.bikeLane === 'full_red'
            || (spec.bikeLane === 'west_red' && nx * sd < 0)
            || (spec.bikeLane === 'north_red' && mz < -5800);
          if (wantRedBike) {
            const bx = mx + nx * sd * (a.outerOffset - 1.10);
            const bz = mz + nz * sd * (a.outerOffset - 1.10);
            const by = sampleOuterY(bx, bz) ?? y;
            addBox(gRedLane, 2.1, 0.03, segLen + 0.35, bx, by + 0.035, bz, yaw, slopePitch);
            if (spec.bikeLane === 'full_red' && i % 2 === 0) {
              const px = mx + nx * sd * (a.outerOffset - 2.20);
              const pz = mz + nz * sd * (a.outerOffset - 2.20);
              const pyP = sampleOuterY(px, pz) ?? by;
              if (spec.bikePosts === 'stone_bollard') {
                if (i % 4 === 0) addCyl(gBollard, 0.16, 0.18, 0.68, 8, px, pyP + 0.34, pz);
              } else {
                addCyl(gYellowPost, 0.055, 0.065, 0.72, 6, px, pyP + 0.36, pz);
              }
            }
          }
        }

        // 2b. High-voltage steel lattice transmission pylons along outer setback (inward-tapered open lattice)
        if (spec.hvPylons && (spec.id !== 'C05_anyi_west_rd' || mz < -6200) && (spec.id !== 'F01_gongnong_east_st' || mx > 340) && (spec.id !== 'G02_baiyuan_east_st' || mx > 6100) && i % 15 === 3) {
          const px = mx + nx * (a.outerOffset + sideW + 9.0);
          const pz = mz + nz * (a.outerOffset + sideW + 9.0);
          if (!hitsBuilding(px, pz, y, 2.2) && !inCrossRoad(px, pz, spec.roadName, 3.0, a.tx, a.tz)) {
            const py = sampleOuterY(px, pz) ?? y;
            const towerH = 27.0, rBot = 1.75, rTop = 0.55;
            const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
            const legMid = (rBot + rTop) * 0.5;
            const leanAng = Math.atan2(rBot - rTop, towerH);
            const legLen = Math.hypot(towerH, rBot - rTop);
            // 4 inward-tapering corner legs aligned to tower yaw (forms crisp pyramid lattice)
            for (const sx of [-1, 1]) {
              for (const sz of [-1, 1]) {
                const lx = sx * legMid, lz = sz * legMid;
                const wx = px + lx * cosY + lz * sinY;
                const wz = pz - lx * sinY + lz * cosY;
                addCyl(gSilver, 0.08, 0.14, legLen, 4, wx, py + towerH * 0.5, wz, sz * -leanAng, yaw, sx * leanAng);
              }
            }
            // Open 4-bar steel perimeter lattice rings (replaces solid tabletop slabs)
            for (const by of [6.5, 12.5, 18.5, 24.0]) {
              const rw = rBot + (rTop - rBot) * (by / towerH);
              const span = rw * 2;
              for (const sd of [-1, 1]) {
                const wxZ = px + sd * rw * sinY, wzZ = pz + sd * rw * cosY;
                addBox(gSilver, span, 0.13, 0.13, wxZ, py + by, wzZ, yaw);
                const wxX = px + sd * rw * cosY, wzX = pz - sd * rw * sinY;
                addBox(gSilver, 0.13, 0.13, span, wxX, py + by, wzX, yaw);
              }
            }
            // Slender tapered cross-arms + hanging insulator stubs
            for (const [ay, armLen] of [[18.8, 8.6], [22.8, 10.6], [26.4, 8.2]]) {
              addBox(gSilver, armLen, 0.22, 0.24, px, py + ay, pz, yaw);
              for (const sd of [-1, 1]) {
                const tip = armLen * 0.48 * sd;
                addCyl(gSilver, 0.06, 0.06, 0.85, 5, px + tip * cosY, py + ay - 0.52, pz - tip * sinY);
              }
            }
          }
        }

        // 3. Street lamps (center dual-arm on green median OR side Y/T/single arms)
        const useCenterLamp = a.paired && (spec.lampPos === 'center' || (spec.lampPos === 'auto' && (mk === 'green_belt' || mk === 'curb_median' || mk === 'planter_median')));
        const baseLampStyle = spec.lampStyle === 'silver_t_or_single'
          ? (mz > -5200 ? 'silver_t_flat' : 'silver_single_warm')
          : spec.lampStyle;
        const effLampStyle = isNearOuterGantry(spec, mx, mz, 28) ? 'pool_only' : baseLampStyle;
        const allowLamp = (!Number.isFinite(spec.urbanLampsZ) || mz >= spec.urbanLampsZ)
          && (!Number.isFinite(spec.urbanLampsMaxZ) || mz <= spec.urbanLampsMaxZ);
        if (useCenterLamp && allowLamp) {
          if (i % 4 === 0) {
            const { cPoolH, cPoolK, cReach } = computeCenterLampPoolParams(a.sep);
            pushLampGeo(effLampStyle, true, mx, y, mz, yaw, 0.48, mx, y, mz, arrPole, gGlow, poolHandles, cPoolK, cPoolH, yaw, true, !!spec.warmLamp, cReach, gLantern, gGreenRail);
            lampCount++;
          }
        } else if (allowLamp && i % 4 === 0) {
          const latBase = hasSideBelt ? (a.outerOffset + sideW * 0.45 + 0.55) : (a.outerOffset + 1.15);
          const wide = (a.paired && a.sep >= 12) || a.outerOffset >= 12.0;
          const poolH = wide ? 11.4 : 10.6;
          const poolK = wide ? 1.0 : 0.92;
          const kerbOff = Math.max(2.2, a.outerOffset - 0.6);
          for (const sd of [-1, 1]) {
            const lx = mx + nx * sd * latBase;
            const lz = mz + nz * sd * latBase;
            if (!hitsBuilding(lx, lz, y, 0.6) && !inCrossRoad(lx, lz, spec.roadName, 2.2, a.tx, a.tz)) {
              const poolYaw = sd > 0 ? yaw + Math.PI : yaw;
              const gxP = mx + nx * sd * kerbOff;
              const gzP = mz + nz * sd * kerbOff;
              pushLampGeo(effLampStyle, false, lx, y, lz, yaw, 0.48, gxP, y, gzP, arrPole, gGlow, poolHandles, poolK, poolH, poolYaw, false, !!spec.warmLamp, 0.6, gLantern, gGreenRail);
              lampCount++;
            }
          }
        }

        // 4. Street trees matched to verified real-photo species palettes
        const treeStride = (spec.treePalette === 'suburban_sparse' || spec.treePalette === 'plane_whitewash_sparse')
          ? 4
          : ((spec.treePalette === 'park_dense' || spec.treePalette === 'cypress_dense') ? 2 : 3);
        if (spec.treePalette !== 'none' && i % treeStride === 1) {
          const treeOff = (hasSideBelt ? (a.outerOffset + sideW * 0.55 + 0.55) : (a.outerOffset + 1.8)) + (spec.treeExtraOffset || 0);
          for (const sd of [-1, 1]) {
            const tx = mx + nx * sd * treeOff;
            const tz = mz + nz * sd * treeOff;
            if (hitsBuilding(tx, tz, y, 1.1) || inCrossRoad(tx, tz, spec.roadName, 2.2, a.tx, a.tz)) continue;
            const h = segHash(tx, tz);
            if (spec.treePalette === 'cedar_broadleaf' && h < 0.38) {
              coniferPts.push([tx, y - 0.08, tz, 1.05 + h * 0.22, 1.02 + h * 0.25]);
            } else if (spec.treePalette === 'cedar_plum_broadleaf' && h < 0.32) {
              coniferPts.push([tx, y - 0.08, tz, 0.96 + h * 0.20, 0.96 + h * 0.22]);
            } else if (spec.treePalette === 'cedar_plum_broadleaf' && h > 0.72) {
              plumPts.push([tx, y - 0.08, tz, 0.86 + h * 0.16]);
            } else if (spec.treePalette === 'broadleaf_poplar_cypress' && h < 0.30) {
              coniferPts.push([tx, y - 0.08, tz, 0.58 + h * 0.14, 1.05 + h * 0.20]);
            } else if (spec.treePalette === 'broadleaf_pine_sphere' && h < 0.28) {
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              coniferPts.push([tx, y - 0.08, tz, 0.86 + h * 0.16, 0.72 + h * 0.15]);
              addSphere(gHedge, 0.65, 1.1, 0.8, 1.1, tx + a.tx * 1.4, y + 0.65, tz + a.tz * 1.4);
            } else if (spec.treePalette === 'broadleaf_pine_sphere') {
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              broadleafPts.push([tx, y - 0.08, tz, 1.05 + h * 0.22]);
            } else if ((spec.treePalette === 'broadleaf_cypress' || spec.treePalette === 'broadleaf_cypress_plum') && h < 0.30) {
              coniferPts.push([tx, y - 0.08, tz, 0.52 + h * 0.12, 0.88 + h * 0.18]);
            } else if (spec.treePalette === 'cypress_plum_broadleaf' && h < 0.42) {
              // Prominent spire juniper/cypress rows (条山街)
              coniferPts.push([tx, y - 0.08, tz, 0.58 + h * 0.14, 1.02 + h * 0.20]);
            } else if ((spec.treePalette === 'broadleaf_cypress_plum' || spec.treePalette === 'cypress_plum_broadleaf') && h > 0.72) {
              plumPts.push([tx, y - 0.08, tz, 0.86 + h * 0.16]);
            } else if (spec.treePalette === 'broadleaf_plum' && h > 0.58) {
              // Purple-leaf plum avenue accent (中银北路)
              plumPts.push([tx, y - 0.08, tz, 0.86 + h * 0.16]);
            } else if (spec.treePalette === 'cypress_dense') {
              coniferPts.push([tx, y - 0.08, tz, 0.68 + h * 0.16, 0.85 + h * 0.18]);
              if (i % 4 === 1) addSphere(gHedge, 0.65, 1.1, 0.75, 1.0, tx + a.tx * 1.6, y + 0.55, tz + a.tz * 1.6);
            } else if (spec.treePalette === 'plane_whitewash_sparse') {
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              addCyl(gWhiteWash, 0.17, 0.21, 1.25, 7, tx, y + 0.625, tz);
              broadleafPts.push([tx, y - 0.08, tz, 1.08 + h * 0.22]);
            } else if (spec.treePalette === 'plane_whitewash_cedar' && h < 0.26) {
              coniferPts.push([tx, y - 0.08, tz, 0.96 + h * 0.20, 0.96 + h * 0.22]);
            } else if (spec.treePalette === 'plane_whitewash_cedar') {
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              addCyl(gWhiteWash, 0.17, 0.21, 1.25, 7, tx, y + 0.625, tz);
              broadleafPts.push([tx, y - 0.08, tz, 1.12 + h * 0.22]);
            } else if (spec.treePalette === 'broadleaf_pit') {
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              broadleafPts.push([tx, y - 0.08, tz, 1.05 + h * 0.22]);
            } else if (spec.treePalette === 'plane_whitewash_redband') {
              // Square granite pit + 1.15m whitewashed lower trunk + crisp red top ring band (司马温公路法桐)
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              addCyl(gWhiteWash, 0.17, 0.21, 1.15, 7, tx, y + 0.575, tz);
              addCyl(gRedBand, 0.175, 0.18, 0.14, 7, tx, y + 1.22, tz);
              broadleafPts.push([tx, y - 0.08, tz, 1.12 + h * 0.22]);
            } else if (spec.treePalette === 'plane_whitewash') {
              // Square granite pit + 1.25m whitewashed lower trunk (人民北路法桐)
              addBox(gCurb, 1.6, 0.14, 1.6, tx, y + 0.07, tz, yaw);
              addCyl(gWhiteWash, 0.17, 0.21, 1.25, 7, tx, y + 0.625, tz);
              broadleafPts.push([tx, y - 0.08, tz, 1.12 + h * 0.22]);
            } else {
              broadleafPts.push([tx, y - 0.08, tz, spec.treePalette === 'park_dense' ? 1.15 + h * 0.3 : 1.0 + h * 0.22]);
            }
          }
        }
      }
    }

    // 5. Special junction treatments (brick-red bike crossings at 禹西路×铺安街 & 学苑路 crossings)
    const specialJunctions = [[2820, -3217], [2676, -1935], [2828, -1589], [3257, -2243]];
    for (const [jx, jz] of specialJunctions) {
      if (jx < x0 || jx >= x1 || jz < z0 || jz >= z1) continue;
      const jy = sampleOuterY(jx, jz);
      if (jy === null) continue;
      sawValidHeight = true;
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI * 0.5 + 0.42;
        const cx = jx + Math.sin(a) * 18.5;
        const cz = jz + Math.cos(a) * 18.5;
        const cjy = sampleOuterY(cx, cz) ?? jy;
        addBox(gRedLane, 3.2, 0.035, 18.0, cx, cjy + 0.035, cz, a + Math.PI * 0.5);
        for (const sd of [-1, 1]) {
          const pxB = cx + Math.cos(a) * sd * 8.2;
          const pzB = cz - Math.sin(a) * sd * 8.2;
          const pjy = sampleOuterY(pxB, pzB) ?? cjy;
          addCyl(gBollard, 0.22, 0.22, 0.72, 8, pxB, pjy + 0.36, pzB);
        }
      }
    }

    if (!sawValidHeight || (!segCount && !gRedLane.length)) return null;

    const grp = new THREE.Group();
    grp.name = `outer-corridor-cell-${key}`;
    const addMerged = (arr, mat, castShadow = false) => {
      if (!arr.length) return;
      const mg = mergeGeometries(arr);
      arr.forEach((g) => g.dispose());
      if (!mg) return;
      const m = new THREE.Mesh(mg, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
    };
    addMerged(gCurb, mats.curb);
    addMerged(gGold, mats.goldFence);
    addMerged(gBase, mats.fenceBase);
    addMerged(gGreenRail, mats.greenRail);
    addMerged(gWhiteRail, mats.whiteRail);
    addMerged(gYellowLine, mats.yellowLine);
    addMerged(gRedLane, mats.redLane);
    addMerged(gAsphaltPatch, mats.asphaltPatch);
    addMerged(gYellowPost, mats.yellowPost);
    addMerged(gHedge, mats.hedge);
    addMerged(gRedShrub, mats.redShrub);
    addMerged(gTrunk, mats.trunk);
    addMerged(gCedar, mats.cedar);
    addMerged(gPlum, mats.plum);
    addMerged(gSilver, mats.silverPole);
    addMerged(gCharcoal, mats.charcoalPole);
    addMerged(gGlow, mats.lampGlow);
    addMerged(gBollard, mats.stoneBollard);
    addMerged(gWhiteWash, mats.whitewash);
    addMerged(gOrangePost, mats.orangePost);
    addMerged(gBurgundyRail, mats.burgundyRail);
    addMerged(gPinkFlower, mats.pinkFlower);
    addMerged(gLantern, mats.lanternRed);
    addMerged(gRedBand, mats.redDeck);

    if (broadleafPts.length) {
      const tg = createClusteredTreeGroup(broadleafPts, {
        name: `outer-corr-trees-${key}`,
        seed: (Math.abs(gx * 97 + gz * 53) & 65535) || 77,
        noAO: true,
        receiveShadow: false,
      });
      if (tg) grp.add(tg);
    }
    if (coniferPts.length) {
      const cg = createConiferTreeGroup(coniferPts, {
        name: `outer-corr-conifers-${key}`,
        seed: (Math.abs(gx * 131 + gz * 71) & 65535) || 211,
        noAO: true,
        receiveShadow: false,
      });
      if (cg) grp.add(cg);
    }
    if (plumPts.length) {
      const pg = createClusteredTreeGroup(plumPts, {
        name: `outer-corr-plums-${key}`,
        scaleMul: 0.78,
        tones: [0x5e2b3a, 0x6d3344, 0x4f2330, 0x7a3b4c],
        seed: (Math.abs(gx * 157 + gz * 89) & 65535) || 307,
        noAO: true,
        receiveShadow: false,
      });
      if (pg) grp.add(pg);
    }

    // One-time static streetscape props (Chinese bus shelters, monolith walls, red ped overpass, street name signs)
    for (const spec of specs) {
      if (spec.pedOverpass && !staticFeaturesDone.has(spec.pedOverpass.id)) {
        const po = spec.pedOverpass;
        if (po.x >= x0 && po.x < x1 && po.z >= z0 && po.z < z1) {
          const py = sampleOuterY(po.x, po.z);
          if (py !== null) {
            staticFeaturesDone.add(po.id);
            const span = po.span || 24.0;
            const halfSpan = span * 0.5;
            const og = new THREE.Group();
            og.name = po.id;
            og.position.set(po.x, py, po.z);
            og.rotation.y = po.yaw || 0;
            const isWing = po.style === 'desheng_wing';
            const isGlass = po.style === 'hanxin_glass';
            const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.55, 3.8), mats.redDeck);
            deck.position.y = 5.6;
            og.add(deck);
            for (const sz of [-1.82, 1.82]) {
              const rail = new THREE.Mesh(new THREE.BoxGeometry(span, isGlass ? 0.14 : 1.1, 0.12), isWing ? mats.silverPole : (isGlass ? mats.silverPole : mats.charcoalPole));
              rail.position.set(0, isGlass ? 6.90 : 6.42, sz);
              const strip = new THREE.Mesh(new THREE.BoxGeometry(span - 0.4, 0.12, 0.18), isWing ? mats.cyanBridgeGlow : mats.bridgeGlow);
              strip.position.set(0, 5.32, sz);
              og.add(rail, strip);
              if (isGlass) {
                const botRail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.14), mats.silverPole);
                botRail.position.set(0, 5.92, sz);
                og.add(botRail);
                for (let mxOff = -halfSpan + 1.4; mxOff <= halfSpan - 1.0; mxOff += 2.8) {
                  const mull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.02, 0.10), mats.whiteRail);
                  mull.position.set(mxOff, 6.41, sz);
                  og.add(mull);
                }
              }
              if (isWing) {
                const arch = new THREE.Mesh(new THREE.BoxGeometry(span * 0.72, 0.42, 0.24), mats.silverPole);
                arch.position.set(0, 8.85, sz * 1.15);
                const archGlow = new THREE.Mesh(new THREE.BoxGeometry(span * 0.70, 0.10, 0.26), mats.cyanBridgeGlow);
                archGlow.position.set(0, 8.60, sz * 1.15);
                og.add(arch, archGlow);
                for (const sd of [-1, 1]) {
                  const strut = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 0.22), mats.silverPole);
                  strut.position.set(sd * (span * 0.36 + 1.8), 7.25, sz * 1.08);
                  strut.rotation.z = sd * -0.52;
                  og.add(strut);
                }
              }
            }
            const railMat = (isWing || isGlass) ? mats.silverPole : mats.charcoalPole;
            const stairSlope = Math.atan2(5.6, 10.4);
            for (const sx of [-(halfSpan - 0.9), halfSpan - 0.9]) {
              const sideSign = sx < 0 ? -1 : 1;
              const stairX = sx + sideSign * 1.3;
              const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 5.6, 8), isWing ? mats.silverPole : mats.charcoalPole);
              pier.position.set(sx, 2.8, 0);
              const landing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.44, 3.6), mats.redDeck);
              landing.position.set(stairX, 5.6, 0);
              const stair = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 11.8), mats.redDeck);
              stair.position.set(stairX, 2.8, 6.8);
              stair.rotation.x = stairSlope;
              const midPier = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 8), isWing ? mats.silverPole : mats.charcoalPole);
              midPier.position.set(stairX, 1.4, 6.8);
              og.add(pier, landing, stair, midPier);
              for (const rx of [-1.04, 1.04]) {
                const hRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.96, 11.8), railMat);
                hRail.position.set(stairX + rx, 3.35, 6.8);
                hRail.rotation.x = stairSlope;
                og.add(hRail);
              }
            }
            root.add(og);
          }
        }
      }

      for (const gt of spec.gantries || []) {
        if (staticFeaturesDone.has(gt.id)) continue;
        if (gt.x < x0 || gt.x >= x1 || gt.z < z0 || gt.z >= z1) continue;
        const gy = sampleOuterY(gt.x, gt.z);
        if (gy === null) continue;
        staticFeaturesDone.add(gt.id);
        const span = gt.span || 35.0;
        const halfS = span * 0.5;
        const gg = new THREE.Group();
        gg.name = gt.id;
        gg.position.set(gt.x, gy, gt.z);
        gg.rotation.y = gt.yaw || 0;
        const isRedArch = gt.style === 'nightmarket_red';
        for (const sx of [-halfS, halfS]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.6, 8), isRedArch ? mats.shelterRed : mats.silverPole);
          post.position.set(sx, 4.3, 0);
          gg.add(post);
        }
        const beamTop = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.34, 0.42), mats.silverPole);
        beamTop.position.set(0, 8.35, 0);
        const beamBot = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.34, 0.42), mats.silverPole);
        beamBot.position.set(0, 6.75, 0);
        gg.add(beamTop, beamBot);
        const tex = makeGantryTex(gt.title, gt.sub, gt.style);
        if (tex) {
          const sm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: isRedArch ? 0xffd28a : 0xdceeff, emissiveIntensity: 0.08, roughness: 0.35 });
          nightMats.push({ mat: sm, maxI: isRedArch ? 1.05 : 0.72 });
          const board = new THREE.Mesh(new THREE.BoxGeometry(Math.min(18.0, span * 0.56), 2.8, 0.22), [mats.silverPole, mats.silverPole, mats.silverPole, mats.silverPole, sm, sm]);
          board.position.set(0, 7.55, 0);
          gg.add(board);
        }
        root.add(gg);
      }

      for (const it of spec.islandTotems || []) {
        if (staticFeaturesDone.has(it.id)) continue;
        if (it.x < x0 || it.x >= x1 || it.z < z0 || it.z >= z1) continue;
        const iy = sampleOuterY(it.x, it.z);
        if (iy === null) continue;
        staticFeaturesDone.add(it.id);
        const ig = new THREE.Group();
        ig.name = it.id;
        ig.position.set(it.x, iy, it.z);
        ig.rotation.y = it.yaw || 0;
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.36, 12), mats.curb);
        plinth.position.y = 0.18;
        const lawn = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.18, 12), mats.hedge);
        lawn.position.y = 0.40;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.2, 1.35), mats.blueSculpture);
        pillar.position.set(-0.35, 2.4, 0);
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 0.68), mats.whiteRail);
        ribbon.position.set(0.25, 2.1, 0.25);
        ribbon.rotation.z = -0.22;
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), mats.cedar);
        bush.scale.set(1.2, 0.72, 1.0);
        bush.position.set(1.15, 0.85, -0.55);
        ig.add(plinth, lawn, pillar, ribbon, bush);
        root.add(ig);
      }

      for (const sh of spec.busShelters || []) {
        if (staticFeaturesDone.has(sh.id)) continue;
        if (sh.x < x0 || sh.x >= x1 || sh.z < z0 || sh.z >= z1) continue;
        const sy = sampleOuterY(sh.x, sh.z);
        if (sy === null) continue;
        staticFeaturesDone.add(sh.id);
        const sg = new THREE.Group();
        sg.position.set(sh.x, sy, sh.z);
        sg.rotation.y = sh.yaw ?? Math.atan2(0.86, -0.50);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 7.6), mats.shelterRoof);
        roof.position.y = 3.1;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 6.8), mats.shelterRed);
        back.position.set(1.0, 1.5, 0);
        const ad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 3.2), mats.shelterGlow);
        ad.position.set(0.92, 1.6, 0);
        sg.add(roof, back, ad);
        for (const pz of [-3.2, 3.2]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.1, 8), mats.shelterRed);
          col.position.set(-0.9, 1.55, pz);
          sg.add(col);
        }
        root.add(sg);
      }

      if (spec.monolith && !staticFeaturesDone.has(spec.monolith.id)) {
        const mo = spec.monolith;
        if (mo.x >= x0 && mo.x < x1 && mo.z >= z0 && mo.z < z1) {
          const my = sampleOuterY(mo.x, mo.z);
          if (my !== null) {
            staticFeaturesDone.add(mo.id);
            const mg = new THREE.Group();
            mg.position.set(mo.x, my, mo.z);
            mg.rotation.y = mo.style === 'dark_slate' ? -1.18 : 0.48;
            const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 1.5), mats.curb);
            base.position.y = 0.25;
            const wall = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.4, 0.72), mo.style === 'dark_slate' ? mats.charcoalPole : mats.stoneBollard);
            wall.position.y = 1.65;
            mg.add(base, wall);
            const tex = makeMonolithTex(mo.text, mo.sub, mo.style);
            if (tex) {
              const faceMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffe8c0, emissiveIntensity: 0.04, roughness: 0.4 });
              nightMats.push({ mat: faceMat, maxI: 0.55 });
              const f1 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1), faceMat);
              f1.position.set(0, 1.65, 0.37);
              const f2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1), faceMat);
              f2.rotation.y = Math.PI;
              f2.position.set(0, 1.65, -0.37);
              mg.add(f1, f2);
            }
            root.add(mg);
          }
        }
      }

      for (const sn of spec.streetNameSigns || []) {
        if (staticFeaturesDone.has(sn.id)) continue;
        if (sn.x < x0 || sn.x >= x1 || sn.z < z0 || sn.z >= z1) continue;
        const sy = sampleOuterY(sn.x, sn.z);
        if (sy === null) continue;
        staticFeaturesDone.add(sn.id);
        const sg = new THREE.Group();
        sg.position.set(sn.x, sy, sn.z);
        sg.rotation.y = sn.yaw ?? 0.42;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.0, 8), mats.signFrame);
        pole.position.y = 1.5;
        sg.add(pole);
        const tex = makeStreetSignTex(sn.title, sn.sub);
        if (tex) {
          const sm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xdceeff, emissiveIntensity: 0.06, roughness: 0.35 });
          nightMats.push({ mat: sm, maxI: 0.8 });
          const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.10), [mats.signFrame, mats.signFrame, mats.signFrame, mats.signFrame, sm, sm]);
          board.position.set(0.65, 2.8, 0);
          sg.add(board);
        }
        root.add(sg);
      }

      for (const [cx, cz, cr] of spec.junctionCuts || []) {
        if (!(cr >= 36) || inN0(cx, cz)) continue;
        if (cx < x0 || cx >= x1 || cz < z0 || cz >= z1) continue;
        if (emittedJunctionPools.some(([ex, ez]) => Math.hypot(cx - ex, cz - ez) < 36)) continue;
        const jy = sampleOuterY(cx, cz);
        if (jy === null) continue;
        const jCy = window.__city?.heightAt?.(cx, cz);
        const jSy = window.__yhSurfaceGroundAt?.(cx, cz);
        const jPools = computeJunctionLampPoolPositions(cx, cz, cr);
        const cornerYs = jPools.slice(1).map((jp) => sampleOuterY(jp.x, jp.z));
        emittedJunctionPools.push([cx, cz]);
        if (!isFlatAtGradeJunction(jCy, jSy, cornerYs)) continue;
        for (const jp of jPools) {
          const tw = 0.35 * jp.h;
          for (const dirSign of (jp.double ? [1, -1] : [1])) {
            const effYaw = dirSign > 0 ? jp.yaw : jp.yaw + Math.PI;
            const alongX = Math.sin(effYaw), alongZ = Math.cos(effYaw);
            const peakX = jp.x + -Math.cos(effYaw) * tw;
            const peakZ = jp.z + Math.sin(effYaw) * tw;
            const py = samplePoolY(peakX, peakZ, alongX, alongZ, jy) ?? (jy + 0.08);
            const ph = addLampPool(jp.x, py, jp.z, effYaw, { reach: 0, h: jp.h, k: jp.k, double: false, warm: !!spec.warmLamp });
            if (ph) poolHandles.push({ ph, x: peakX, z: peakZ, ax: alongX, az: alongZ });
          }
        }
      }
    }

    root.add(grp);
    if (grp.children.length) lighting?.register?.(grp);

    const entry = {
      gx, gz,
      cx: x0 + CELL * 0.5, cz: z0 + CELL * 0.5,
      grp, poolHandles,
      probeX: probe ? probe[0] : (x0 + CELL * 0.5),
      probeZ: probe ? probe[1] : (z0 + CELL * 0.5),
      probeY: probe ? probe[2] : 0,
      hasProbe: !!probe,
      missedHeights,
      builtLoads: (typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0),
      lastUsed: ++clockTick,
      segCount, lampCount,
    };
    built.set(key, entry);
    return entry;
  };

  const isOuterCam = () => {
    const cx = camera.position.x, cz = camera.position.z;
    return cz <= 1350 && !(cx >= n0x0 && cx <= n0x1 && cz >= n0z0 && cz <= n0z1);
  };
  const trafficHeightAt = createCachedHeightSampler(
    (wx, wz) => sampleOuterY(wx, wz) ?? (typeof window !== 'undefined' ? (window.__yhCityGroundAt?.(wx, wz) ?? 0) : 0),
    16,
    () => (typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0),
  );
  const outerTrafficTracks = buildOuterCorridorTrafficTracks(atlas.roads, specs, worldExtent, { maxTracks: 20 });
  const outerTraffic = outerTrafficTracks.length
    ? buildSuburbTraffic({
      tracks: outerTrafficTracks,
      count: 128,
      heightAt: trafficHeightAt,
      lift: 0.22,
      name: 'outer-corridor-traffic',
      seed: 9157,
    })
    : null;
  if (outerTraffic) {
    outerTraffic.group.visible = isOuterCam();
    root.add(outerTraffic.group);
    if (typeof window !== 'undefined') {
      window.__outerTrafficSamplePos = () => {
        const bodies = outerTraffic.group.children[0];
        if (!bodies?.isInstancedMesh || !bodies.instanceMatrix) return [];
        const arr = bodies.instanceMatrix.array;
        const out = [];
        for (let i = 0; i < bodies.count; i++) {
          const o = i * 16;
          out.push([arr[o + 12], arr[o + 13], arr[o + 14], Math.atan2(arr[o + 8], arr[o + 10])]);
        }
        return out;
      };
    }
    if (typeof setInterval !== 'undefined') {
      setInterval(() => { if (outerTraffic.group.visible) outerTraffic.update(0.08); }, 80);
    }
  }

  const updateGlobalStats = () => {
    let segs = 0, lamps = 0, visibleCells = 0;
    for (const e of built.values()) {
      segs += e.segCount;
      lamps += e.lampCount;
      if (e.grp.visible) visibleCells++;
    }
    window.__outerCorridorStats = { cells: built.size, visibleCells, runs: totalRuns, segs, lamps, traffic: outerTraffic ? 128 : 0 };
  };

  const evictFarIfNeeded = (cx, cz) => {
    if (built.size <= MAX_CACHED) return;
    const cands = [];
    for (const [k, e] of built) {
      if (Math.hypot(e.cx - cx, e.cz - cz) > EVICT_DIST) cands.push([e.lastUsed, k, e]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < cands.length && built.size > MAX_CACHED; i++) {
      const [, k, e] = cands[i];
      root.remove(e.grp);
      disposeGroup(e.grp);
      built.delete(k);
    }
  };

  const tick = () => {
    clockTick++;
    const cx = camera.position.x, cz = camera.position.z;
    const cgx = Math.floor(cx / CELL), cgz = Math.floor(cz / CELL);
    const wanted = [];
    for (let dx = -ACTIVE_R; dx <= ACTIVE_R; dx++) {
      for (let dz = -ACTIVE_R; dz <= ACTIVE_R; dz++) {
        if (dx * dx + dz * dz > 5) continue;
        const gx = cgx + dx, gz = cgz + dz, key = `${gx},${gz}`;
        if (!cellRuns.has(key)) continue;
        wanted.push([dx * dx + dz * dz, gx, gz, key]);
      }
    }
    wanted.sort((a, b) => a[0] - b[0]);

    let work = 0;
    const curLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0;
    for (const [, gx, gz, key] of wanted) {
      const cur = built.get(key);
      if (cur) {
        cur.lastUsed = clockTick;
        if (work < BUILDS_PER_TICK) {
          const ny = cur.hasProbe ? sampleOuterY(cur.probeX, cur.probeZ) : null;
          const elevSnapped = cur.hasProbe && ny !== null && Math.abs(ny - cur.probeY) > 0.12;
          const tileFilled = cur.missedHeights > 0 && curLoads !== cur.builtLoads;
          const loadsChanged = curLoads !== cur.builtLoads;
          if (loadsChanged || elevSnapped || tileFilled) {
            for (const rec of cur.poolHandles) {
              const py = rec.underpass
                ? sampleUnderpassPoolY(rec.x, rec.z, rec.ax, rec.az, null)
                : samplePoolY(rec.x, rec.z, rec.ax, rec.az, null);
              if (py !== null) updateLampPoolY(rec.ph, py);
            }
            cur.builtLoads = curLoads;
          }
          if (elevSnapped || tileFilled) {
            const carryPools = cur.poolHandles;
            root.remove(cur.grp);
            disposeGroup(cur.grp);
            built.delete(key);
            buildCell(gx, gz, carryPools);
            work++;
          }
        }
      } else if (work < BUILDS_PER_TICK) {
        if (buildCell(gx, gz)) work++;
      }
    }
    evictFarIfNeeded(cx, cz);
    for (const e of built.values()) e.grp.visible = Math.hypot(e.cx - cx, e.cz - cz) <= 1050;
    if (outerTraffic) outerTraffic.group.visible = isOuterCam();

    const sunDir = lighting?.su?.sunPosition?.value;
    if (sunDir) {
      const el = Math.asin(Math.max(-1, Math.min(1, sunDir.y / (Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1))));
      const n = THREE.MathUtils.smoothstep(-el, -0.035, 0.07);
      const lk = lighting?.lampK ?? 1;
      for (const e of nightMats) e.mat.emissiveIntensity = n * e.maxI * lk;
    }
    updateGlobalStats();
  };

  window.__syncOuterCorridors = tick;
  updateGlobalStats();
  tick();
  setInterval(tick, 800);
  return { root, tick };
}
