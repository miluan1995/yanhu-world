"""Semantic ground-coverage classes for the city ground raster.

IDs 1–10 come from ESA WorldCover 2021 v200; IDs 11–16 are OSM polygon/line
overlays. ID 0 is intentionally unknown/no-data (never silently "built-up").
The raster is a provenance layer, not a claim of cadastral parcel boundaries.
"""
CLASS_NAMES = {
    0: "unknown_or_nodata",
    1: "tree_cover",
    2: "shrubland",
    3: "grassland",
    4: "cropland",
    5: "built_up",
    6: "bare_or_sparse_vegetation",
    7: "snow_or_ice",
    8: "water",
    9: "wetland",
    10: "moss_or_lichen",
    11: "managed_green_space",
    12: "paved_open_space_or_parking",
    13: "major_road",
    14: "local_road",
    15: "pedestrian_or_unsealed_path",
    16: "rail",
}

WORLD_COVER = {
    10: 1,   # tree cover
    20: 2,   # shrubland
    30: 3,   # grassland
    40: 4,   # cropland
    50: 5,   # built-up
    60: 6,   # bare / sparse vegetation
    70: 7,   # snow / ice
    80: 8,   # permanent water bodies
    90: 9,   # herbaceous wetland
    95: 9,   # mangroves -> wetland class in this inland study area
    100: 10, # moss / lichen
}

OSM_LANDUSE = {
    "water": 8, "reservoir": 8, "basin": 8,
    "wood": 1, "forest": 1,
    "scrub": 2, "heath": 2,
    "grass": 3, "meadow": 3, "village_green": 3,
    "farmland": 4, "orchard": 4, "vineyard": 4, "plant_nursery": 4,
    "residential": 5, "commercial": 5, "industrial": 5, "retail": 5,
    "construction": 5, "railway": 5,
    "brownfield": 6, "quarry": 6, "landfill": 6, "sand": 6,
    "park": 11, "garden": 11, "pitch": 11, "playground": 11,
    "recreation_ground": 11, "cemetery": 11,
    "parking": 12,
}

MAJOR_HIGHWAYS = {
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
}
LOCAL_HIGHWAYS = {"residential", "unclassified", "living_street", "service"}
SOFT_HIGHWAYS = {"pedestrian", "footway", "path", "steps", "cycleway", "track"}


def worldcover_class_array(values):
    """Map WorldCover integer codes to semantic IDs; unsupported/0 codes stay unknown."""
    import numpy as np
    out = np.zeros(values.shape, dtype=np.uint8)
    for raw, semantic in WORLD_COVER.items():
        out[values == raw] = semantic
    return out


def osm_landuse_class(tags):
    """Return a semantic class for a tagged OSM polygon, or 0 if unsupported."""
    for key in ("natural", "leisure", "landuse", "amenity"):
        value = tags.get(key)
        if value in OSM_LANDUSE:
            return OSM_LANDUSE[value]
    if tags.get("natural") == "wetland":
        return 9
    return 0


def osm_road_class(highway, railway=None):
    if railway == "rail" or highway == "rail":
        return 16
    if highway in SOFT_HIGHWAYS:
        return 15
    if highway in MAJOR_HIGHWAYS:
        return 13
    if highway in LOCAL_HIGHWAYS:
        return 14
    return 0
