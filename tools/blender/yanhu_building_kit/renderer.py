"""Fixed-camera review renders; camera and lighting remain outside exported asset."""
from __future__ import annotations
import math
from pathlib import Path
from mathutils import Vector

def render_review_shots(result, output_dir, engine="BLENDER_EEVEE_NEXT",
                        samples=32, resolution=(960,540), shots=("front","corner","street")):
    import bpy
    out=Path(output_dir);out.mkdir(parents=True,exist_ok=True)
    objs=[o for key in ("lod0","lod1") for o in result[key].objects if o.type=="MESH"]
    if not objs: raise ValueError("no renderable building geometry")
    corners=[Vector(c) for o in objs for c in o.bound_box]
    world=[o.matrix_world @ c for o in objs for c in o.bound_box]
    lo=Vector((min(v.x for v in world),min(v.y for v in world),min(v.z for v in world)))
    hi=Vector((max(v.x for v in world),max(v.y for v in world),max(v.z for v in world)))
    center=(lo+hi)*0.5; span=max(hi.x-lo.x,hi.y-lo.y,hi.z-lo.z,8.0)
    scene=bpy.context.scene; old_camera=scene.camera; old_engine=scene.render.engine
    old_res=(scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage)
    camera_data=bpy.data.cameras.new("YH_REVIEW_CAMERA");camera=bpy.data.objects.new("YH_REVIEW_CAMERA",camera_data);scene.collection.objects.link(camera)
    light_data=bpy.data.lights.new("YH_REVIEW_KEY","AREA");light=bpy.data.objects.new("YH_REVIEW_KEY",light_data);scene.collection.objects.link(light)
    light_data.energy=span*span*12;light_data.shape="DISK";light_data.size=span
    scene.render.engine=engine;scene.render.resolution_x=resolution[0];scene.render.resolution_y=resolution[1];scene.render.resolution_percentage=100
    if hasattr(scene,"eevee"): pass
    if engine=="BLENDER_EEVEE_NEXT" and hasattr(scene,"eevee"): scene.eevee.taa_render_samples=samples
    if engine=="CYCLES": scene.cycles.samples=samples
    angles={"front":0.0,"corner":math.radians(38),"street":math.radians(72),"back":math.pi,"roof":math.radians(35),"detail":0.0}
    manifest=[]
    try:
        for shot in shots:
            angle=angles.get(shot,0.0)
            distance=span*2.3
            eye=Vector((center.x+math.sin(angle)*distance,center.y-math.cos(angle)*distance,center.z+span*0.42))
            camera.location=eye;camera.rotation_euler=(center-eye).to_track_quat("-Z","Y").to_euler();camera_data.lens=52
            light.location=(center.x-span,center.y-span,center.z+span*1.7)
            light.rotation_euler=(center-light.location).to_track_quat("-Z","Y").to_euler()
            scene.camera=camera
            filename=f"{result['root'].get('building_id')}_{result['root'].get('archetype')}_{shot}.png"
            scene.render.filepath=str((out/filename).resolve())
            bpy.ops.render.render(write_still=True)
            manifest.append({"shot":shot,"filename":filename,"camera_location":list(camera.location),"lens_mm":camera_data.lens,"bytes":(out/filename).stat().st_size})
    finally:
        scene.camera=old_camera;scene.render.engine=old_engine
        scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=old_res
        bpy.data.objects.remove(camera,do_unlink=True);bpy.data.objects.remove(light,do_unlink=True)
        bpy.data.cameras.remove(camera_data);bpy.data.lights.remove(light_data)
    return manifest
