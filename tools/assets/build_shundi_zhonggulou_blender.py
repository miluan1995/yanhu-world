#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 舜帝陵 · 钟鼓楼 (lm.shundi_zhonggulou, MIT).
Square 2-storey imperial Bell/Drum Pavilion (~7.4 x 7.4 x 12.2 m, buried skirt to -0.8 m).
Reuses .cache/tex_shundi PBR textures so it harmonizes seamlessly with 山门, 献殿 & 正殿.
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_shundi")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "shundi_zhonggulou.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.6, 0.6, 0.6, 1.0), rough=0.6, metal=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if not prefix:
        return mat
    for suffix, cs, slot in [("color", "sRGB", "color"), ("normal", "Non-Color", "normal"), ("orm", "Non-Color", "orm")]:
        p = os.path.join(tex_dir, f"{prefix}_{suffix}.png")
        if not os.path.exists(p):
            continue
        img = bpy.data.images.load(p, check_existing=True)
        img.colorspace_settings.name = cs
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        if slot == "color":
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        elif slot == "normal":
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = 0.85
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        elif slot == "orm":
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(tn.outputs["Color"], sep.inputs["Color"])
            nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
            nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    return mat


def box_uv(faces, uv_layer, tile=2.0):
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            c = l.vert.co
            if az >= ax and az >= ay:
                l[uv_layer].uv = (c.x / tile, c.y / tile)
            elif ax >= ay:
                l[uv_layer].uv = (c.y / tile, c.z / tile)
            else:
                l[uv_layer].uv = (c.x / tile, c.z / tile)


def add_box(bm, uv, cx, cy, z0, z1, sx, sy, mat_idx, tile=2.0):
    hx, hy = sx * 0.5, sy * 0.5
    pts = [
        Vector((cx - hx, cy - hy, z0)), Vector((cx + hx, cy - hy, z0)),
        Vector((cx + hx, cy + hy, z0)), Vector((cx - hx, cy + hy, z0)),
        Vector((cx - hx, cy - hy, z1)), Vector((cx + hx, cy - hy, z1)),
        Vector((cx + hx, cy + hy, z1)), Vector((cx - hx, cy + hy, z1)),
    ]
    vs = [bm.verts.new(p) for p in pts]
    faces = []
    for qi in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        f = bm.faces.new(tuple(vs[i] for i in qi))
        f.material_index = mat_idx
        f.normal_update()
        faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    box_uv(faces, uv, tile=tile)


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=10):
    mat = Matrix.Translation((cx, cy, 0.5 * (z0 + z1)))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=segs, radius1=r, radius2=r * 0.94, depth=z1 - z0, matrix=mat)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = abs(f.normal.z) < 0.7
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        for l in f.loops:
            c = l.vert.co
            ang = math.atan2(c.y - cy, c.x - cx)
            l[uv].uv = ((ang + math.pi) / (2.0 * math.pi), (c.z - z0) / 3.0)


