"""Load existing Yanhu World building facts without mutating source JSON."""
from __future__ import annotations
import json
import math
from pathlib import Path
from .schema import BuildingRecord

def _read(path):
    with Path(path).open("r", encoding="utf-8") as f:
        return json.load(f)

def _finite(value, label):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{label} must be finite")
    return number

def _style_id(encoded):
    try:
        return int(str(encoded), 36)
    except (TypeError, ValueError):
        raise ValueError(f"invalid facade style code: {encoded!r}")

def _archetype(style_name, is_shop):
    name = (style_name or "").lower()
    if is_shop and name in {"oldshop", "lane", "mall", "comm"}:
        return "residential_retail"
    return {
        "highrise": "residential_midrise",
        "oldshop": "detached_retail",
        "comm": "office",
        "school": "school",
        "hospital": "clinic",
        "industrial": "warehouse_industrial",
        "civic": "civic_public",
    }.get(name, "residential_midrise")

def load_building_record(building_id, buildings_path, facades_path, floors_path,
                         preset_path=None):
    """Join by stable ID and preserve explicit source/preset confidence."""
    buildings_doc = _read(buildings_path)
    facades_doc = _read(facades_path)
    floors_doc = _read(floors_path)
    buildings = buildings_doc.get("b")
    city = facades_doc.get("city")
    if not isinstance(buildings, list) or not isinstance(city, dict):
        raise ValueError("buildings.json must contain b[] and facades.json must contain city{}")
    # Current production schema packs style/shop flags into strings and stores
    # per-building colors as an array; n is a numeric record count, not an array.
    style_codes = city.get("s")
    colors = city.get("c")
    shops = city.get("shop")
    if not isinstance(style_codes, str) or not isinstance(shops, str) or not isinstance(colors, list):
        raise ValueError("facades.city requires packed string s/shop and color array c")
    if len(style_codes) != len(buildings) or len(shops) != len(buildings) or len(colors) != len(buildings):
        raise ValueError("facades.city s/shop/c lengths must match buildings.b")
    if city.get("n") not in (None, len(buildings)):
        raise ValueError("facades.city n count must match buildings.b")
    floors_map = floors_doc.get("b", {})
    if not isinstance(floors_map, dict):
        raise ValueError("bldg_floors.json b must be an object")
    matches = [(i, b) for i, b in enumerate(buildings)
               if isinstance(b, dict) and b.get("id") == building_id]
    if len(matches) != 1:
        raise ValueError(f"expected one building ID {building_id}, found {len(matches)}")
    i, building = matches[0]
    raw_fp = building.get("p") or []
    if not isinstance(raw_fp, list) or len(raw_fp) < 3:
        raise ValueError(f"{building_id}: footprint needs at least 3 points")
    footprint = tuple((_finite(p[0], "footprint x"), -_finite(p[1], "footprint z"))
                      for p in raw_fp if isinstance(p, (list, tuple)) and len(p) >= 2)
    if len(footprint) != len(raw_fp):
        raise ValueError(f"{building_id}: malformed footprint point")
    floors_row = floors_map.get(building_id, [])
    if not isinstance(floors_row, list):
        raise ValueError(f"{building_id}: floor record must be an array")
    floors = _finite(floors_row[0], "floors") if len(floors_row) >= 1 else 0.0
    storey = _finite(floors_row[1], "storey_m") if len(floors_row) >= 2 else 3.0
    ground = _finite(floors_row[2], "ground_m") if len(floors_row) >= 3 else None
    style_id = _style_id(style_codes[i])
    style = facades_doc.get("styles", {}).get(str(style_id), {})
    if not isinstance(style, dict):
        raise ValueError(f"{building_id}: facade style {style_id} must be an object")
    color = colors[i]
    is_shop = shops[i] == "1"
    preset = _read(preset_path) if preset_path else {}
    if preset and preset.get("building_id") != building_id:
        raise ValueError(f"preset building_id {preset.get('building_id')} does not match {building_id}")
    overrides = dict(preset.get("overrides", {}))
    height = _finite(overrides.get("height_m", building.get("h", 0.0)), "height_m")
    base = _finite(building.get("y", 0.0), "base_y_m")
    archetype = preset.get("archetype") or _archetype(style.get("name", ""), is_shop)
    photo_verified = preset.get("photo_verified", False)
    if not isinstance(photo_verified, bool):
        raise ValueError("photo_verified must be a boolean")
    confidence = preset.get("confidence", {})
    if not isinstance(confidence, dict):
        raise ValueError("preset confidence must be an object")
    dim_conf = _finite(confidence.get("dimensions", 0.0), "confidence.dimensions")
    visual_conf = _finite(confidence.get("visual", 0.0), "confidence.visual")
    if not 0.0 <= dim_conf <= 1.0 or not 0.0 <= visual_conf <= 1.0:
        raise ValueError("confidence values must be in [0, 1]")
    return BuildingRecord(
        building_id=building_id, source_index=i, footprint=footprint,
        height_m=height, base_y_m=base, floors=floors, storey_m=storey,
        ground_m=ground, facade_style_id=style_id,
        facade_style_name=str(style.get("name", "generic")),
        facade_color=str(color), is_shop=is_shop, archetype=archetype,
        primary_use=archetype,
        ground_floor_use=("retail",) if is_shop else ("residential",),
        upper_floor_use=("residential",), seed=int(preset.get("seed", i)),
        photo_verified=photo_verified, confidence_dimensions=dim_conf,
        confidence_visual=visual_conf, overrides=overrides,
    )
