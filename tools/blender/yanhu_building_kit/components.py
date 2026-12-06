"""Parametric Blender facade components aligned to arbitrary polygon edges.

Coordinates use Blender XY for the footprint and Z for height. All dimensions are metres.
Every generated object carries conservative provenance metadata; geometry is not photo evidence.
"""
from __future__ import annotations
import math
from .materials import get_material

def _collection_link(obj, collection=None):
    import bpy
    (collection or bpy.context.collection).objects.link(obj)
    return obj

def _basis(edge):
    t = edge["tangent"]
    n = edge["normal"]
    return t, n

def _oriented_box(name, center, tangent, normal, width, depth, height, material,
                  collection=None, building_id=None, role="facade_detail"):
    """Create a bevel-free oriented cuboid from local edge/tangent coordinates."""
    import bpy
    hw, hd, hh = width * 0.5, depth * 0.5, height * 0.5
    verts = []
    for z in (-hh, hh):
        for u, v in ((-hw,-hd),(hw,-hd),(hw,hd),(-hw,hd)):
            verts.append((center[0] + tangent[0]*u + normal[0]*v,
                          center[1] + tangent[1]*u + normal[1]*v,
                          center[2] + z))
    faces = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    _collection_link(obj, collection)
    obj["semantic_role"] = role
    obj["provenance"] = "rule_generated"
    obj["confidence"] = 0.2
    if building_id:
        obj["building_id"] = building_id
    return obj

def create_facade_opening(building_id, edge, along, z, width, height,
                          collection=None, window_type="window_double"):
    """Create a recessed-looking window assembly on an arbitrary facade edge."""
    t, n = _basis(edge)
    p = edge["start"]
    cx = p[0] + t[0]*along + n[0]*0.055
    cy = p[1] + t[1]*along + n[1]*0.055
    center = (cx, cy, z)
    frame = get_material("trim")
    glass = get_material("glass_blue", roughness=0.22, metallic=0.18)
    depth = 0.12
    # Glass sits behind four substantial frame members.
    _oriented_box(f"{building_id}_window_glass", (cx,cy,z), t,n,
                  max(0.12,width-0.16), 0.055, max(0.12,height-0.16),
                  glass, collection, building_id, "window_glass")
    rail = max(0.045, min(0.09, width*0.035))
    _oriented_box(f"{building_id}_window_sill", (cx,cy,z-height/2+rail/2),t,n,
                  width,depth,rail,frame,collection,building_id,"window_frame")
    _oriented_box(f"{building_id}_window_head", (cx,cy,z+height/2-rail/2),t,n,
                  width,depth,rail,frame,collection,building_id,"window_frame")
    for side in (-1,1):
        _oriented_box(f"{building_id}_window_jamb", (cx+t[0]*side*(width/2-rail/2),
                      cy+t[1]*side*(width/2-rail/2),z),t,n,
                      rail,depth,height,frame,collection,building_id,"window_frame")
    if window_type in {"window_double","window_sliding"}:
        _oriented_box(f"{building_id}_window_mullion",(cx,cy,z),t,n,
                      rail*0.65,depth*0.8,height-rail*2,frame,collection,
                      building_id,"window_mullion")

def create_entrance(building_id, edge, along, z, width=1.8, height=2.2,
                    collection=None, kind="residential"):
    """Create a door, frame and low-confidence entrance trigger."""
    t,n = _basis(edge)
    p=edge["start"]
    cx=p[0]+t[0]*along+n[0]*0.07
    cy=p[1]+t[1]*along+n[1]*0.07
    door=get_material("door")
    trim=get_material("trim")
    _oriented_box(f"{building_id}_entrance_door",(cx,cy,z+height/2),t,n,
                  width-0.12,0.09,height-0.08,door,collection,building_id,"entrance_door")
    jamb=max(0.07,width*0.055)
    for side in (-1,1):
        _oriented_box(f"{building_id}_entrance_jamb",(cx+t[0]*side*(width/2-jamb/2),
                      cy+t[1]*side*(width/2-jamb/2),z+height/2),t,n,
                      jamb,0.14,height,trim,collection,building_id,"entrance_frame")
    _oriented_box(f"{building_id}_entrance_lintel",(cx,cy,z+height-jamb/2),t,n,
                  width,0.14,jamb,trim,collection,building_id,"entrance_frame")
    trigger=_oriented_box(f"{building_id}_entrance_trigger",(cx,cy,z+1.0),t,n,
                          width,0.35,2.0,get_material("metal"),collection,
                          building_id,"entrance_trigger")
    trigger.display_type="WIRE"
    trigger.hide_render=True
    trigger["entrance_kind"]=kind
    trigger["provenance"]="rule_generated"
    trigger["confidence"]=0.2
    return trigger

def create_shopfront(building_id, edge, along, z, width, height=3.0,
                     collection=None, pattern="storefront_glass"):
    """Create a ground-floor retail glazing bay with frame and optional shutter."""
    t,n=_basis(edge)
    p=edge["start"]
    cx=p[0]+t[0]*along+n[0]*0.065
    cy=p[1]+t[1]*along+n[1]*0.065
    glass=get_material("glass_dark",roughness=0.24,metallic=0.12)
    frame=get_material("shopfront")
    _oriented_box(f"{building_id}_shop_glass",(cx,cy,z+height/2),t,n,
                  width-0.18,0.07,height-0.12,glass,collection,building_id,"shop_glazing")
    rail=0.09
    for side in (-1,1):
        _oriented_box(f"{building_id}_shop_jamb",(cx+t[0]*side*(width/2-rail/2),
                      cy+t[1]*side*(width/2-rail/2),z+height/2),t,n,
                      rail,0.13,height,frame,collection,building_id,"shop_frame")
    if pattern=="storefront_shutter":
        shutter=get_material("metal")
        for k in range(7):
            zz=z+0.35+k*0.12
            _oriented_box(f"{building_id}_shop_shutter_slat",(cx,cy-n[1]*0.015,zz),
                          t,n,width-0.24,0.06,0.035,shutter,collection,
                          building_id,"shop_shutter")
    return True
