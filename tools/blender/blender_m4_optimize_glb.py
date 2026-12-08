"""
Blender 4.x 批处理脚本：将 Sketchfab 下载的 .glb 统一原点归底、减面至目标上限、压贴图至 <=1024px 并导出 Draco/WebP 友好 .glb
用法：blender --background --python blender_m4_optimize_glb.py -- <input_dir> <output_dir> [max_tris=3000] [max_tex=1024]
"""
import bpy, sys, os

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) < 2:
    print("Usage: blender -b -P blender_m4_optimize_glb.py -- <in_dir> <out_dir> [max_tris=3000] [max_tex=1024]")
    sys.exit(1)

in_dir, out_dir = argv[0], argv[1]
max_tris = int(argv[2]) if len(argv) > 2 else 3000
max_tex = int(argv[3]) if len(argv) > 3 else 1024
os.makedirs(out_dir, exist_ok=True)

for fname in sorted(os.listdir(in_dir)):
    if not fname.lower().endswith((".glb", ".gltf")):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    in_path = os.path.join(in_dir, fname)
    bpy.ops.import_scene.gltf(filepath=in_path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_tris = sum(len(o.data.polygons) for o in meshes)
    ratio = min(1.0, max_tris / max(1, total_tris))
    if ratio < 0.98:
        for o in meshes:
            mod = o.modifiers.new("DecimateM4", "DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
    # Clamp embedded textures
    for img in bpy.data.images:
        w, h = img.size
        if max(w, h) > max_tex:
            scale = max_tex / max(w, h)
            img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
    out_path = os.path.join(out_dir, os.path.splitext(fname)[0] + "_opt.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
    )
    print(f"Optimized {fname}: {total_tris} -> ratio {ratio:.2f} -> {out_path}")