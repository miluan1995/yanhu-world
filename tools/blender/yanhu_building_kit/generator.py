"""Reusable polygon-first building generator for Yanhu World.

Run inside Blender 5.x. Source dimensions/footprint come from BuildingRecord;
facade rhythm and unverified details are estimates from preset rules.
"""
from __future__ import annotations
import math
from .geometry import validate_footprint, longest_edge_index, edge_frame
from .materials import get_material
from . import components
from .archetypes import resolve_overrides

def _new_collection(name, parent=None):
    import bpy
    col=bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col

def _mesh_object(name, verts, faces, collection, material, building_id, role):
    import bpy
    mesh=bpy.data.meshes.new(name+"_mesh")
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(material)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    obj["building_id"]=building_id
    obj["semantic_role"]=role
    obj["provenance"]="public_data" if role in {"building_shell","lod1_shell","collision"} else "rule_generated"
    obj["confidence"]=1.0 if role in {"building_shell","lod1_shell","collision"} else 0.2
    return obj

def _extruded_polygon(record, height, name, collection, role):
    import bmesh
    points=list(record.footprint)
    errors=validate_footprint(points)
    if errors: raise ValueError(record.building_id+": "+"; ".join(errors))
    n=len(points); z0=record.base_y_m; z1=z0+height
    verts=[(x,y,z0) for x,y in points]+[(x,y,z1) for x,y in points]
    faces=[]
    # Winding-safe side walls; bmesh triangulates top and bottom n-gons explicitly.
    for i in range(n):
        j=(i+1)%n
        faces.append((i,j,j+n,i+n))
    faces.append(tuple(range(n,2*n)))
    faces.append(tuple(reversed(range(n))))
    obj=_mesh_object(name,verts,faces,collection,get_material("wall_warm"),record.building_id,role)
    bm=bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method="BEAUTY", ngon_method="BEAUTY")
    bm.to_mesh(obj.data); bm.free(); obj.data.update()
    return obj

def _metadata(record, root, lod0, lod1, collision, entrance):
    root["schema"]="yanhu-asset/1"
    root["building_id"]=record.building_id
    root["archetype"]=record.archetype
    root["seed"]=int(record.seed)
    root["photo_verified"]=bool(record.photo_verified)
    root["confidence_dimensions"]=float(record.confidence_dimensions)
    root["confidence_visual"]=float(record.confidence_visual)
    root["footprint_area_m2"]=abs(sum(record.footprint[i][0]*record.footprint[(i+1)%len(record.footprint)][1]-record.footprint[(i+1)%len(record.footprint)][0]*record.footprint[i][1] for i in range(len(record.footprint)))/2)
    root["footprint_vertex_count"]=len(record.footprint)
    root["minimum_edge_m"]=min(math.hypot(record.footprint[(i+1)%len(record.footprint)][0]-record.footprint[i][0],record.footprint[(i+1)%len(record.footprint)][1]-record.footprint[i][1]) for i in range(len(record.footprint)))
    root["height_m"]=float(record.height_m)
    root["floors"]=float(record.floors)
    root["facade_style"]=record.facade_style_name
    root["source"]=("synthetic sample config 【估】" if record.overrides.get("synthetic") else "app/public/data/buildings.json + facades.json + bldg_floors.json")
    root["source_index"]=int(record.source_index)
    root["synthetic"]=bool(record.overrides.get("synthetic",False))
    root["estimated"]=bool(record.overrides.get("estimated",False))
    root["coordinate_conversion"]="blender_x=three_x; blender_y=-three_z; blender_z=three_y"
    root["primary_use"]=str(record.primary_use)
    root["visual_note"]="Facade rhythm, openings and roof equipment are procedural estimates; no facade photo verification."
    for obj in (lod0,lod1,collision,entrance):
        obj["building_id"]=record.building_id
        obj["archetype"]=record.archetype
        obj["seed"]=int(record.seed)
        obj["photo_verified"]=bool(record.photo_verified)
    # GLB exporters serialize mesh custom properties; mirror root metadata onto LOD0 shell.
    shell_obj=next((o for o in lod0.objects if o.get("semantic_role")=="building_shell"),None)
    if shell_obj:
        for key in ("schema","building_id","archetype","seed","photo_verified",
                    "confidence_dimensions","confidence_visual","footprint_area_m2","footprint_vertex_count","minimum_edge_m",
                    "height_m","floors","facade_style","source","source_index",
                    "synthetic","estimated","coordinate_conversion","primary_use","visual_note"):
            if key in root: shell_obj[key]=root[key]

