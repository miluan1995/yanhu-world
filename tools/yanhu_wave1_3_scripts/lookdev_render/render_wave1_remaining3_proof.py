#!/usr/bin/env python3
"""
Render sunlit Cycles Hero Lookdev Proof Sheet for Wave-1 remaining 3 AAA masters:
  - W1_02_gujie_3f_hero.glb
  - W1_03_oldres_6f_brick_hero.glb
  - W1_04_oldres_5f_pitched_hero.glb
"""
import os
import math
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

GLB_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave1_glbs"
RENDER_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/hero_renders"
OUT_PROOF = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave1_remaining3_lookdev_proof.png"
os.makedirs(RENDER_DIR, exist_ok=True)


def render_one(glb_name, out_png, cam_loc, cam_tgt, lens=34.0, w=800, h=1160):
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

    # Ground asphalt + concrete apron
    bpy.ops.mesh.primitive_plane_add(size=180, location=(0, 0, -0.01))
    road = bpy.context.active_object
    mat_road = bpy.data.materials.new("MAT_Asphalt")
    mat_road.use_nodes = True
    bsdf = mat_road.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.16, 0.165, 0.17, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.86
    road.data.materials.append(mat_road)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -7.2, -0.04))
    sw = bpy.context.active_object
    sw.scale = (34.0, 4.6, 0.08)
    mat_sw = bpy.data.materials.new("MAT_Sidewalk")
    mat_sw.use_nodes = True
    bsdf_sw = mat_sw.node_tree.nodes.get("Principled BSDF")
    bsdf_sw.inputs["Base Color"].default_value = (0.50, 0.49, 0.46, 1.0)
    bsdf_sw.inputs["Roughness"].default_value = 0.88
    sw.data.materials.append(mat_sw)

    # Sky bounce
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

    # Camera
    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_obj.location = Vector(cam_loc)
    rot_quat = (Vector(cam_tgt) - cam_obj.location).to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()
    cam_obj.data.lens = lens
    cam_obj.data.clip_start = 0.1
    cam_obj.data.clip_end = 300.0

    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.filepath = os.path.join(RENDER_DIR, out_png)
    bpy.ops.render.render(write_still=True)
    print("Rendered:", out_png)


def compose():
    im2 = Image.open(os.path.join(RENDER_DIR, "shot_w1_02.png")).convert("RGB")
    im3 = Image.open(os.path.join(RENDER_DIR, "shot_w1_03.png")).convert("RGB")
    im4 = Image.open(os.path.join(RENDER_DIR, "shot_w1_04.png")).convert("RGB")

    W, H = 2448, 1220
    canvas = Image.new("RGB", (W, H), (18, 20, 24))
    canvas.paste(im2, (16, 44))
    canvas.paste(im3, (824, 44))
    canvas.paste(im4, (1632, 44))

    draw = ImageDraw.Draw(canvas)
    try:
        font_title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
        font_lbl = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 16)
    except Exception:
        font_title = ImageFont.load_default()
        font_lbl = ImageFont.load_default()

    draw.text((20, 10), "yanhu-world Wave-1 AAA Hero Masters (W1-02 / W1-03 / W1-04) | 2K PBR + Trim Sheet + Recessed Interiors", fill=(235, 238, 242), font=font_title)

    labels = [
        (28, 56, "W1-02 Gujie Historic 3F (Qingbrick + Timber Lattice + Gray-Tile Gable)"),
        (836, 56, "W1-03 80s-90s OldRes 6F (Red Brick + Twin Stairwells + Solar Heaters)"),
        (1644, 56, "W1-04 Pinggaipo 5F (Cream Tile + Red Band + Terracotta Hip Roof)"),
    ]
    for lx, ly, txt in labels:
        bbox = draw.textbbox((lx, ly), txt, font=font_lbl)
        draw.rectangle([bbox[0] - 8, bbox[1] - 4, bbox[2] + 8, bbox[3] + 4], fill=(16, 18, 22))
        draw.text((lx, ly), txt, fill=(245, 220, 165), font=font_lbl)

    canvas.save(OUT_PROOF, optimize=True)
    print("SAVED WAVE-1 REMAINING 3 PROOF:", OUT_PROOF)


if __name__ == "__main__":
    # W1-02: 14.4 x 10.2 x 12.6m (elevated slightly to show grey-tile gable roof & timber eaves!)
    render_one("W1_02_gujie_3f_hero.glb", "shot_w1_02.png", (-15.0, -21.0, 9.2), (0.0, -0.5, 6.2), lens=35.0)
    # W1-03: 21.6 x 10.8 x 21.5m (elevated to show twin stairwells + 3 rooftop solar water heaters!)
    render_one("W1_03_oldres_6f_brick_hero.glb", "shot_w1_03.png", (-21.0, -32.0, 19.5), (0.0, -0.5, 10.5), lens=34.0)
    # W1-04: 21.6 x 10.8 x 19.6m (elevated to show terracotta 4-slope hip roof + dormers!)
    render_one("W1_04_oldres_5f_pitched_hero.glb", "shot_w1_04.png", (-21.0, -32.0, 18.5), (0.0, -0.5, 9.6), lens=34.0)
    compose()
