#!/usr/bin/env python3
"""
Render 3-angle sunlit Cycles Hero Lookdev Proof Sheet v2 for W1_01_oldtown_mixed_hero.glb
with front-raking warm North China afternoon sunlight.
"""
import os
import math
import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

GLB_PATH = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave1_glbs/W1_01_oldtown_mixed_hero.glb"
RENDER_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/hero_renders"
OUT_PROOF = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/w1_01_hero_lookdev_proof.png"
os.makedirs(RENDER_DIR, exist_ok=True)


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 6

    scene.view_settings.view_transform = "Filmic"
    try:
        scene.view_settings.look = "Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    bpy.ops.import_scene.gltf(filepath=GLB_PATH)

    # Asphalt road
    bpy.ops.mesh.primitive_plane_add(size=140, location=(0, 0, -0.01))
    road = bpy.context.active_object
    mat_road = bpy.data.materials.new("MAT_Asphalt")
    mat_road.use_nodes = True
    bsdf = mat_road.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.16, 0.165, 0.17, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.86
    road.data.materials.append(mat_road)

    # Concrete sidewalk apron
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -6.8, -0.04))
    sw = bpy.context.active_object
    sw.scale = (28.0, 4.4, 0.08)
    mat_sw = bpy.data.materials.new("MAT_Sidewalk")
    mat_sw.use_nodes = True
    bsdf_sw = mat_sw.node_tree.nodes.get("Principled BSDF")
    bsdf_sw.inputs["Base Color"].default_value = (0.50, 0.49, 0.46, 1.0)
    bsdf_sw.inputs["Roughness"].default_value = 0.88
    sw.data.materials.append(mat_sw)

    # Clear warm blue sky bounce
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

    # Warm North China afternoon Sun shining DIRECTLY onto front (-Y) facade at raking 40 deg angle!
    # Sun ray direction = local -Z; rotate X=+52 deg tilts ray toward +Y (shining onto -Y front wall!)
    # rotate Z=+35 deg shifts sun to front-right so shadows rake sharply left across window reveals!
    sun_data = bpy.data.lights.new("Yuncheng_Afternoon_Sun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.94, 0.85)
    sun_data.angle = math.radians(1.1)
    sun_obj = bpy.data.objects.new("Yuncheng_Afternoon_Sun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(52), 0.0, math.radians(32))

    cam_data = bpy.data.cameras.new("HeroCam")
    cam_obj = bpy.data.objects.new("HeroCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def point_camera(cam_obj, loc, target, lens=35.0):
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()
    cam_obj.data.lens = lens
    cam_obj.data.clip_start = 0.1
    cam_obj.data.clip_end = 300.0


def render_shots():
    scene, cam = setup_scene()
    shots = [
        # 1. Left Hero 3/4 Establishing Shot (elevated slightly so solar water heaters & roof penthouse are visible!)
        ("shot_hero_34.png", 1360, 1300, (-17.5, -24.5, 13.5), (0.0, -0.8, 10.6), 34.0),
        # 2. Top-Right Close-up: Ground Floor Shopfront & Granite Plinth (sunlit!)
        ("shot_closeup_gf.png", 1040, 640, (-5.6, -12.6, 2.3), (-1.2, -5.0, 2.2), 42.0),
        # 3. Bottom-Right Close-up: Upper Recessed Window + Stainless Cage + Balcony + AC Unit
        ("shot_closeup_upper.png", 1040, 640, (-6.0, -12.2, 8.8), (-2.5, -5.0, 9.0), 46.0),
    ]
    for fname, w, h, loc, tgt, lens in shots:
        scene.render.resolution_x = w
        scene.render.resolution_y = h
        scene.render.resolution_percentage = 100
        scene.render.filepath = os.path.join(RENDER_DIR, fname)
        point_camera(cam, loc, tgt, lens=lens)
        bpy.ops.render.render(write_still=True)
        print("Rendered:", fname)


def compose_proof_sheet():
    im_hero = Image.open(os.path.join(RENDER_DIR, "shot_hero_34.png")).convert("RGB")
    im_gf = Image.open(os.path.join(RENDER_DIR, "shot_closeup_gf.png")).convert("RGB")
    im_up = Image.open(os.path.join(RENDER_DIR, "shot_closeup_upper.png")).convert("RGB")

    W, H = 2440, 1360
    canvas = Image.new("RGB", (W, H), (18, 20, 24))
    canvas.paste(im_hero, (16, 44))
    canvas.paste(im_gf, (1392, 44))
    canvas.paste(im_up, (1392, 704))

    draw = ImageDraw.Draw(canvas)
    try:
        font_title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
        font_lbl = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17)
    except Exception:
        font_title = ImageFont.load_default()
        font_lbl = ImageFont.load_default()

    draw.text((20, 10), "yanhu-world AAA Lookdev Hero Benchmark | W1-01 Old-Town Mixed Shopfront (6F, 14.4x10.2m, 2K PBR + Trim Sheet + Recessed Interiors)", fill=(235, 238, 242), font=font_title)

    labels = [
        (28, 56, "1. 3/4 Hero Establishing (Full 6F + Rooftop Solar Heaters + Downpipes)"),
        (1404, 56, "2. Ground Shopfront Close-up (Granite Plinth, Recessed Lit Shops, Roller Shutter)"),
        (1404, 716, "3. Upper Bay Close-up (0.22m Recess, Stainless Cage, Balcony, AC Unit, Strip Tiles)"),
    ]
    for lx, ly, txt in labels:
        bbox = draw.textbbox((lx, ly), txt, font=font_lbl)
        draw.rectangle([bbox[0] - 8, bbox[1] - 4, bbox[2] + 8, bbox[3] + 4], fill=(16, 18, 22))
        draw.text((lx, ly), txt, fill=(245, 220, 165), font=font_lbl)

    canvas.save(OUT_PROOF, optimize=True)
    print("SAVED PROOF SHEET:", OUT_PROOF)


if __name__ == "__main__":
    render_shots()
    compose_proof_sheet()
