"""Eight reusable Yanhu World F1 building archetypes.

Archetype IDs and component intent follow the v1 Agent handoff specification.
No archetype contains a building-specific ID or coordinates.
"""
from __future__ import annotations

ARCHETYPES = {
 "residential_midrise": {
  "label_zh":"多层住宅", "primary_use":"residential",
  "ground_floor_use":["residential_lobby"], "upper_floor_use":["residential"],
  "defaults":{"is_shop":False,"upper_window_type":"window_double","enable_balconies":True,"enable_ac_units":True,"roof_type":"flat"}
 },
 "residential_retail": {
  "label_zh":"住宅底商", "primary_use":"mixed_use",
  "ground_floor_use":["retail","residential_lobby"], "upper_floor_use":["residential"],
  "defaults":{"is_shop":True,"upper_window_type":"window_double","enable_balconies":False,"enable_ac_units":True,"roof_type":"flat"}
 },
 "detached_retail": {
  "label_zh":"独立商铺", "primary_use":"retail",
  "ground_floor_use":["retail"], "upper_floor_use":[],
  "defaults":{"is_shop":True,"front_bays":3,"upper_window_type":"window_single","enable_balconies":False,"enable_ac_units":False,"enable_awning":True,"roof_type":"flat"}
 },
 "office": {
  "label_zh":"办公楼", "primary_use":"office",
  "ground_floor_use":["office_lobby"], "upper_floor_use":["office"],
  "defaults":{"is_shop":False,"upper_window_type":"window_office_band","front_bays":8,"enable_balconies":False,"enable_ac_units":False,"roof_type":"flat","enable_roof_hvac":True}
 },
 "school": {
  "label_zh":"学校", "primary_use":"education",
  "ground_floor_use":["school_entry"], "upper_floor_use":["classroom"],
  "defaults":{"is_shop":False,"upper_window_type":"window_three_panel","front_bays":10,"enable_balconies":False,"enable_ac_units":False,"roof_type":"flat","enable_school_canopy":True}
 },
 "clinic": {
  "label_zh":"医院或诊所", "primary_use":"healthcare",
  "ground_floor_use":["clinic_entry"], "upper_floor_use":["clinic"],
  "defaults":{"is_shop":False,"upper_window_type":"window_clinic","front_bays":8,"enable_balconies":False,"enable_ac_units":False,"roof_type":"flat","enable_clinic_ramp":True}
 },
 "warehouse_industrial": {
  "label_zh":"仓储或工业", "primary_use":"industrial",
  "ground_floor_use":["loading"], "upper_floor_use":["service"],
  "defaults":{"is_shop":False,"front_bays":3,"upper_window_type":"window_single","enable_balconies":False,"enable_ac_units":False,"roof_type":"sawtooth","enable_loading_door":True,"enable_roof_vents":True}
 },
 "civic_public": {
  "label_zh":"公共建筑", "primary_use":"civic",
  "ground_floor_use":["public_entry"], "upper_floor_use":["public"],
  "defaults":{"is_shop":False,"upper_window_type":"window_three_panel","front_bays":6,"enable_balconies":False,"enable_ac_units":False,"roof_type":"flat","enable_civic_portico":True}
 },
}

def get_archetype(archetype_id):
    try: return ARCHETYPES[archetype_id]
    except KeyError: raise ValueError("unknown building archetype: "+str(archetype_id))

def resolve_overrides(archetype_id, overrides=None):
    """Archetype defaults first; explicit preset overrides always win."""
    result=dict(get_archetype(archetype_id)["defaults"])
    result.update(dict(overrides or {}))
    return result

def build_archetype(record, context=None):
    """Stable archetype entry point; context may supply collection_name."""
    from dataclasses import replace
    from .generator import generate_building
    opts=resolve_overrides(record.archetype,record.overrides)
    record=replace(record,overrides=opts)
    name=(context or {}).get("collection_name")
    return generate_building(record,collection_name=name)
