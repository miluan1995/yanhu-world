"""Load the existing Yanhu World building facts without rewriting source JSON."""
from __future__ import annotations
import json
from pathlib import Path
from .schema import BuildingRecord

def _read(path):
    with Path(path).open("r", encoding="utf-8") as f:
        return json.load(f)

def _style_id(encoded):
    try:
        return int(str(encoded), 36)
    except (TypeError, ValueError):
        return 0

def _archetype(style_name, is_shop):
    name = (style_name or "").lower()
    if is_shop and name in {"oldshop", "lane", "mall", "comm"}:
        return "residential_retail"
    return {
        "highrise": "residential_midrise", "oldshop": "detached_retail",
        "comm": "office", "school": "school", "hospital": "clinic",
        "industrial": "warehouse_industrial", "civic": "civic_public",
    }.get(name, "residential_midrise")

def load_building_record(building_id, buildings_path, facades_path, floors_path,
                         preset_path=None):
    """Join by stable building ID; facade metadata is index-aligned and guarded."""
    buildings = _read(buildings_path)["b"]
    facades = _read(facades_path)["city"]
    floor_map = _read(floors_path).get("b", {})
    if len(facades.get("n", "")) != len(buildings):
        raise ValueError("facades.city.n length does not match buildings.b")
    matches = [(i, b) for i, b in enumerate(buildings) if b.get("id") == building_id]
    if len(matches) != 1:
        raise ValueError(f"expected one building ID {building_id}, found {len(matches)}")
    i, b = matches[0]
    raw_fp = b.get("p") or []
    if len(raw_fp) < 3:
        raise ValueError(f"{building_id}: footprint needs at least 3 points")
    # Source city coordinates are Three.js x/z; convert to Blender ground-plane x/y.
    footprint = tuple((float(p[0]), -float(p[1])) for p in raw_fp)
    floors_row = floor_map.get(building_id, [])
    floors = float(floors_row[0]) if len(floors_row) >= 1 else 0.0
    storey = float(floors_row[1]) if len(floors_row) >= 2 else 3.0
    ground = float(floors_row[2]) if len(floors_row) >= 3 else None
    style_id = _style_id(facades.get("s", "")[i])
    style = _read(facades_path).get("styles", {}).get(str(style_id), {})
    color = facades.get("c", ["#b8b0a2"] * len(buildings))[i]
    is_shop = ground is not None or style.get("name") in {"oldshop", "lane", "mall"}
    preset = _read(preset_path) if preset_path else {}
    overrides = dict(preset.get("overrides", {}))
    height = float(overrides.get("height_m", b.get("h", 0.0)))
    base = float(b.get("y", 0.0))
    archetype = preset.get("archetype") or _archetype(style.get("name", ""), is_shop)
    return BuildingRecord(
        building_id=building_id, source_index=i, footprint=footprint,
        height_m=height, base_y_m=base, floors=floors,
        storey_m=storey, ground_m=ground, facade_style_id=style_id,
        facade_style_name=str(style.get("name", "generic")), facade_color=str(color),
        is_shop=is_shop, archetype=archetype, primary_use=archetype,
        ground_floor_use=("retail",) if is_shop else ("residential",),
        upper_floor_use=("residential",), seed=int(preset.get("seed", i)),
        photo_verified=bool(preset.get("photo_verified", False)),
        confidence_dimensions=float(preset.get("confidence", {}).get("dimensions", 0.0)),
        confidence_visual=float(preset.get("confidence", {}).get("visual", 0.0)),
        overrides=overrides,
    )