def add_lantern(bm, uv, cx, cy, z_top, mat_lantern, mat_trim):
    add_box(bm, uv, cx, cy, z_top - 0.42, z_top, 0.04, 0.04, mat_trim, tile=0.5)
    mat = Matrix.Translation((cx, cy, z_top - 0.66)) @ Matrix.Diagonal((0.20, 0.20, 0.24, 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=1.0, matrix=mat)
    for f in {ff for v in res["verts"] for ff in v.link_faces}:
        f.material_index = mat_lantern
        f.smooth = True
        for l in f.loops:
            l[uv].uv = (0.5, 0.5)


def add_concave_skirt_eave(bm, uv, inner_w, outer_w, z_top, z_bot, mat_roof, mat_trim, mat_soffit, steps=4):
    def ring(t):
        u = 1.0 - t
        z = z_bot + (z_top - z_bot) * (u ** 1.55)
        h = (inner_w + (outer_w - inner_w) * t) * 0.5
        pts = []
        n_edge = 6
        corners = [(-h, -h), (h, -h), (h, h), (-h, h)]
        for ci in range(4):
            ax, ay = corners[ci]
            bx, by = corners[(ci + 1) % 4]
            for j in range(n_edge):
                f = j / n_edge
                px, py = ax + (bx - ax) * f, ay + (by - ay) * f
                cf = (abs(px / h) * abs(py / h)) ** 3.0
                pts.append(bm.verts.new((px, py, z + 0.42 * (t ** 1.8) * cf)))
        return pts

    rings = [ring(i / steps) for i in range(steps + 1)]
    soff = [[bm.verts.new((v.co.x, v.co.y, v.co.z - 0.12)) for v in r] for r in rings]
    m = len(rings[0])
    for i in range(steps):
        mat_i = mat_trim if i == steps - 1 else mat_roof
        for j in range(m):
            jn = (j + 1) % m
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.material_index = mat_i
            for l, t_uv in zip(f.loops, [(j * 0.4, i * 0.4), (j * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, i * 0.4)]):
                l[uv].uv = t_uv
            fs = bm.faces.new((soff[i][jn], soff[i + 1][jn], soff[i + 1][j], soff[i][j]))
            fs.material_index = mat_soffit
            for l in fs.loops:
                l[uv].uv = (l.vert.co.x / 2.0, l.vert.co.y / 2.0)
    for j in range(m):
        jn = (j + 1) % m
        fl = bm.faces.new((rings[steps][j], soff[steps][j], soff[steps][jn], rings[steps][jn]))
        fl.material_index = mat_trim
        for l in fl.loops:
            l[uv].uv = (j * 0.3, 0.5)


def add_pyramidal_roof(bm, uv, base_w, z_eave, z_apex, mat_roof, mat_trim, mat_soffit, steps=5):
    def ring(t):
        h = max(0.18, (base_w * 0.5) * t)
        z = z_apex - (z_apex - z_eave) * (t ** 0.72)
        pts = []
        n_edge = 6
        corners = [(-h, -h), (h, -h), (h, h), (-h, h)]
        for ci in range(4):
            ax, ay = corners[ci]
            bx, by = corners[(ci + 1) % 4]
            for j in range(n_edge):
                f = j / n_edge
                px, py = ax + (bx - ax) * f, ay + (by - ay) * f
                cf = (abs(px / h) * abs(py / h)) ** 3.0
                pts.append(bm.verts.new((px, py, z + 0.48 * (t ** 1.8) * cf)))
        return pts

    rings = [ring(max(0.05, i / steps)) for i in range(steps + 1)]
    m = len(rings[0])
    for i in range(steps):
        mat_i = mat_trim if i == steps - 1 else mat_roof
        for j in range(m):
            jn = (j + 1) % m
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.material_index = mat_i
            for l, t_uv in zip(f.loops, [(j * 0.4, i * 0.4), (j * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, i * 0.4)]):
                l[uv].uv = t_uv
    add_box(bm, uv, 0.0, 0.0, z_eave - 0.14, z_eave + 0.02, base_w - 0.3, base_w - 0.3, mat_soffit, tile=2.0)
    # 4 smooth emerald-green diagonal hip ridges + golden finial (宝顶)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(steps):
                t0, t1 = max(0.05, i / steps), (i + 1) / steps
                p0 = Vector((sx * base_w * 0.5 * t0, sy * base_w * 0.5 * t0, z_apex - (z_apex - z_eave) * (t0 ** 0.72) + 0.48 * (t0 ** 1.8) + 0.08))
                p1 = Vector((sx * base_w * 0.5 * t1, sy * base_w * 0.5 * t1, z_apex - (z_apex - z_eave) * (t1 ** 0.72) + 0.48 * (t1 ** 1.8) + 0.08))
                dvec = p1 - p0
                seg_l = dvec.length
                if seg_l > 1e-4:
                    q = Vector((0, 0, 1)).rotation_difference(dvec.normalized())
                    mat = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
                    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.14, radius2=0.12, depth=seg_l + 0.1, matrix=mat)
                    for f in {ff for v in res["verts"] for ff in v.link_faces}:
                        f.material_index = mat_trim
                        for l in f.loops:
                            l[uv].uv = (i * 0.4, 0.5)
    add_col(bm, uv, 0.0, 0.0, z_apex - 0.05, z_apex + 0.45, 0.42, mat_roof, segs=10)
    add_col(bm, uv, 0.0, 0.0, z_apex + 0.45, z_apex + 0.92, 0.22, mat_roof, segs=10)


