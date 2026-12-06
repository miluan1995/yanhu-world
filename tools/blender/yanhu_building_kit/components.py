"""Batched parametric Blender facade components aligned to arbitrary polygon edges.

Coordinates: footprint XY, height Z; dimensions in metres. Procedural details are
explicitly rule_generated and low-confidence until checked against a real reference.
Each visual assembly is one mesh object to control draw calls.
"""
from __future__ import annotations
from .materials import get_material

def _basis(edge):
    return edge["tangent"], edge["normal"]

def _box_geometry(center, tangent, normal, width, depth, height):
    hw,hd,hh=width*0.5,depth*0.5,height*0.5
    verts=[]
    for z in (-hh,hh):
        for u,v in ((-hw,-hd),(hw,-hd),(hw,hd),(-hw,hd)):
            verts.append((center[0]+tangent[0]*u+normal[0]*v,
                          center[1]+tangent[1]*u+normal[1]*v,center[2]+z))
    faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    return verts,faces

def _assembly(name, boxes, collection, building_id, role):
    import bpy
    verts,faces,mat_keys,face_mats=[],[],[],[]
    material_slots={}
    for center,tangent,normal,w,d,h,mat_key in boxes:
        if min(w,d,h)<=0: continue
        v,f=_box_geometry(center,tangent,normal,w,d,h)
        offset=len(verts); verts.extend(v)
        key=mat_key
        if key not in material_slots:
            material_slots[key]=len(mat_keys); mat_keys.append(key)
        faces.extend(tuple(offset+i for i in face) for face in f)
        face_mats.extend([material_slots[key]]*len(f))
    mesh=bpy.data.meshes.new(name+"_mesh")
    mesh.from_pydata(verts,[],faces)
    for key in mat_keys: mesh.materials.append(get_material(key))
    mesh.update()
    for poly,idx in zip(mesh.polygons,face_mats): poly.material_index=idx
    obj=bpy.data.objects.new(name,mesh)
    (collection or bpy.context.collection).objects.link(obj)
    obj["semantic_role"]=role
    obj["provenance"]="rule_generated"
    obj["confidence"]=0.2
    obj["building_id"]=building_id
    return obj

def _at(edge,along,z,offset=0.055):
    t,n=_basis(edge); p=edge["start"]
    return (p[0]+t[0]*along+n[0]*offset,
            p[1]+t[1]*along+n[1]*offset,z),t,n

def create_facade_opening(building_id,edge,along,z,width,height,collection=None,
                          window_type="window_double"):
    """One batched window mesh: glazing, sill, head, jambs and optional mullion."""
    center,t,n=_at(edge,along,z)
    rail=max(0.045,min(0.09,width*0.035)); depth=0.12
    boxes=[(center,t,n,max(0.12,width-0.16),0.055,max(0.12,height-0.16),"glass_blue"),
           ((center[0],center[1],z-height/2+rail/2),t,n,width,depth,rail,"trim"),
           ((center[0],center[1],z+height/2-rail/2),t,n,width,depth,rail,"trim")]
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*(width/2-rail/2),
                       center[1]+t[1]*side*(width/2-rail/2),z),
                      t,n,rail,depth,height,"trim"))
    if window_type in {"window_double","window_sliding"}:
        boxes.append((center,t,n,rail*0.65,depth*0.8,height-rail*2,"trim"))
    return _assembly(f"{building_id}_window_assembly",boxes,collection,building_id,"window_assembly")

def create_entrance(building_id,edge,along,z,width=1.8,height=2.2,
                    collection=None,kind="residential"):
    """Create one batched door/frame assembly plus a separate invisible trigger."""
    import bpy
    center,t,n=_at(edge,along,z+height/2,0.07)
    jamb=max(0.07,width*0.055)
    boxes=[(center,t,n,width-0.12,0.09,height-0.08,"door"),
           ((center[0],center[1],z+height-jamb/2),t,n,width,0.14,jamb,"trim")]
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*(width/2-jamb/2),
                       center[1]+t[1]*side*(width/2-jamb/2),z+height/2),
                      t,n,jamb,0.14,height,"trim"))
    _assembly(f"{building_id}_entrance_assembly",boxes,collection,building_id,"entrance")
    trigger=_assembly(f"{building_id}_entrance_trigger",
        [((center[0],center[1],z+1.0),t,n,width,0.35,2.0,"metal")],
        collection,building_id,"entrance_trigger")
    trigger.display_type="WIRE"; trigger.hide_render=True
    trigger["entrance_kind"]=kind
    return trigger

def create_shopfront(building_id,edge,along,z,width,height=3.0,
                     collection=None,pattern="storefront_glass"):
    """One batched retail bay mesh, optionally with a roller shutter."""
    center,t,n=_at(edge,along,z+height/2,0.065)
    rail=0.09
    boxes=[(center,t,n,width-0.18,0.07,height-0.12,"glass_dark")]
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*(width/2-rail/2),
                       center[1]+t[1]*side*(width/2-rail/2),z+height/2),
                      t,n,rail,0.13,height,"shopfront"))
    if pattern=="storefront_shutter":
        for k in range(7):
            zz=z+0.35+k*0.12
            boxes.append(((center[0]-n[0]*0.015,center[1]-n[1]*0.015,zz),
                          t,n,width-0.24,0.06,0.035,"metal"))
    return _assembly(f"{building_id}_shopfront_assembly",boxes,collection,
                     building_id,"shopfront")
