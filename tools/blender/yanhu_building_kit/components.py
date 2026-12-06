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

def create_balcony(building_id,edge,along,z,width=2.4,depth=0.9,
                   collection=None,rail_height=1.05):
    """Create a compact balcony slab, front rail and side returns as one mesh."""
    center,t,n=_at(edge,along,z,0.12)
    boxes=[((center[0]+n[0]*depth/2,center[1]+n[1]*depth/2,z-0.06),
            t,n,width,depth,0.12,"concrete"),
           ((center[0]+n[0]*depth,center[1]+n[1]*depth,z+rail_height/2),
            t,n,width,0.055,rail_height,"metal")]
    post=max(0.055,width/18)
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*(width/2-post/2)+n[0]*depth/2,
                       center[1]+t[1]*side*(width/2-post/2)+n[1]*depth/2,
                       z+rail_height/2),t,n,post,depth,rail_height,"metal"))
    for i in range(1,6):
        u=-width/2+width*i/6
        boxes.append(((center[0]+t[0]*u+n[0]*depth,
                       center[1]+t[1]*u+n[1]*depth,z+rail_height/2),
                      t,n,0.035,0.055,rail_height,"metal"))
    return _assembly(f"{building_id}_balcony",boxes,collection,building_id,"balcony")

def create_ac_unit(building_id,edge,along,z,width=0.9,height=0.55,
                   collection=None):
    """Create a wall-mounted condenser with a dark grille and two brackets."""
    center,t,n=_at(edge,along,z,0.18)
    boxes=[(center,t,n,width,0.42,height,"wall_pale"),
           ((center[0],center[1]-n[1]*0.215, z),t,n,width*0.72,0.025,height*0.58,"metal")]
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*width*0.32,
                       center[1]+t[1]*side*width*0.32,z-height*0.62),
                      t,n,0.08,0.34,0.12,"metal"))
    return _assembly(f"{building_id}_ac_unit",boxes,collection,building_id,"ac_unit")

def create_awning(building_id,edge,along,z,width=3.0,depth=1.0,
                  collection=None):
    """Create a simple shop canopy with two thin supports."""
    center,t,n=_at(edge,along,z,0.14)
    boxes=[((center[0]+n[0]*depth/2,center[1]+n[1]*depth/2,z),
            t,n,width,depth,0.10,"metal")]
    for side in (-1,1):
        boxes.append(((center[0]+t[0]*side*(width/2-0.08)+n[0]*depth,
                       center[1]+t[1]*side*(width/2-0.08)+n[1]*depth,z-0.45),
                      t,n,0.07,0.07,0.9,"metal"))
    return _assembly(f"{building_id}_awning",boxes,collection,building_id,"awning")

def create_roof_tank(building_id,center_xy,base_z,radius=0.55,height=1.1,
                     collection=None):
    """Create a low-poly cylindrical roof tank; dimensions remain estimated."""
    import bpy
    from math import cos,sin,pi
    verts=[]; faces=[]; segments=12
    for z in (base_z,base_z+height):
        for i in range(segments):
            a=2*pi*i/segments
            verts.append((center_xy[0]+radius*cos(a),center_xy[1]+radius*sin(a),z))
    faces.append(tuple(range(segments-1,-1,-1)))
    faces.append(tuple(range(segments,segments*2)))
    for i in range(segments):
        j=(i+1)%segments
        faces.append((i,j,j+segments,i+segments))
    mesh=bpy.data.meshes.new(f"{building_id}_roof_tank_mesh")
    mesh.from_pydata(verts,[],faces); mesh.materials.append(get_material("metal")); mesh.update()
    obj=bpy.data.objects.new(f"{building_id}_roof_tank",mesh)
    (collection or bpy.context.collection).objects.link(obj)
    obj["semantic_role"]="roof_equipment"; obj["provenance"]="rule_generated"
    obj["confidence"]=0.2; obj["building_id"]=building_id
    return obj

def create_parapet(building_id,edge,z,height=0.55,thickness=0.22,
                   collection=None):
    """Create a single parapet segment following any footprint edge."""
    t,n=_basis(edge); mid=((edge["start"][0]+edge["end"][0])/2,
                            (edge["start"][1]+edge["end"][1])/2,z+height/2)
    return _assembly(f"{building_id}_parapet",
        [(mid,t,n,edge["length"],thickness,height,"concrete")],
        collection,building_id,"parapet")

def create_feature_box(building_id,edge,along,z,width,height,depth,collection=None,
                       material_key="metal",role="archetype_feature"):
    """Reusable oriented box for canopies, ramps, loading doors and civic details."""
    center,t,n=_at(edge,along,z,depth*0.5+0.05)
    return _assembly(f"{building_id}_{role}",[(center,t,n,width,depth,height,material_key)],
                     collection,building_id,role)

# Stable component API names required by the building-kit specification.
def window_single(*args, **kwargs): return create_facade_opening(*args, window_type="window_single", **kwargs)
def window_double(*args, **kwargs): return create_facade_opening(*args, window_type="window_double", **kwargs)
def window_three_panel(*args, **kwargs): return create_facade_opening(*args, window_type="window_three_panel", **kwargs)
def window_office_band(*args, **kwargs): return create_facade_opening(*args, window_type="window_office_band", **kwargs)
def window_clinic(*args, **kwargs): return create_facade_opening(*args, window_type="window_clinic", **kwargs)
def door_residential(*args, **kwargs): return create_entrance(*args, kind="residential", **kwargs)
def door_retail_glass(*args, **kwargs): return create_entrance(*args, kind="retail", **kwargs)
def door_service(*args, **kwargs): return create_entrance(*args, kind="service", **kwargs)
def door_loading(*args, **kwargs): return create_entrance(*args, kind="loading", **kwargs)
def rolling_shutter(*args, **kwargs): return create_shopfront(*args, pattern="storefront_shutter", **kwargs)

