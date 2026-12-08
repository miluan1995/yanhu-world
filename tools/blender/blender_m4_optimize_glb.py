"""
Blender 4.x / 5.3 批处理脚本：静态资产原点归底居中、跳过蒙皮骨骼减面、贴图限幅 <=1024px 并导出标准 WebP .glb（兼容 MeshoptDecoder 管线）
用法：blender --background --python blender_m4_optimize_glb.py -- <input_dir> <output_dir> [max_tris=3000] [max_tex=1024]
"""
import bpy
import sys
import os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) < 2:
    print("Usage: blender -b -P blender_m4_optimize_glb.py -- <in_dir> <out_dir> [max_tris=3000] [max_tex=1024]")
    sys.exit(1)

in_dir, out_dir = argv[0], argv[1]
max_tris = int(argv[2]) if len(argv) > 2 else 3000
max_tex = int(argv[3]) if len(argv) > 3 else 1024
os.makedirs(out_dir, exist_ok=True)


def center_and_ground_static(meshes):
    """静态网格包围盒中心 (X, Y) 对齐原点，最低点 (Z) 归零到地面。"""
    if not meshes:
        return
    deps = bpy.context.evaluated_depsgraph_get()
    xs, ys, zs = [], [], []
    for o in meshes:
        eo = o.evaluated_get(deps)
        for corner in eo.bound_box:
            w = eo.matrix_world @ Vector(corner)
            xs.append(w.x)
            ys.append(w.y)
            zs.append(w.z)
    if not xs:
        return
    dx = -0.5 * (min(xs) + max(xs))
    dy = -0.5 * (min(ys) + max(ys))
    dz = -min(zs)
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.location.x += dx
            obj.location.y += dy
            obj.location.z += dz


for fname in sorted(os.listdir(in_dir)):
    if not fname.lower().endswith((".glb", ".gltf")):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    in_path = os.path.join(in_dir, fname)
    bpy.ops.import_scene.gltf(filepath=in_path)
    if bpy.context.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    armatures = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_tris = sum(len(o.data.polygons) for o in meshes)

    if not armatures:
        center_and_ground_static(meshes)

    ratio = min(1.0, max_tris / max(1, total_tris))
    if ratio < 0.98:
        for o in meshes:
            # 带骨骼或顶点权重的角色/动画模型跳过 Decimate，防止破坏蒙皮权重
            has_skin = len(o.vertex_groups) > 0 or any(m.type == "ARMATURE" for m in o.modifiers)
            if has_skin or len(o.data.polygons) < 40:
                continue
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            mod = o.modifiers.new("DecimateM4", "DECIMATE")
            mod.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=mod.name)

    for img in bpy.data.images:
        w, h = img.size
        if max(w, h) > max_tex:
            scale = max_tex / max(w, h)
            img.scale(max(1, int(w * scale)), max(1, int(h * scale)))

    out_path = os.path.join(out_dir, os.path.splitext(fname)[0] + "_opt.glb")
    # 关闭 Draco 压缩，输出标准 WebP 贴图 GLB 以直连当前前端 GLTFLoader / MeshoptDecoder 管线
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=False,
    )
    print(f"Optimized {fname}: tris={total_tris}, ratio={ratio:.2f}, skinned={bool(armatures)} -> {out_path}")
