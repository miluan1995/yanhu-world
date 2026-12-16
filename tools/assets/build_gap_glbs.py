#!/usr/bin/env python3
"""
Self-authored, license-free procedural PBR GLB builder for Virtual Yuncheng (yanhu-world).
Generates the 3 remaining gap assets in true 1:1 metric coordinates (Y-up, ground at Y=0):
  1. app/public/models/landmarks/lm_gulou_yuncheng_pbr.glb      (Yuncheng Gulou, 14x14x24 m)
  2. app/public/models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb   (Dayun EV Bus, 10.5x2.5x3.15 m)
  3. app/public/models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb  (BYD Qin EV Taxi, 4.68x1.77x1.50 m)

Pure Python 3 standard library (no external dependencies).
"""
import json
import math
import os
import struct
import zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


# ---------------------------------------------------------------------------
# Minimal PNG encoder (RGB / RGBA) for embedded procedural PBR textures
# ---------------------------------------------------------------------------
def encode_png(w, h, rgb_bytes):
    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)  # filter type 0
        raw.extend(rgb_bytes[y * stride : (y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
        + chunk(b"IEND", b"")
    )


def clamp8(v):
    return 0 if v < 0 else (255 if v > 255 else int(v))


def hash2(x, y):
    n = math.sin(x * 127.1 + y * 311.7) * 43758.5453123
    return n - math.floor(n)


def make_grey_brick_png(w=256, h=256):
    buf = bytearray(w * h * 3)
    rows, cols = 16, 8
    rh, cw = h // rows, w // cols
    for y in range(h):
        r = y // rh
        ly = y % rh
        off = (cw // 2) if (r % 2) else 0
        for x in range(w):
            sx = (x + off) % w
            c = sx // cw
            lx = sx % cw
            mortar = ly < 2 or lx < 2
            n = hash2(c + r * 19, r * 7 + (c % 3))
            gr = hash2(x // 2, y // 2) * 14 - 7
            if mortar:
                v = 112 + gr * 0.5
                rgb = (v, v - 2, v - 5)
            else:
                base = 148 + (n - 0.5) * 28 + gr
                rgb = (base + 2, base, base - 3)
            i = (y * w + x) * 3
            buf[i] = clamp8(rgb[0])
            buf[i + 1] = clamp8(rgb[1])
            buf[i + 2] = clamp8(rgb[2])
    return encode_png(w, h, buf)


def make_tile_png(w=256, h=256, base_rgb=(118, 120, 116)):
    buf = bytearray(w * h * 3)
    for y in range(h):
        course = (y % 24) / 24.0
        lap = 0.84 if (y % 24) < 3 else (0.94 + 0.08 * course)
        for x in range(w):
            flute = math.sin((x / 16.0) * math.pi * 2.0) * 0.14
            n = (hash2(x // 4, y // 8) - 0.5) * 12
            k = lap + flute
            i = (y * w + x) * 3
            buf[i] = clamp8(base_rgb[0] * k + n)
            buf[i + 1] = clamp8(base_rgb[1] * k + n)
            buf[i + 2] = clamp8(base_rgb[2] * k + n)
    return encode_png(w, h, buf)


def make_lattice_png(w=256, h=256):
    buf = bytearray(w * h * 3)
    for y in range(h):
        for x in range(w):
            border = x < 14 or x >= w - 14 or y < 14 or y >= h - 14
            rail = abs(y - int(h * 0.68)) < 10
            mullion = (x % 32) < 5 or (y % 32) < 5
            if border or rail:
                rgb = (128, 42, 28)
            elif y > int(h * 0.68):
                # lower solid wainscot panel
                n = (hash2(x // 4, y // 4) - 0.5) * 8
                rgb = (112 + n, 38 + n * 0.4, 26 + n * 0.3)
            elif mullion:
                rgb = (138, 48, 32)
            else:
                # warm dim translucent paper/glass window pane
                g = 0.88 + 0.12 * math.sin((y / float(h)) * math.pi)
                rgb = (56 * g, 48 * g, 42 * g)
            i = (y * w + x) * 3
            buf[i] = clamp8(rgb[0])
            buf[i + 1] = clamp8(rgb[1])
            buf[i + 2] = clamp8(rgb[2])
    return encode_png(w, h, buf)


def make_dougong_png(w=256, h=128):
    buf = bytearray(w * h * 3)
    for y in range(h):
        for x in range(w):
            band = y / float(h)
            cell = (x % 32) / 32.0
            if band < 0.25:
                # upper architrave (blue-green Qing painting)
                rgb = (36, 86, 84) if (0.15 < cell < 0.85) else (168, 134, 62)
            elif band < 0.72:
                # bracket blocks & shadowed recesses
                if 0.22 < cell < 0.78 and (0.32 < band < 0.62):
                    rgb = (144, 52, 34)
                elif 0.12 < cell < 0.88 and (0.28 < band < 0.68):
                    rgb = (44, 104, 88)
                else:
                    rgb = (34, 24, 20)
            else:
                # lower lintel beam with gold trim
                rgb = (156, 122, 54) if band < 0.80 else (124, 42, 28)
            i = (y * w + x) * 3
            buf[i] = clamp8(rgb[0])
            buf[i + 1] = clamp8(rgb[1])
            buf[i + 2] = clamp8(rgb[2])
    return encode_png(w, h, buf)


def make_bus_livery_png(w=256, h=256):
    # UV v=0 bottom, v=1 top; u wraps along side
    buf = bytearray(w * h * 3)
    for y in range(h):
        v = 1.0 - y / float(h - 1)
        for x in range(w):
            u = x / float(w - 1)
            wave = 0.04 * math.sin(u * math.pi * 2.0)
            if v < 0.16:
                # lower charcoal skirt
                rgb = (58, 64, 70)
            elif v < 0.34 + wave:
                # Yuncheng transit emerald green
                rgb = (34, 146, 94)
            elif v < 0.40 + wave:
                # sky-blue eco accent ribbon
                rgb = (46, 152, 212)
            else:
                # clean pearl white upper body
                rgb = (232, 236, 240)
            # subtle panel seam lines
            if (x % 64) == 0 and v > 0.16 and v < 0.92:
                rgb = (rgb[0] * 0.88, rgb[1] * 0.88, rgb[2] * 0.88)
            i = (y * w + x) * 3
            buf[i] = clamp8(rgb[0])
            buf[i + 1] = clamp8(rgb[1])
            buf[i + 2] = clamp8(rgb[2])
    return encode_png(w, h, buf)


def make_taxi_livery_png(w=256, h=256):
    buf = bytearray(w * h * 3)
    for y in range(h):
        v = 1.0 - y / float(h - 1)
        for x in range(w):
            u = x / float(w - 1)
            if v < 0.14:
                rgb = (42, 46, 52)
            elif v < 0.48:
                # Yuncheng signature taxi teal-blue
                rgb = (24, 128, 146)
            elif v < 0.54:
                # taxi checkered waist band (amber/white)
                chk = ((x // 12) + (y // 8)) % 2
                rgb = (238, 184, 34) if chk == 0 else (240, 244, 246)
            else:
                # crisp white upper body/hood/roof
                rgb = (236, 240, 244)
            i = (y * w + x) * 3
            buf[i] = clamp8(rgb[0])
            buf[i + 1] = clamp8(rgb[1])
            buf[i + 2] = clamp8(rgb[2])
    return encode_png(w, h, buf)


# ---------------------------------------------------------------------------
# Mesh & glTF 2.0 GLB Builder
# ---------------------------------------------------------------------------
def vec_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vec_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vec_norm(v):
    l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if l < 1e-9:
        return (0.0, 1.0, 0.0)
    return (v[0] / l, v[1] / l, v[2] / l)


class MeshBucket:
    def __init__(self, mat_idx):
        self.mat_idx = mat_idx
        self.pos = []
        self.nor = []
        self.uv = []
        self.idx = []

    def add_tri(self, p0, p1, p2, uv0=(0, 0), uv1=(1, 0), uv2=(1, 1), n0=None, n1=None, n2=None):
        base = len(self.pos)
        if n0 is None:
            fn = vec_norm(vec_cross(vec_sub(p1, p0), vec_sub(p2, p0)))
            n0 = n1 = n2 = fn
        self.pos.extend([p0, p1, p2])
        self.nor.extend([n0, n1, n2])
        self.uv.extend([uv0, uv1, uv2])
        self.idx.extend([base, base + 1, base + 2])

    def add_quad(self, p0, p1, p2, p3, uv0=(0, 0), uv1=(1, 0), uv2=(1, 1), uv3=(0, 1)):
        fn = vec_norm(vec_cross(vec_sub(p1, p0), vec_sub(p2, p0)))
        self.add_tri(p0, p1, p2, uv0, uv1, uv2, fn, fn, fn)
        self.add_tri(p0, p2, p3, uv0, uv2, uv3, fn, fn, fn)

    def add_box(self, cx, cy, cz, sx, sy, sz, uv_scale=1.0, v_norm=None):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        x0, x1 = cx - hx, cx + hx
        y0, y1 = cy - hy, cy + hy
        z0, z1 = cz - hz, cz + hz

        def fv(y):
            if v_norm is not None:
                lo, hi = v_norm
                return (y - lo) / max(1e-6, hi - lo)
            return y * uv_scale

        # +Z
        self.add_quad(
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
            (x0 * uv_scale, fv(y0)), (x1 * uv_scale, fv(y0)), (x1 * uv_scale, fv(y1)), (x0 * uv_scale, fv(y1)),
        )
        # -Z
        self.add_quad(
            (x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0),
            (x1 * uv_scale, fv(y0)), (x0 * uv_scale, fv(y0)), (x0 * uv_scale, fv(y1)), (x1 * uv_scale, fv(y1)),
        )
        # +X
        self.add_quad(
            (x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1),
            (z1 * uv_scale, fv(y0)), (z0 * uv_scale, fv(y0)), (z0 * uv_scale, fv(y1)), (z1 * uv_scale, fv(y1)),
        )
        # -X
        self.add_quad(
            (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0),
            (z0 * uv_scale, fv(y0)), (z1 * uv_scale, fv(y0)), (z1 * uv_scale, fv(y1)), (z0 * uv_scale, fv(y1)),
        )
        # +Y
        self.add_quad(
            (x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0),
            (x0 * uv_scale, z1 * uv_scale), (x1 * uv_scale, z1 * uv_scale),
            (x1 * uv_scale, z0 * uv_scale), (x0 * uv_scale, z0 * uv_scale),
        )
        # -Y
        self.add_quad(
            (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1),
            (x0 * uv_scale, z0 * uv_scale), (x1 * uv_scale, z0 * uv_scale),
            (x1 * uv_scale, z1 * uv_scale), (x0 * uv_scale, z1 * uv_scale),
        )

    def add_tapered_box(self, x0, x1, z0, z1, y0, y1, tx0, tx1, tz0, tz1, uv_scale=0.5):
        # Bottom corners (y0): (x0,z0), (x1,z0), (x1,z1), (x0,z1)
        # Top corners (y1): (tx0,tz0), (tx1,tz0), (tx1,tz1), (tx0,tz1)
        b00, b10, b11, b01 = (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)
        t00, t10, t11, t01 = (tx0, y1, tz0), (tx1, y1, tz0), (tx1, y1, tz1), (tx0, y1, tz1)
        s = uv_scale
        self.add_quad(b01, b11, t11, t01, (x0 * s, y0 * s), (x1 * s, y0 * s), (tx1 * s, y1 * s), (tx0 * s, y1 * s))
        self.add_quad(b10, b00, t00, t10, (x1 * s, y0 * s), (x0 * s, y0 * s), (tx0 * s, y1 * s), (tx1 * s, y1 * s))
        self.add_quad(b11, b10, t10, t11, (z1 * s, y0 * s), (z0 * s, y0 * s), (tz0 * s, y1 * s), (tz1 * s, y1 * s))
        self.add_quad(b00, b01, t01, t00, (z0 * s, y0 * s), (z1 * s, y0 * s), (tz1 * s, y1 * s), (tz0 * s, y1 * s))
        self.add_quad(t01, t11, t10, t00, (tx0 * s, tz1 * s), (tx1 * s, tz1 * s), (tx1 * s, tz0 * s), (tx0 * s, tz0 * s))
        self.add_quad(b00, b10, b11, b01, (x0 * s, z0 * s), (x1 * s, z0 * s), (x1 * s, z1 * s), (x0 * s, z1 * s))

    def add_cylinder_y(self, cx, y0, y1, cz, r_bot, r_top, segs=12):
        for i in range(segs):
            a0 = 2.0 * math.pi * i / segs
            a1 = 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            p00 = (cx + r_bot * c0, y0, cz + r_bot * s0)
            p10 = (cx + r_bot * c1, y0, cz + r_bot * s1)
            p11 = (cx + r_top * c1, y1, cz + r_top * s1)
            p01 = (cx + r_top * c0, y1, cz + r_top * s0)
            n0 = (c0, 0.0, s0)
            n1 = (c1, 0.0, s1)
            u0, u1 = i / float(segs), (i + 1) / float(segs)
            self.add_tri(p00, p11, p10, (u0, 0), (u1, 1), (u1, 0), n0, n1, n1)
            self.add_tri(p00, p01, p11, (u0, 0), (u0, 1), (u1, 1), n0, n0, n1)
            # caps
            self.add_tri((cx, y1, cz), p01, p11, (0.5, 0.5), (u0, 1), (u1, 1), (0, 1, 0), (0, 1, 0), (0, 1, 0))
            self.add_tri((cx, y0, cz), p10, p00, (0.5, 0.5), (u1, 0), (u0, 0), (0, -1, 0), (0, -1, 0), (0, -1, 0))

    def add_cylinder_x(self, cx, cy, cz, width, r, segs=18):
        # Wheel cylinder along X axis
        x0, x1 = cx - width * 0.5, cx + width * 0.5
        for i in range(segs):
            a0 = 2.0 * math.pi * i / segs
            a1 = 2.0 * math.pi * (i + 1) / segs
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            p00 = (x0, cy + r * c0, cz + r * s0)
            p01 = (x0, cy + r * c1, cz + r * s1)
            p11 = (x1, cy + r * c1, cz + r * s1)
            p10 = (x1, cy + r * c0, cz + r * s0)
            n0 = (0.0, c0, s0)
            n1 = (0.0, c1, s1)
            self.add_tri(p00, p10, p11, (0, 0), (1, 0), (1, 1), n0, n0, n1)
            self.add_tri(p00, p11, p01, (0, 0), (1, 1), (0, 1), n0, n1, n1)
            # side caps
            self.add_tri((x1, cy, cz), p10, p11, (0.5, 0.5), (0, 0), (1, 0), (1, 0, 0), (1, 0, 0), (1, 0, 0))
            self.add_tri((x0, cy, cz), p01, p00, (0.5, 0.5), (1, 0), (0, 0), (-1, 0, 0), (-1, 0, 0), (-1, 0, 0))

    def add_sphere(self, cx, cy, cz, r, rings=8, segs=12):
        for j in range(rings):
            t0 = math.pi * j / rings
            t1 = math.pi * (j + 1) / rings
            for i in range(segs):
                p0 = 2 * math.pi * i / segs
                p1 = 2 * math.pi * (i + 1) / segs

                def pt(t, p):
                    nx = math.sin(t) * math.cos(p)
                    ny = math.cos(t)
                    nz = math.sin(t) * math.sin(p)
                    return (cx + r * nx, cy + r * ny, cz + r * nz), (nx, ny, nz)

                v00, n00 = pt(t0, p0)
                v10, n10 = pt(t1, p0)
                v11, n11 = pt(t1, p1)
                v01, n01 = pt(t0, p1)
                if j > 0:
                    self.add_tri(v00, v11, v01, (0, 0), (1, 1), (1, 0), n00, n11, n01)
                if j < rings - 1:
                    self.add_tri(v00, v10, v11, (0, 0), (0, 1), (1, 1), n00, n10, n11)


class GLBBuilder:
    def __init__(self, name):
        self.name = name
        self.materials = []
        self.images = []  # list of bytes (PNG)
        self.buckets = {}

    def add_image(self, png_bytes):
        idx = len(self.images)
        self.images.append(png_bytes)
        return idx

    def add_material(self, name, color=(1, 1, 1, 1), roughness=0.7, metalness=0.0, tex_idx=None, emissive=None, double_sided=False):
        idx = len(self.materials)
        pbr = {
            "baseColorFactor": list(color),
            "roughnessFactor": float(roughness),
            "metallicFactor": float(metalness),
        }
        if tex_idx is not None:
            pbr["baseColorTexture"] = {"index": tex_idx}
        mat = {"name": name, "pbrMetallicRoughness": pbr}
        if emissive is not None:
            mat["emissiveFactor"] = list(emissive)
        if double_sided:
            mat["doubleSided"] = True
        self.materials.append(mat)
        self.buckets[idx] = MeshBucket(idx)
        return idx

    def bucket(self, mat_idx):
        return self.buckets[mat_idx]

    def write_glb(self, out_path):
        bin_data = bytearray()
        buffer_views = []
        accessors = []
        gltf_images = []
        gltf_textures = []
        samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

        def push_bytes(b, target=None):
            while len(bin_data) % 4:
                bin_data.append(0)
            off = len(bin_data)
            bin_data.extend(b)
            bv = {"buffer": 0, "byteOffset": off, "byteLength": len(b)}
            if target is not None:
                bv["target"] = target
            bv_idx = len(buffer_views)
            buffer_views.append(bv)
            return bv_idx

        for img_bytes in self.images:
            bv = push_bytes(img_bytes)
            img_idx = len(gltf_images)
            gltf_images.append({"bufferView": bv, "mimeType": "image/png"})
            gltf_textures.append({"sampler": 0, "source": img_idx})

        primitives = []
        total_tris = 0
        for mat_idx, b in self.buckets.items():
            if not b.idx:
                continue
            total_tris += len(b.idx) // 3
            p_bytes = bytearray()
            n_bytes = bytearray()
            u_bytes = bytearray()
            min_p = [1e9, 1e9, 1e9]
            max_p = [-1e9, -1e9, -1e9]
            for p in b.pos:
                for k in range(3):
                    if p[k] < min_p[k]:
                        min_p[k] = p[k]
                    if p[k] > max_p[k]:
                        max_p[k] = p[k]
                p_bytes.extend(struct.pack("<fff", p[0], p[1], p[2]))
            for n in b.nor:
                n_bytes.extend(struct.pack("<fff", n[0], n[1], n[2]))
            for u in b.uv:
                u_bytes.extend(struct.pack("<ff", u[0], u[1]))
            use_u32 = len(b.pos) > 65535
            i_bytes = bytearray()
            fmt = "<I" if use_u32 else "<H"
            for ix in b.idx:
                i_bytes.extend(struct.pack(fmt, ix))

            bv_p = push_bytes(p_bytes, 34962)
            bv_n = push_bytes(n_bytes, 34962)
            bv_u = push_bytes(u_bytes, 34962)
            bv_i = push_bytes(i_bytes, 34963)

            acc_p = len(accessors)
            accessors.append({
                "bufferView": bv_p, "componentType": 5126, "count": len(b.pos),
                "type": "VEC3", "min": min_p, "max": max_p,
            })
            acc_n = len(accessors)
            accessors.append({
                "bufferView": bv_n, "componentType": 5126, "count": len(b.nor), "type": "VEC3",
            })
            acc_u = len(accessors)
            accessors.append({
                "bufferView": bv_u, "componentType": 5126, "count": len(b.uv), "type": "VEC2",
            })
            acc_i = len(accessors)
            accessors.append({
                "bufferView": bv_i, "componentType": 5125 if use_u32 else 5123,
                "count": len(b.idx), "type": "SCALAR",
            })
            primitives.append({
                "attributes": {"POSITION": acc_p, "NORMAL": acc_n, "TEXCOORD_0": acc_u},
                "indices": acc_i,
                "material": mat_idx,
            })

        while len(bin_data) % 4:
            bin_data.append(0)

        gltf = {
            "asset": {"version": "2.0", "generator": "yanhu-world procedural PBR builder"},
            "scene": 0,
            "scenes": [{"name": self.name, "nodes": [0]}],
            "nodes": [{"name": self.name, "mesh": 0}],
            "meshes": [{"name": self.name, "primitives": primitives}],
            "materials": self.materials,
            "accessors": accessors,
            "bufferViews": buffer_views,
            "buffers": [{"byteLength": len(bin_data)}],
        }
        if gltf_images:
            gltf["samplers"] = samplers
            gltf["images"] = gltf_images
            gltf["textures"] = gltf_textures

        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        with open(out_path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, total_len))
            f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
            f.write(json_bytes)
            f.write(struct.pack("<II", len(bin_data), 0x004E4942))
            f.write(bin_data)
        return total_tris, total_len


# ---------------------------------------------------------------------------
# 1. Yuncheng Gulou (lm_gulou_yuncheng_pbr.glb) — 14.0 x 14.0 x 24.0 m
# ---------------------------------------------------------------------------
def build_gulou(out_path):
    g = GLBBuilder("lm_gulou_yuncheng_pbr")
    t_brick = g.add_image(make_grey_brick_png())
    t_tile = g.add_image(make_tile_png(base_rgb=(112, 114, 112)))
    t_tile_g = g.add_image(make_tile_png(base_rgb=(54, 128, 114)))
    t_lat = g.add_image(make_lattice_png())
    t_dg = g.add_image(make_dougong_png())

    m_brick = g.add_material("brick_city_wall", (1, 1, 1, 1), 0.88, 0.02, t_brick)
    m_stone = g.add_material("stone_plinth", (0.72, 0.70, 0.66, 1), 0.86, 0.02)
    m_plaque = g.add_material("plaque_stone", (0.76, 0.72, 0.64, 1), 0.75, 0.04)
    m_wood = g.add_material("wood_column", (0.56, 0.17, 0.11, 1), 0.56, 0.04)
    m_lat = g.add_material("wood_lattice", (1, 1, 1, 1), 0.65, 0.04, t_lat)
    m_dg = g.add_material("dougong_eave", (1, 1, 1, 1), 0.72, 0.04, t_dg)
    m_tile = g.add_material("tile_top", (1, 1, 1, 1), 0.74, 0.05, t_tile, double_sided=True)
    m_tile_g = g.add_material("jianbian_green", (1, 1, 1, 1), 0.34, 0.08, t_tile_g, double_sided=True)
    m_ridge = g.add_material("ridge_glazed", (0.24, 0.48, 0.44, 1), 0.32, 0.08)
    m_soff = g.add_material("soffit_wood", (0.30, 0.19, 0.14, 1), 0.88, 0.02, double_sided=True)
    m_shan = g.add_material("shanhua_gable", (0.48, 0.24, 0.16, 1), 0.72, 0.03, double_sided=True)
    m_gold = g.add_material("gold_finial", (0.82, 0.66, 0.28, 1), 0.28, 0.75)
    m_iron = g.add_material("iron_spire", (0.18, 0.19, 0.21, 1), 0.46, 0.68)

    B = g.bucket(m_brick)
    S = g.bucket(m_stone)
    W = g.bucket(m_wood)
    L = g.bucket(m_lat)
    D = g.bucket(m_dg)
    T = g.bucket(m_tile)
    TG = g.bucket(m_tile_g)
    R = g.bucket(m_ridge)
    SF = g.bucket(m_soff)
    SH = g.bucket(m_shan)
    GD = g.bucket(m_gold)
    IR = g.bucket(m_iron)
    PQ = g.bucket(m_plaque)

    # --- 城台 (14.0 m square, 6.0 m high, 3.8 m cross vault) ---
    base, baseH, arch, spring, batter = 14.0, 6.0, 3.8, 2.5, 0.25
    q = (base - arch) * 0.5  # 5.1 m per corner pier
    half = base * 0.5
    ah = arch * 0.5
    for sx in (-1, 1):
        for sz in (-1, 1):
            x0, x1 = (ah, half) if sx > 0 else (-half, -ah)
            z0, z1 = (ah, half) if sz > 0 else (-half, -ah)
            tx0, tx1 = (ah, half - batter) if sx > 0 else (-half + batter, -ah)
            tz0, tz1 = (ah, half - batter) if sz > 0 else (-half + batter, -ah)
            B.add_tapered_box(x0, x1, z0, z1, 0.0, baseH, tx0, tx1, tz0, tz1, uv_scale=0.38)

    # Archway spandrels (4 arms) + vaulted soffit ribs + central crown cap
    crown = spring + ah  # 4.4 m
    B.add_box(0, (crown + baseH) * 0.5, 0, arch + 0.1, baseH - crown, arch + 0.1, 0.38)
    arch_segs = 10
    for rot_k in range(4):
        ca = math.cos(rot_k * math.pi * 0.5)
        sa = math.sin(rot_k * math.pi * 0.5)

        def rxz(x, z):
            return (x * ca + z * sa, -x * sa + z * ca)

        z_in = ah
        z_out = half - batter * 0.65
        for i in range(arch_segs):
            a0 = math.pi * i / arch_segs
            a1 = math.pi * (i + 1) / arch_segs
            lx0, ly0 = ah * math.cos(a0), spring + ah * math.sin(a0)
            lx1, ly1 = ah * math.cos(a1), spring + ah * math.sin(a1)
            # vault underside quad
            p0 = (*rxz(lx0, z_in), ly0)
            p1 = (*rxz(lx1, z_in), ly1)
            p2 = (*rxz(lx1, z_out), ly1)
            p3 = (*rxz(lx0, z_out), ly0)
            B.add_quad((p0[0], p0[2], p0[1]), (p3[0], p3[2], p3[1]), (p2[0], p2[2], p2[1]), (p1[0], p1[2], p1[1]))
            # outer spandrel face
            o0 = (*rxz(lx0, z_out), ly0)
            o1 = (*rxz(lx1, z_out), ly1)
            t0 = (*rxz(lx0, z_out), baseH)
            t1 = (*rxz(lx1, z_out), baseH)
            B.add_quad((o0[0], o0[2], o0[1]), (o1[0], o1[2], o1[1]), (t1[0], t1[2], t1[1]), (t0[0], t0[2], t0[1]))
        # top slab above arch arm
        for (px, pz, sx, sz) in [(0, (z_in + z_out) * 0.5, arch, z_out - z_in)]:
            cx, cz = rxz(px, pz)
            w_x, w_z = (sx, sz) if (rot_k % 2 == 0) else (sz, sx)
            B.add_box(cx, (crown + baseH) * 0.5, cz, w_x, baseH - crown, w_z, 0.38)
        # stone plaque above arch
        px, pz = rxz(0, half - batter * 0.55 + 0.08)
        if rot_k % 2 == 0:
            PQ.add_box(px, crown + 0.85, pz, 2.2, 0.85, 0.14, 1.0)
        else:
            PQ.add_box(px, crown + 0.85, pz, 0.14, 0.85, 2.2, 1.0)

    # Top paving + parapet (宇墙) + crenellations (垛口)
    top_half = half - batter
    S.add_box(0, baseH + 0.05, 0, top_half * 2 - 0.8, 0.10, top_half * 2 - 0.8, 0.5)
    par_h, par_t = 0.90, 0.48
    B.add_box(0, baseH + par_h * 0.5, top_half - par_t * 0.5, top_half * 2, par_h, par_t, 0.45)
    B.add_box(0, baseH + par_h * 0.5, -top_half + par_t * 0.5, top_half * 2, par_h, par_t, 0.45)
    B.add_box(top_half - par_t * 0.5, baseH + par_h * 0.5, 0, par_t, par_h, top_half * 2 - 2 * par_t, 0.45)
    B.add_box(-top_half + par_t * 0.5, baseH + par_h * 0.5, 0, par_t, par_h, top_half * 2 - 2 * par_t, 0.45)
    n_cren = 6
    for i in range(n_cren):
        t = -top_half + 0.6 + (i + 0.5) * (top_half * 2 - 1.2) / n_cren
        B.add_box(t, baseH + par_h + 0.25, top_half - par_t * 0.5, 1.0, 0.50, par_t, 0.5)
        B.add_box(t, baseH + par_h + 0.25, -top_half + par_t * 0.5, 1.0, 0.50, par_t, 0.5)
        B.add_box(top_half - par_t * 0.5, baseH + par_h + 0.25, t, par_t, 0.50, 1.0, 0.5)
        B.add_box(-top_half + par_t * 0.5, baseH + par_h + 0.25, t, par_t, 0.50, 1.0, 0.5)

    def add_ring(bucket, r_half, h, thick, y0, uv_scale=0.5, v_norm=True):
        vn = (y0, y0 + h) if v_norm else None
        bucket.add_box(0, y0 + h * 0.5, r_half - thick * 0.5, r_half * 2, h, thick, uv_scale, vn)
        bucket.add_box(0, y0 + h * 0.5, -r_half + thick * 0.5, r_half * 2, h, thick, uv_scale, vn)
        bucket.add_box(r_half - thick * 0.5, y0 + h * 0.5, 0, thick, h, r_half * 2 - 2 * thick, uv_scale, vn)
        bucket.add_box(-r_half + thick * 0.5, y0 + h * 0.5, 0, thick, h, r_half * 2 - 2 * thick, uv_scale, vn)

    def add_eave_tier(outer, inner, y0, rise, lift):
        # 4 concave curved roof sides: 0..0.22 glazed green border, 0.22..1.0 grey tiles
        sides = [(0, 1), (1, 0), (0, -1), (-1, 0)]
        seg_a, seg_t = 12, 6
        for (dx, dz) in sides:
            px, pz = -dz, dx

            def ept(s, t):
                h = outer + (inner - outer) * t
                a = s * h
                c = (abs(s) ** 4) * (1.0 - t)
                fling = lift * 0.65 * c
                x = dx * (h + fling) + px * a * (1.0 + fling / h)
                z = dz * (h + fling) + pz * a * (1.0 + fling / h)
                y = y0 + rise * (t ** 1.65) + lift * c
                return (x, y, z)

            for j in range(seg_t):
                t0 = j / float(seg_t)
                t1 = (j + 1) / float(seg_t)
                bk = TG if j == 0 else T
                for i in range(seg_a):
                    s0 = -1.0 + 2.0 * i / seg_a
                    s1 = -1.0 + 2.0 * (i + 1) / seg_a
                    p00 = ept(s0, t0)
                    p10 = ept(s1, t0)
                    p11 = ept(s1, t1)
                    p01 = ept(s0, t1)
                    bk.add_quad(p00, p01, p11, p10, (s0 * 2.5, t0 * 2.5), (s0 * 2.5, t1 * 2.5), (s1 * 2.5, t1 * 2.5), (s1 * 2.5, t0 * 2.5))
                    # soffit underside dropped by 0.25m
                    d = 0.25
                    SF.add_quad(
                        (p00[0], p00[1] - d, p00[2]), (p10[0], p10[1] - d, p10[2]),
                        (p11[0], p11[1] - d, p11[2]), (p01[0], p01[1] - d, p01[2]),
                    )
        # 4 curved hip ridges
        for sx in (-1, 1):
            for sz in (-1, 1):
                for j in range(6):
                    t0, t1 = j / 6.0, (j + 1) / 6.0
                    h0, h1 = outer + (inner - outer) * t0, outer + (inner - outer) * t1
                    fl0, fl1 = lift * 0.65 * (1 - t0), lift * 0.65 * (1 - t1)
                    cx = sx * ((h0 + fl0) * (1 + fl0 / h0) + (h1 + fl1) * (1 + fl1 / h1)) * 0.5
                    cz = sz * ((h0 + fl0) * (1 + fl0 / h0) + (h1 + fl1) * (1 + fl1 / h1)) * 0.5
                    cy = y0 + rise * (((t0 + t1) * 0.5) ** 1.65) + lift * (1 - (t0 + t1) * 0.5) + 0.14
                    R.add_box(cx, cy, cz, 0.22, 0.24, 0.22)

    # --- 一层 (Y = 6.0 .. 11.45 m) ---
    S.add_box(0, baseH + 0.18, 0, 9.4, 0.36, 9.4, 0.5)
    y1 = baseH + 0.36
    col_h1, col_half1 = 3.15, 4.35
    for i in range(5):
        t = -col_half1 + 2 * col_half1 * i / 4.0
        for sgn in (-1, 1):
            W.add_cylinder_y(t, y1, y1 + col_h1, sgn * col_half1, 0.20, 0.18, 10)
            if 0 < i < 4:
                W.add_cylinder_y(sgn * col_half1, y1, y1 + col_h1, t, 0.20, 0.18, 10)
    add_ring(L, 3.25, col_h1, 0.32, y1, uv_scale=0.55)
    add_ring(D, col_half1 + 0.18, 0.68, 0.42, y1 + col_h1, uv_scale=0.65)
    ey1 = y1 + col_h1 + 0.68
    add_eave_tier(5.75, 3.35, ey1, 1.35, 0.72)

    # --- 平座 + 二层 (Y = 11.54 .. 16.55 m) ---
    y_pz = ey1 + 1.35
    W.add_box(0, y_pz, 0, 7.1, 0.24, 7.1, 0.5)
    add_ring(W, 3.55, 0.10, 0.10, y_pz + 0.78, 0.5, False)
    add_ring(W, 3.55, 0.08, 0.08, y_pz + 0.24, 0.5, False)
    for i in range(9):
        t = -3.45 + 6.9 * i / 8.0
        for sgn in (-1, 1):
            W.add_box(t, y_pz + 0.44, sgn * 3.50, 0.07, 0.76, 0.07)
            if 0 < i < 8:
                W.add_box(sgn * 3.50, y_pz + 0.44, t, 0.07, 0.76, 0.07)
    y2 = y_pz + 0.12
    col_h2, col_half2 = 2.65, 3.35
    for sx in (-1, 1):
        for sz in (-1, 1):
            W.add_cylinder_y(sx * col_half2, y2, y2 + col_h2, sz * col_half2, 0.17, 0.16, 10)
            W.add_cylinder_y(sx * 1.15, y2, y2 + col_h2, sz * col_half2, 0.16, 0.15, 10)
            W.add_cylinder_y(sx * col_half2, y2, y2 + col_h2, sz * 1.15, 0.16, 0.15, 10)
    add_ring(L, 2.70, col_h2, 0.28, y2, uv_scale=0.6)
    add_ring(D, col_half2 + 0.16, 0.60, 0.38, y2 + col_h2, uv_scale=0.7)
    ey2 = y2 + col_h2 + 0.60
    add_eave_tier(4.75, 2.65, ey2, 1.10, 0.62)

    # --- 三层阁 + 十字歇山顶 + 宝顶铁刹 (to Y = 24.0 m) ---
    y3 = ey2 + 1.10
    col_h3 = 1.05
    add_ring(L, 2.45, col_h3, 0.26, y3, uv_scale=0.65)
    add_ring(D, 2.68, 0.50, 0.34, y3 + col_h3, uv_scale=0.75)
    ey3 = y3 + col_h3 + 0.50
    add_eave_tier(4.35, 2.50, ey3, 1.10, 0.60)

    # Crossing gables (十字歇山顶)
    yk = ey3 + 1.10  # ~18.76 m
    ry = 21.85
    k = 2.50
    R_span = k + 0.32
    for rot_k in (0, 1):
        for side in (-1, 1):
            for j in range(6):
                t0, t1 = j / 6.0, (j + 1) / 6.0
                z0 = side * (k + 0.35) * (1.0 - t0)
                z1 = side * (k + 0.35) * (1.0 - t1)
                yy0 = yk - 0.18 + (ry - yk + 0.18) * (t0 ** 1.35)
                yy1 = yk - 0.18 + (ry - yk + 0.18) * (t1 ** 1.35)
                if rot_k == 0:
                    p00, p10 = (-R_span, yy0, z0), (R_span, yy0, z0)
                    p11, p01 = (R_span, yy1, z1), (-R_span, yy1, z1)
                else:
                    p00, p10 = (z0, yy0, -R_span), (z0, yy0, R_span)
                    p11, p01 = (z1, yy1, R_span), (z1, yy1, -R_span)
                if side > 0:
                    T.add_quad(p00, p10, p11, p01, (0, t0 * 2), (2, t0 * 2), (2, t1 * 2), (0, t1 * 2))
                else:
                    T.add_quad(p10, p00, p01, p11, (2, t0 * 2), (0, t0 * 2), (0, t1 * 2), (2, t1 * 2))
        # Gable triangles (山花)
        for end in (-1, 1):
            ex = end * (R_span - 0.20)
            if rot_k == 0:
                SH.add_tri((ex, yk, -k), (ex, yk, k), (ex, ry - 0.15, 0))
            else:
                SH.add_tri((-k, yk, ex), (k, yk, ex), (0, ry - 0.15, ex))
        # Main roof ridge
        if rot_k == 0:
            R.add_box(0, ry + 0.14, 0, 2 * R_span + 0.35, 0.42, 0.30)
        else:
            R.add_box(0, ry + 0.14, 0, 0.30, 0.42, 2 * R_span + 0.35)

    # Golden finial + iron spire to exact 24.0 m
    fy = ry + 0.35
    GD.add_cylinder_y(0, fy, fy + 0.45, 0, 0.56, 0.38, 12)
    GD.add_sphere(0, fy + 0.72, 0, 0.42, 8, 12)
    IR.add_cylinder_y(0, fy + 1.05, 24.0, 0, 0.08, 0.03, 8)
    IR.add_box(0, 23.45, 0, 0.65, 0.06, 0.06)

    return g.write_glb(out_path)


# ---------------------------------------------------------------------------
# 2. Yuncheng Dayun Pure-Electric Bus (10.50 x 2.50 x 3.15 m, front +Z)
# ---------------------------------------------------------------------------
def build_dayun_bus(out_path):
    g = GLBBuilder("veh_bus_dayun_yuncheng_pbr_clean")
    t_body = g.add_image(make_bus_livery_png())

    m_body = g.add_material("bus_body_livery", (1, 1, 1, 1), 0.34, 0.18, t_body)
    m_roof = g.add_material("bus_roof_white", (0.90, 0.92, 0.94, 1), 0.42, 0.12)
    m_glass = g.add_material("bus_glass_tint", (0.09, 0.13, 0.17, 1), 0.08, 0.15)
    m_trim = g.add_material("bus_dark_trim", (0.12, 0.13, 0.15, 1), 0.58, 0.25)
    m_tire = g.add_material("bus_rubber_tire", (0.10, 0.10, 0.11, 1), 0.88, 0.02)
    m_rim = g.add_material("bus_alloy_rim", (0.72, 0.75, 0.78, 1), 0.28, 0.82)
    m_head = g.add_material("bus_headlight", (0.98, 0.97, 0.90, 1), 0.15, 0.1, emissive=(0.85, 0.82, 0.65))
    m_tail = g.add_material("bus_taillight", (0.85, 0.10, 0.08, 1), 0.20, 0.1, emissive=(0.70, 0.08, 0.05))
    m_led = g.add_material("bus_led_route", (0.98, 0.68, 0.16, 1), 0.25, 0.05, emissive=(0.95, 0.58, 0.10))
    m_plate = g.add_material("bus_nev_plate", (0.22, 0.72, 0.36, 1), 0.38, 0.12)

    B = g.bucket(m_body)
    RF = g.bucket(m_roof)
    GL = g.bucket(m_glass)
    TR = g.bucket(m_trim)
    TI = g.bucket(m_tire)
    RM = g.bucket(m_rim)
    HD = g.bucket(m_head)
    TL = g.bucket(m_tail)
    LD = g.bucket(m_led)
    PL = g.bucket(m_plate)

    # Lower body shell (Y = 0.36 .. 1.38 m)
    B.add_box(0, 0.87, 0, 2.48, 1.02, 10.36, uv_scale=0.18, v_norm=(0.30, 2.90))
    # Upper body crown (Y = 2.48 .. 2.88 m)
    RF.add_box(0, 2.68, 0, 2.44, 0.40, 10.24, uv_scale=0.2)
    # Cabin window core + recessed glass (Y = 1.38 .. 2.48 m)
    TR.add_box(0, 1.93, 0, 2.40, 1.10, 10.14)
    # Side windows (left & right)
    GL.add_box(1.21, 1.93, -0.15, 0.04, 0.98, 9.55)
    GL.add_box(-1.21, 1.93, -0.15, 0.04, 0.98, 9.55)
    # Side window pillars (mullions)
    for z_p in (-4.4, -3.1, -1.8, -0.5, 0.8, 2.1, 3.4, 4.55):
        TR.add_box(1.225, 1.93, z_p, 0.05, 1.04, 0.10)
        TR.add_box(-1.225, 1.93, z_p, 0.05, 1.04, 0.10)
    # Front windshield & rear window
    GL.add_box(0, 1.96, 5.14, 2.26, 1.16, 0.08)
    GL.add_box(0, 1.98, -5.14, 2.18, 0.96, 0.08)
    # Front LED destination header
    LD.add_box(0, 2.58, 5.17, 1.48, 0.22, 0.06)
    # Front/rear bumpers & black grille fascia
    TR.add_box(0, 0.46, 5.21, 2.48, 0.30, 0.12)
    TR.add_box(0, 0.46, -5.21, 2.48, 0.30, 0.12)
    TR.add_box(0, 0.92, 5.19, 1.90, 0.36, 0.06)
    # Headlights & taillights & NEV green plates
    HD.add_box(-0.92, 0.78, 5.21, 0.34, 0.18, 0.08)
    HD.add_box(0.92, 0.78, 5.21, 0.34, 0.18, 0.08)
    TL.add_box(-0.96, 0.96, -5.21, 0.24, 0.42, 0.08)
    TL.add_box(0.96, 0.96, -5.21, 0.24, 0.42, 0.08)
    PL.add_box(0, 0.56, 5.25, 0.48, 0.14, 0.03)
    PL.add_box(0, 0.62, -5.25, 0.48, 0.14, 0.03)

    # Roof AC + battery fairing pod (Y = 2.88 .. 3.15 m)
    RF.add_tapered_box(-0.96, 0.96, -3.6, 3.2, 2.88, 3.15, -0.78, 0.78, -3.2, 2.8, 0.3)
    # Side mirrors
    for sx in (-1, 1):
        TR.add_box(sx * 1.32, 2.02, 4.95, 0.24, 0.05, 0.05)
        TR.add_box(sx * 1.42, 1.88, 4.96, 0.06, 0.34, 0.16)

    # 4 Wheels (radius 0.48 m, resting at Y = 0.0)
    r_w = 0.48
    for wz in (-2.65, 2.85):
        for sx in (-1, 1):
            TI.add_cylinder_x(sx * 1.04, r_w, wz, 0.34, r_w, 18)
            RM.add_cylinder_x(sx * 1.06, r_w, wz, 0.32, r_w * 0.58, 14)

    return g.write_glb(out_path)


# ---------------------------------------------------------------------------
# 3. Yuncheng BYD Qin EV Taxi (4.68 x 1.77 x 1.50 m + roof sign, front +Z)
# ---------------------------------------------------------------------------
def build_qinev_taxi(out_path):
    g = GLBBuilder("veh_taxi_qinev_yuncheng_pbr_clean")
    t_body = g.add_image(make_taxi_livery_png())

    m_body = g.add_material("taxi_body_livery", (1, 1, 1, 1), 0.26, 0.24, t_body)
    m_white = g.add_material("taxi_roof_white", (0.93, 0.95, 0.96, 1), 0.28, 0.20)
    m_glass = g.add_material("taxi_glass_tint", (0.08, 0.12, 0.16, 1), 0.07, 0.18)
    m_trim = g.add_material("taxi_dark_trim", (0.11, 0.12, 0.14, 1), 0.55, 0.30)
    m_chrome = g.add_material("taxi_chrome", (0.84, 0.86, 0.89, 1), 0.18, 0.88)
    m_tire = g.add_material("taxi_rubber_tire", (0.09, 0.09, 0.10, 1), 0.88, 0.02)
    m_rim = g.add_material("taxi_alloy_rim", (0.76, 0.78, 0.82, 1), 0.24, 0.85)
    m_head = g.add_material("taxi_headlight", (0.98, 0.98, 0.92, 1), 0.12, 0.1, emissive=(0.90, 0.88, 0.72))
    m_tail = g.add_material("taxi_taillight", (0.88, 0.10, 0.08, 1), 0.18, 0.1, emissive=(0.78, 0.08, 0.05))
    m_sign = g.add_material("taxi_roof_sign", (1.0, 0.82, 0.18, 1), 0.22, 0.05, emissive=(0.98, 0.76, 0.14))
    m_plate = g.add_material("taxi_nev_plate", (0.22, 0.72, 0.36, 1), 0.38, 0.12)

    B = g.bucket(m_body)
    WH = g.bucket(m_white)
    GL = g.bucket(m_glass)
    TR = g.bucket(m_trim)
    CH = g.bucket(m_chrome)
    TI = g.bucket(m_tire)
    RM = g.bucket(m_rim)
    HD = g.bucket(m_head)
    TL = g.bucket(m_tail)
    SG = g.bucket(m_sign)
    PL = g.bucket(m_plate)

    # Lower body chassis (Y = 0.22 .. 0.92 m, L = 4.64 m, W = 1.76 m)
    B.add_tapered_box(-0.88, 0.88, -2.30, 2.30, 0.22, 0.92, -0.84, 0.84, -2.22, 2.18, uv_scale=0.32)
    # Hood slight slope & trunk deck
    B.add_tapered_box(-0.82, 0.82, 0.82, 2.18, 0.92, 0.98, -0.78, 0.78, 0.82, 2.08, uv_scale=0.32)
    # Greenhouse cabin (Y = 0.92 .. 1.48 m)
    GL.add_tapered_box(-0.78, 0.78, -1.42, 0.96, 0.92, 1.46, -0.64, 0.64, -0.92, 0.42, uv_scale=0.4)
    # Roof cap
    WH.add_tapered_box(-0.65, 0.65, -0.94, 0.44, 1.45, 1.50, -0.60, 0.60, -0.88, 0.38, uv_scale=0.5)
    # B-pillars
    for sx in (-1, 1):
        TR.add_box(sx * 0.72, 1.19, -0.18, 0.05, 0.50, 0.12)
    # Front Dragon-Face grille + chrome bar + headlights
    TR.add_box(0, 0.56, 2.28, 1.16, 0.32, 0.08)
    CH.add_box(0, 0.72, 2.30, 1.38, 0.06, 0.06)
    HD.add_box(-0.66, 0.72, 2.26, 0.34, 0.12, 0.12)
    HD.add_box(0.66, 0.72, 2.26, 0.34, 0.12, 0.12)
    # Full-width BYD Qin rear taillight bar
    TL.add_box(0, 0.82, -2.27, 1.54, 0.11, 0.08)
    # Bumpers & NEV green plates
    TR.add_box(0, 0.30, 2.31, 1.72, 0.16, 0.08)
    TR.add_box(0, 0.30, -2.31, 1.72, 0.16, 0.08)
    PL.add_box(0, 0.42, 2.34, 0.44, 0.12, 0.03)
    PL.add_box(0, 0.56, -2.33, 0.44, 0.12, 0.03)
    # Side mirrors
    for sx in (-1, 1):
        TR.add_box(sx * 0.90, 0.98, 0.58, 0.16, 0.09, 0.12)
    # Roof TAXI lightbox (Y = 1.50 .. 1.66 m)
    TR.add_box(0, 1.52, -0.10, 0.52, 0.04, 0.18)
    SG.add_tapered_box(-0.24, 0.24, -0.18, -0.02, 1.53, 1.66, -0.20, 0.20, -0.16, -0.04, 1.0)

    # 4 Wheels (radius 0.32 m, resting at Y = 0.0)
    r_w = 0.32
    for wz in (-1.34, 1.38):
        for sx in (-1, 1):
            TI.add_cylinder_x(sx * 0.78, r_w, wz, 0.22, r_w, 16)
            RM.add_cylinder_x(sx * 0.79, r_w, wz, 0.21, r_w * 0.62, 12)

    return g.write_glb(out_path)


def main():
    targets = [
        ("lm.gulou", os.path.join(ROOT, "app/public/models/landmarks/lm_gulou_yuncheng_pbr.glb"), build_gulou),
        ("veh.bus_pbr_v1", os.path.join(ROOT, "app/public/models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb"), build_dayun_bus),
        ("veh.taxi_pbr_v1", os.path.join(ROOT, "app/public/models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb"), build_qinev_taxi),
    ]
    for aid, path, fn in targets:
        tris, nbytes = fn(path)
        print(f"[OK] {aid:16s} -> {os.path.relpath(path, ROOT)} ({tris} tris, {nbytes/1024:.1f} KB)")


if __name__ == "__main__":
    main()
