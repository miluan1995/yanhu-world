#!/usr/bin/env python3
"""
Render sunlit Cycles Hero Lookdev Proof Sheet for Wave-2 4 AAA masters
using the exact Wave-1 lighting, Filmic Medium High Contrast color management,
asphalt + sidewalk apron, and low street-level 3/4 hero cameras.
"""
import os
import math
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

GLB_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/models/wave2"
RENDER_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/hero_renders"
OUT_PROOF = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave2_all4_lookdev_proof.png"
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(os.path.dirname(OUT_PROOF), exist_ok=True)


def render_one(glb_name, out_png, cam_loc, cam_tgt, lens=34.0, w=900, h=960, sw_y=-7.2):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 6

    scene.view_settings.view_transform = "Filmic"
    try:
        scene.view_settings.look = "Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    bpy.ops.import_scene.gltf(filepath=os.path.join(GLB_DIR, glb_name))

    # Measure tris & dims from imported GLB
    tris = 0
    min_x = min_y = min_z = 1e9
    max_x = max_y = max_z = -1e9
    for o in bpy.data.objects:
        if o.type == "MESH":
            for p in o.data.polygons:
                tris += len(p.vertices) - 2
            for v in o.bound_box:
                wv = o.matrix_world @ Vector(v)
                min_x, max_x = min(min_x, wv.x), max(max_x, wv.x)
                min_y, max_y = min(min_y, wv.y), max(max_y, wv.y)
                min_z, max_z = min(min_z, wv.z), max(max_z, wv.z)

    # Dark asphalt road + concrete sidewalk apron (exact Wave-1 staging)
    bpy.ops.mesh.primitive_plane_add(size=240, location=(0, 0, -0.01))
    road = bpy.context.active_object
    mat_road = bpy.data.materials.new("MAT_Asphalt")
    mat_road.use_nodes = True
    bsdf = mat_road.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.16, 0.165, 0.17, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.86
    road.data.materials.append(mat_road)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, sw_y, -0.04))
    sw = bpy.context.active_object
    sw.scale = (46.0, 5.2, 0.08)
    mat_sw = bpy.data.materials.new("MAT_Sidewalk")
    mat_sw.use_nodes = True
    bsdf_sw = mat_sw.node_tree.nodes.get("Principled BSDF")
    bsdf_sw.inputs["Base Color"].default_value = (0.50, 0.49, 0.46, 1.0)
    bsdf_sw.inputs["Roughness"].default_value = 0.88
    sw.data.materials.append(mat_sw)

    # Sky bounce (exact Wave-1)
    world = bpy.data.worlds.new("Yuncheng_Sky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.48, 0.64, 0.88, 1.0)
    bg.inputs["Strength"].default_value = 0.72
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm North China afternoon Sun shining onto front (-Y) facade at raking 32 deg angle
    sun_data = bpy.data.lights.new("Yuncheng_Sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.94, 0.85)
    sun_data.angle = math.radians(1.1)
    sun_obj = bpy.data.objects.new("Yuncheng_Sun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(52), 0.0, math.radians(32))

    # Low street-level / human-eye 3/4 hero camera
    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = Vector(cam_loc)
    rot_quat = (Vector(cam_tgt) - cam_obj.location).to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()
    cam_obj.data.lens = lens
    cam_obj.data.clip_start = 0.1
    cam_obj.data.clip_end = 400.0

    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    return tris, (max_x - min_x, max_y - min_y, max_z - min_z)


def main():
    specs = [
        (
            "W2_01_village_3f_hero.glb",
            "w2_01_hero.png",
            "W2-01: Yuncheng Urban-Village Self-Built (3F)",
            (13.5, -18.5, 4.6),
            (0.0, 0.0, 6.4),
            34.0,
            -7.5,
        ),
        (
            "W2_02_newres_12f_tower_hero.glb",
            "w2_02_hero.png",
            "W2-02: New-Estate Modern High-Rise Tower (12F)",
            (25.0, -39.0, 12.0),
            (0.0, 0.0, 20.5),
            32.0,
            -9.5,
        ),
        (
            "W2_03_civic_school_hospital_hero.glb",
            "w2_03_hero.png",
            "W2-03: Civic School / Hospital Main Building (5F)",
            (21.5, -31.0, 6.2),
            (0.0, 0.0, 10.6),
            34.0,
            -9.5,
        ),
        (
            "W2_04_saltlake_cultural_pavilion_hero.glb",
            "w2_04_hero.png",
            "W2-04: Salt Lake / Hedong Double-Eave Pavilion (2F)",
            (17.5, -24.5, 4.8),
            (0.0, 0.0, 7.6),
            34.0,
            -9.5,
        ),
    ]

    panels = []
    for glb, png_name, title, cam_loc, cam_tgt, lens, sw_y in specs:
        out_p = os.path.join(RENDER_DIR, png_name)
        tris, dims = render_one(glb, out_p, cam_loc, cam_tgt, lens=lens, sw_y=sw_y)
        cap = f"{title}  |  {tris:,} tris  |  {dims[0]:.1f}x{dims[1]:.1f}x{dims[2]:.1f}m"
        panels.append((out_p, cap))
        print(f"[Render] {cap}")

    W, H = 900, 960
    pad = 16
    hdr = 68
    cap_h = 44
    CW = W * 2 + pad * 3
    CH = hdr + (H + cap_h) * 2 + pad * 3
    canvas = Image.new("RGB", (CW, CH), (15, 17, 21))
    draw = ImageDraw.Draw(canvas)
    try:
        f_t = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
        f_s = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 17)
        f_c = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 16)
    except Exception:
        f_t = f_s = f_c = ImageFont.load_default()

    draw.text((pad, 12), "yanhu-world Wave-2 AAA Hero Buildings — Full Wave-1 Standard Lookdev Proof (v2)", fill=(242, 246, 250), font=f_t)
    draw.text((pad, 43), "Beveled Trims + 4-Layer Weathering + Crystal Glass (Alpha 0.14) + Lit Interiors (2.6) + 2K PBR + Raking 32deg Sun", fill=(172, 184, 198), font=f_s)

    for idx, (img_p, cap) in enumerate(panels):
        r, c = divmod(idx, 2)
        x = pad + c * (W + pad)
        y = hdr + pad + r * (H + cap_h + pad)
        im = Image.open(img_p).convert("RGB").resize((W, H), Image.LANCZOS)
        canvas.paste(im, (x, y))
        draw.rectangle([x, y + H, x + W, y + H + cap_h], fill=(22, 26, 33))
        draw.text((x + 12, y + H + 12), cap, fill=(235, 240, 246), font=f_c)

    canvas.save(OUT_PROOF, optimize=True)
    print(f"[Proof Saved] {OUT_PROOF} ({CW}x{CH})")


if __name__ == "__main__":
    main()