def generate_building(record, collection_name=None):
    """Generate LOD0, LOD1, collision and at least one entrance for one record."""
    import bpy
    if record.height_m<=0: raise ValueError("height_m must be positive")
    # Apply archetype defaults, then let the building preset override them.
    from dataclasses import replace
    record=replace(record,overrides=resolve_overrides(record.archetype,record.overrides))
    points=list(record.footprint)
    errors=validate_footprint(points)
    if errors: raise ValueError(record.building_id+": "+"; ".join(errors))
    name=collection_name or ("YH_"+record.building_id)
    existing=bpy.data.collections.get(name)
    if existing: raise ValueError("collection already exists: "+name)
    root=_new_collection(name)
    lod0=_new_collection("LOD0",root)
    lod1=_new_collection("LOD1",root)
    collision_col=_new_collection("COLLISION",root)
    entrance_col=_new_collection("ENTRANCE",root)
    # Full-height footprint extrusion with explicit roof triangulation.
    shell=_extruded_polygon(record,record.height_m,record.building_id+"_LOD0_shell",lod0,"building_shell")
    shell["lod"]="LOD0"
    # Simplified LOD1: one shell, no facade detail.
    simple=_extruded_polygon(record,record.height_m,record.building_id+"_LOD1_shell",lod1,"lod1_shell")
    simple["lod"]="LOD1"
    # Collision is a single simplified extruded footprint mesh.
    coll=_extruded_polygon(record,record.height_m,record.building_id+"_collision",collision_col,"collision")
    coll.display_type="WIRE"; coll.hide_render=True
    # Primary facade is the longest valid edge; handles arbitrary polygon orientation.
    front_i=record.overrides.get("front_edge_index")
    if front_i is None: front_i=longest_edge_index(points)
    if not 0<=int(front_i)<len(points): raise ValueError("front_edge_index outside footprint")
    edge=edge_frame(points,int(front_i))
    bays=max(1,int(record.overrides.get("front_bays",max(2,min(12,int(edge["length"]//2.4))))))
    upper_window=record.overrides.get("upper_window_type","window_double")
    ground_h=float(record.overrides.get("ground_floor_height_m",record.ground_m or min(3.6,record.height_m*0.35)))
    ground_h=max(2.2,min(ground_h,record.height_m-0.5))
    upper_h=float(record.storey_m if record.storey_m>0 else 3.0)
    upper_count=max(1,int(math.ceil((record.height_m-ground_h)/upper_h)))
    bay_w=edge["length"]/bays
    is_shop=bool(record.overrides.get("is_shop",record.is_shop))
    # Ground-floor bays: alternate glazing/shutter pattern where supplied.
    pattern=record.overrides.get("storefront_pattern",[])
    for i in range(bays):
        along=(i+0.5)*bay_w
        if is_shop:
            kind=pattern[i%len(pattern)] if pattern else "storefront_glass"
            components.create_shopfront(record.building_id,edge,along,record.base_y_m,
                max(0.8,bay_w*0.82),ground_h,lod0,kind)
        elif i==bays//2:
            components.create_entrance(record.building_id,edge,along,record.base_y_m,
                1.8, min(2.4,ground_h),entrance_col,"residential")
    # Retail building gets one clearly marked retail entrance as a separate trigger.
    entrance_kind="retail" if is_shop else "residential"
    entrance_width=2.4 if is_shop else 1.8
    entrance_along=edge["length"]*0.5
    trigger=components.create_entrance(record.building_id,edge,entrance_along,
        record.base_y_m,entrance_width,min(2.4,ground_h),entrance_col,entrance_kind)
    # Upper-floor window rhythm on the main edge. Secondary edges are deliberately sparse.
    for floor in range(upper_count):
        z=record.base_y_m+ground_h+(floor+0.5)*upper_h
        if z+0.75>record.base_y_m+record.height_m: z=record.base_y_m+record.height_m-1.0
        for i in range(bays):
            if i%2==1 and bays>8: continue
            components.create_facade_opening(record.building_id,edge,(i+0.5)*bay_w,
                z,min(1.55,bay_w*0.58),1.45,lod0,upper_window)
    # Remaining polygon edges get low-density openings only where there is room.
    for ei in range(len(points)):
        if ei==int(front_i): continue
        side=edge_frame(points,ei)
        if side["length"]<3.0: continue
        count=max(1,min(3,int(side["length"]//5.0)))
        for floor in range(upper_count):
            z=record.base_y_m+ground_h+(floor+0.5)*upper_h
            if z+0.75>record.base_y_m+record.height_m: continue
            for i in range(count):
                components.create_facade_opening(record.building_id,side,
                    (i+0.5)*side["length"]/count,z,1.2,1.35,lod0,upper_window)
    # Roof parapet follows each polygon edge; equipment remains explicitly estimated.
    if record.overrides.get("roof_type","flat")=="flat":
        ph=float(record.overrides.get("parapet_height_m",0.55))
        for ei in range(len(points)):
            components.create_parapet(record.building_id,edge_frame(points,ei),
                record.base_y_m+record.height_m,ph,0.18,lod0)
    if record.overrides.get("enable_ac_units",False):
        for i in range(min(bays,4)):
            components.create_ac_unit(record.building_id,edge,(i+0.5)*bay_w,
                record.base_y_m+ground_h+0.25,0.85,0.5,lod0)
    if record.overrides.get("enable_balconies",False) and bays>=3:
        components.create_balcony(record.building_id,edge,edge["length"]*0.25,
            record.base_y_m+ground_h+0.15, min(2.4,bay_w*0.8),0.75,lod0)
    # Archetype-specific F1 features. All are inferred and carry low confidence.
    archetype=record.archetype
    if record.overrides.get("enable_awning",False):
        components.create_awning(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+ground_h-0.25,min(4.0,edge["length"]*0.7),0.9,lod0)
        components.create_feature_box(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+ground_h+0.35,min(4.0,edge["length"]*0.7),0.45,0.12,lod0,
            "shopfront","blank_shop_signboard")
    if record.overrides.get("enable_school_canopy",False):
        components.create_awning(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+2.9,min(6.0,edge["length"]*0.55),1.4,lod0)
    if record.overrides.get("enable_clinic_ramp",False):
        components.create_feature_box(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+0.12,2.2,0.24,1.6,lod0,"concrete","accessible_ramp")
    if record.overrides.get("enable_loading_door",False):
        components.create_feature_box(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+2.0,min(5.0,edge["length"]*0.35),3.8,0.18,lod0,
            "metal","loading_door")
    if record.overrides.get("enable_civic_portico",False):
        for side in (-1,1):
            components.create_feature_box(record.building_id,edge,
                edge["length"]*0.5+side*min(3.0,edge["length"]*0.18),
                record.base_y_m+1.6,0.42,3.2,0.42,lod0,"concrete","civic_column")
        components.create_awning(record.building_id,edge,edge["length"]*0.5,
            record.base_y_m+3.25,min(8.0,edge["length"]*0.6),1.8,lod0)
    if record.overrides.get("enable_roof_hvac",False):
        cx=sum(p[0] for p in points)/len(points); cy=sum(p[1] for p in points)/len(points)
        components.create_roof_tank(record.building_id,(cx,cy),
            record.base_y_m+record.height_m,0.7,1.0,lod0)
    if record.overrides.get("enable_roof_vents",False):
        cx=sum(p[0] for p in points)/len(points); cy=sum(p[1] for p in points)/len(points)
        components.create_roof_tank(record.building_id,(cx,cy),
            record.base_y_m+record.height_m,0.35,0.65,lod0)
    if record.overrides.get("enable_roof_tanks",False):
        cx=sum(p[0] for p in points)/len(points); cy=sum(p[1] for p in points)/len(points)
        components.create_roof_tank(record.building_id,(cx,cy),
            record.base_y_m+record.height_m,0.5,0.9,lod0)
    # Attach compact metadata to the root collection and structural objects.
    _metadata(record,root,lod0,lod1,collision_col,entrance_col)
    root["lod0_object_count"]=len(lod0.objects)
    root["lod1_object_count"]=len(lod1.objects)
    root["collision_mesh_count"]=len(collision_col.objects)
    root["entrance_count"]=sum(1 for o in entrance_col.objects if o.get("semantic_role")=="entrance_trigger")
    return {"root":root,"lod0":lod0,"lod1":lod1,"collision":collision_col,
            "entrance":entrance_col,"shell":shell,"lod1_shell":simple,
            "collision_mesh":coll,"entrance_trigger":trigger}