def build_zhonggulou(tex_dir, out_glb):
    clear_scene()
    mesh = bpy.data.meshes.new("shundi_zhonggulou_mesh")
    obj = bpy.data.objects.new("shundi_zhonggulou", mesh)
    bpy.context.collection.objects.link(obj)
    mats = [
        make_mat("sd_bluestone", tex_dir, "sd_bluestone", (0.56, 0.54, 0.50, 1), 0.80, 0.0),
        make_mat("sd_brick", tex_dir, "sd_brick", (0.40, 0.40, 0.39, 1), 0.84, 0.0),
        make_mat("sd_vermilion", tex_dir, "sd_vermilion", (0.54, 0.12, 0.09, 1), 0.46, 0.0),
        make_mat("sd_glaze_yellow", tex_dir, "sd_glaze_yellow", (0.72, 0.50, 0.12, 1), 0.25, 0.14),
        make_mat("sd_glaze_green", tex_dir, "sd_glaze_green", (0.14, 0.40, 0.26, 1), 0.25, 0.12),
        make_mat("sd_dougong", tex_dir, "sd_dougong", (0.14, 0.38, 0.32, 1), 0.54, 0.14),
        make_mat("sd_lattice", tex_dir, "sd_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),
        make_mat("sd_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),
    ]
    for m in mats:
        obj.data.materials.append(m)
    STONE, BRICK, RED, YELLOW, GREEN, DOUGONG, LATTICE, LANTERN = range(8)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # Podium (buried to -0.8 m) + front stairs
    add_box(bm, uv, 0.0, 0.0, -0.80, 0.90, 7.6, 7.6, STONE, tile=2.0)
    for st in range(4):
        add_box(bm, uv, 0.0, -4.0 - st * 0.40, -0.40, 0.90 - st * 0.22, 3.2, 0.44, STONE, tile=1.5)

    # Lower brick storey + corner vermilion columns + arched doorway
    add_box(bm, uv, 0.0, 0.0, 0.90, 4.75, 5.8, 5.8, BRICK, tile=2.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_col(bm, uv, sx * 2.85, sy * 2.85, 0.90, 4.80, 0.22, RED, segs=10)
    for sy in (-2.96, 2.96):
        add_box(bm, uv, 0.0, sy, 0.95, 3.55, 2.1, 0.16, LATTICE, tile=2.4)

    # Lower dougong + concave waist skirt eave
    add_box(bm, uv, 0.0, 0.0, 4.70, 5.35, 6.2, 6.2, DOUGONG, tile=2.8)
    add_concave_skirt_eave(bm, uv, 5.2, 8.2, 5.85, 4.85, YELLOW, GREEN, RED, steps=4)

    # Upper open gallery w/ 12 perimeter columns, recessed lattice doors, hanging red lanterns
    add_box(bm, uv, 0.0, 0.0, 5.45, 8.25, 4.2, 4.2, LATTICE, tile=2.6)
    coords = [-2.4, 0.0, 2.4]
    for cx in coords:
        for cy in coords:
            if cx == 0.0 and cy == 0.0:
                continue
            add_col(bm, uv, cx, cy, 5.40, 8.35, 0.19, RED, segs=8)
    for lx, ly in [(0.0, -3.2), (0.0, 3.2), (-3.2, 0.0), (3.2, 0.0)]:
        add_lantern(bm, uv, lx, ly, 4.95, LANTERN, YELLOW)

    # Upper dougong + concave pyramidal glazed roof + golden finial (Z ~ 12.2 m)
    add_box(bm, uv, 0.0, 0.0, 8.25, 8.90, 5.2, 5.2, DOUGONG, tile=2.6)
    add_pyramidal_roof(bm, uv, 7.6, 8.58, 11.35, YELLOW, GREEN, RED, steps=5)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Shundi Zhonggulou built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d, 2) for d in obj.dimensions)}")
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format="GLB", export_yup=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=76, export_meshopt_compression_enable=False,
        export_normals=True, export_texcoords=True, export_materials="EXPORT",
    )
    print(f"Exported Shundi Zhonggulou GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_zhonggulou(a.tex_dir, a.out)
