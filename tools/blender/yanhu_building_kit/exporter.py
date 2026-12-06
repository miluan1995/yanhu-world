"""GLB exporter that isolates one building asset from lookdev scene content."""
from __future__ import annotations
from pathlib import Path

def _asset_objects(result):
    objects=[]
    for key in ("lod0","lod1","collision","entrance"):
        col=result[key]
        objects.extend(o for o in col.objects if o.type=="MESH")
    return objects

def export_glb(result, output_path):
    import bpy
    path=Path(output_path).expanduser().resolve()
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists(): raise FileExistsError(str(path))
    objects=_asset_objects(result)
    if not objects: raise ValueError("asset has no mesh objects")
    old_selected=list(bpy.context.selected_objects)
    old_active=bpy.context.view_layer.objects.active
    for obj in old_selected: obj.select_set(False)
    for obj in objects: obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    try:
        bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",
            use_selection=True,export_extras=True,export_yup=True,
            export_apply=True,export_materials="EXPORT")
    finally:
        for obj in bpy.context.selected_objects: obj.select_set(False)
        for obj in old_selected:
            if obj.name in bpy.data.objects: obj.select_set(True)
        if old_active and old_active.name in bpy.data.objects:
            bpy.context.view_layer.objects.active=old_active
    size=path.stat().st_size
    return {"path":str(path),"bytes":size,"object_count":len(objects),
            "passed_budget":size<=3000000}