def shop_signboard(building_id, edge, along, z, width, collection=None):
    return create_feature_box(building_id,edge,along,z,width,0.48,0.12,collection,"shopfront","blank_shop_signboard")
def awning_flat(*args, **kwargs): return create_awning(*args, **kwargs)
def awning_sloped(*args, **kwargs): return create_awning(*args, **kwargs)
def retail_pilaster(building_id,edge,along,z,height,collection=None):
    return create_feature_box(building_id,edge,along,z,0.22,height,0.22,collection,"concrete","retail_pilaster")
def shop_recess(building_id,edge,along,z,width,height,collection=None):
    return create_feature_box(building_id,edge,along,z,width,height,0.16,collection,"concrete","shop_recess")
def balcony_open(*args, **kwargs): return create_balcony(*args, **kwargs)
def balcony_glazed(*args, **kwargs): return create_balcony(*args, **kwargs)
def ac_outdoor_unit(*args, **kwargs): return create_ac_unit(*args, **kwargs)
def ac_bracket(building_id,edge,along,z,collection=None):
    return create_feature_box(building_id,edge,along,z,0.7,0.10,0.28,collection,"metal","ac_bracket")
def residential_lobby(*args, **kwargs): return create_entrance(*args, kind="residential", **kwargs)
def clothes_rail(building_id,edge,along,z,width,collection=None):
    return create_feature_box(building_id,edge,along,z,width,0.05,0.08,collection,"metal","clothes_rail")
def drain_pipe(building_id,edge,along,z,height,collection=None):
    return create_feature_box(building_id,edge,along,z,0.08,height,0.08,collection,"metal","drain_pipe")
def office_curtain_band(building_id,edge,along,z,width,height,collection=None):
    return create_feature_box(building_id,edge,along,z,width,height,0.12,collection,"glass_blue","office_curtain_band")
def office_main_entrance(*args, **kwargs): return create_entrance(*args, kind="residential", **kwargs)
def school_gate_canopy(*args, **kwargs): return create_awning(*args, **kwargs)
def school_window_band(*args, **kwargs): return create_facade_opening(*args, window_type="window_three_panel", **kwargs)
def clinic_canopy(*args, **kwargs): return create_awning(*args, **kwargs)
def clinic_accessible_ramp(building_id,edge,along,z,width=2.2,collection=None):
    return create_feature_box(building_id,edge,along,z,width,0.20,1.6,collection,"concrete","clinic_accessible_ramp")
def civic_column(building_id,edge,along,z,height=3.2,collection=None):
    return create_feature_box(building_id,edge,along,z,0.42,height,0.42,collection,"concrete","civic_column")
def civic_steps(building_id,edge,along,z,width=4.0,collection=None):
    return create_feature_box(building_id,edge,along,z,width,0.35,1.2,collection,"concrete","civic_steps")
def civic_portico(*args, **kwargs): return create_awning(*args, **kwargs)
def loading_door(building_id,edge,along,z,width=4.0,height=3.8,collection=None):
    return create_feature_box(building_id,edge,along,z,width,height,0.18,collection,"metal","loading_door")
def service_door(*args, **kwargs): return create_entrance(*args, kind="service", **kwargs)
def sawtooth_roof_segment(building_id,center_xy,z,width=6.0,depth=4.0,height=1.2,collection=None):
    return create_feature_box(building_id,{"start":(center_xy[0]-width/2,center_xy[1]),"end":(center_xy[0]+width/2,center_xy[1]),"length":width,"tangent":(1.0,0.0),"normal":(0.0,1.0)},width/2,z,width, height,depth,collection,"metal","sawtooth_roof_segment")
def roof_vent(building_id,center_xy,z,collection=None):
    return create_roof_tank(building_id,center_xy,z,0.22,0.65,collection)
def roof_access_box(building_id,center_xy,z,collection=None):
    return create_roof_tank(building_id,center_xy,z,0.65,1.8,collection)
def water_tank(*args, **kwargs): return create_roof_tank(*args, **kwargs)
def hvac_box(building_id,center_xy,z,collection=None):
    return create_roof_tank(building_id,center_xy,z,0.6,0.8,collection)
def vent_pipe(building_id,center_xy,z,collection=None):
    return create_roof_tank(building_id,center_xy,z,0.10,0.9,collection)
def collision_box(building_id,edge,along,z,width,height,collection=None):
    obj=create_feature_box(building_id,edge,along,z,width,height,0.2,collection,"metal","collision_box")
    obj.display_type="WIRE";obj.hide_render=True
    return obj
def metadata_empty(building_id,collection=None):
    import bpy
    obj=bpy.data.objects.new(building_id+"_metadata",None)
    (collection or bpy.context.collection).objects.link(obj)
    obj["building_id"]=building_id;obj["semantic_role"]="metadata";obj["provenance"]="public_data"
    return obj
def lod_proxy(building_id,edge,along,z,width,height,collection=None):
    return create_feature_box(building_id,edge,along,z,width,height,0.1,collection,"concrete","lod_proxy")
