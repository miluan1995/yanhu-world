"""Structural, provenance and performance validation for generated building assets."""
from __future__ import annotations

DEFAULT_BUDGETS = {
    "lod0_triangles": 60000, "lod1_triangles": 4000,
    "mesh_objects": 400, "materials": 20,
    "entrance_triggers": 8, "collision_meshes": 4,
    "glb_bytes": 3000000,
}

def _mesh_objects(collection):
    return [o for o in collection.objects if o.type == "MESH"]

def _triangles(collection):
    total = 0
    for obj in _mesh_objects(collection):
        obj.data.calc_loop_triangles()
        total += len(obj.data.loop_triangles)
    return total

def validate_asset(result, budgets=None):
    """Validate a live generate_building() result; raises nothing, returns ValidationResult."""
    from .schema import ValidationResult
    limits = dict(DEFAULT_BUDGETS)
    limits.update(budgets or {})
    errors, warnings, metrics = [], [], {}
    required = ("root", "lod0", "lod1", "collision", "entrance")
    for key in required:
        if not result.get(key): errors.append("missing collection: "+key)
    if errors:
        return ValidationResult(False, errors, warnings, metrics)
    root = result["root"]
    lod0, lod1 = result["lod0"], result["lod1"]
    collision, entrance = result["collision"], result["entrance"]
    building_id = root.get("building_id")
    if not building_id: errors.append("missing building_id metadata")
    if not root.get("archetype"): errors.append("missing archetype metadata")
    if not isinstance(root.get("seed"), int): errors.append("missing or invalid seed")
    if not isinstance(root.get("photo_verified"), bool): errors.append("photo_verified must be boolean")
    for key in ("confidence_dimensions", "confidence_visual"):
        value = root.get(key)
        if not isinstance(value, (int,float)) or not 0 <= value <= 1:
            errors.append(key+" must be in [0,1]")
    l0t, l1t = _triangles(lod0), _triangles(lod1)
    meshes = sum(len(_mesh_objects(c)) for c in (lod0,lod1,collision,entrance))
    materials = {m.name for c in (lod0,lod1,collision,entrance)
                 for obj in _mesh_objects(c) for m in obj.data.materials}
    triggers = [o for o in entrance.objects if o.get("semantic_role") == "entrance_trigger"]
    collisions = _mesh_objects(collision)
    metrics.update({"lod0_triangles":l0t,"lod1_triangles":l1t,
                    "mesh_objects":meshes,"materials":len(materials),
                    "entrance_triggers":len(triggers),"collision_meshes":len(collisions)})
    for key,actual in (("lod0_triangles",l0t),("lod1_triangles",l1t),
                       ("mesh_objects",meshes),("materials",len(materials)),
                       ("entrance_triggers",len(triggers)),("collision_meshes",len(collisions))):
        if actual > limits[key]: errors.append(f"{key} budget exceeded: {actual} > {limits[key]}")
    if not triggers: errors.append("at least one entrance trigger is required")
    if not collisions: errors.append("collision mesh is required")
    if not _mesh_objects(lod0): errors.append("LOD0 mesh is required")
    if not _mesh_objects(lod1): errors.append("LOD1 mesh is required")
    for col in (lod0,lod1,collision,entrance):
        for obj in _mesh_objects(col):
            if not obj.name.startswith(str(building_id)):
                errors.append("object name must start with building_id: "+obj.name)
            for mat in obj.data.materials:
                if not mat.name.startswith("YH_MAT_"):
                    errors.append("material namespace invalid: "+mat.name)
            if obj.get("provenance") == "rule_generated" and float(obj.get("confidence",1)) > 0.4:
                errors.append("rule-generated object confidence exceeds 0.4: "+obj.name)
    if root.get("synthetic") and not root.get("estimated"):
        errors.append("synthetic asset must be marked estimated")
    return ValidationResult(not errors, errors, warnings, metrics)
