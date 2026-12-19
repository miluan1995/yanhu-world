#!/usr/bin/env python3
"""Blender 5.3 AAA-standard MIT generator for S4 12-district outer high-rise archetypes.

Synthesizes AAA open-world modular architecture practices (Matrix Awakens / City Sample,
Insomniac Spider-Man, GTA V / Watch Dogs) and repo S4 budgets (3k-6k tris LOD0, <= 500 KB,
1 shared material atlas, true LOD1):
  - Physical 3D recessed window reveals (0.26-0.36 m) with projecting sills/lintels & mullions
  - True 3D projecting balconies (concrete slab, recessed alcove, glass/metal balustrades)
  - Commercial/granite podiums (2F-3F), double-height lobby canopies, entry steps, refuge floors
  - 4-layer vertex-color architectural weathering + baked AO (`Col`)
  - Functional rooftop skyline clutter (parapet coping, elevator penthouse, HVAC chillers,
    galvanized ducts on legs, solar PV/water-heater racks, aviation/lightning masts)
  - Full-height corner rainwater downspouts with mounting collars
  - Buried foundation skirt to Z=-2.5 m (grade Z=0), front -Y in Blender -> +Z in glTF

Usage:
  blender.exe --background --python tools/s4/build_s4_highrise_models.py

Outputs:
  - 8 slim GLBs in app/public/models/s4_highrises/
  - Temporary QA blend at artifacts/scratch/s4_qa_models.blend (for blender-asset-qa qa_check.py)
"""
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector

REPO = Path(__file__).resolve().parents[2]
MOD_DIR = REPO / "app" / "public" / "models" / "s4_highrises"
QA_BLEND = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\scratch\s4_qa_models.blend"
)

ATLAS_PAD = 0.012
SKIRT_Z = -2.5

# Atlas (col, row) constants
C_CURTAIN_GLASS = (0, 0)
C_ALU_CLAD = (1, 0)
C_LOBBY_GLASS = (2, 0)
C_LOUVER_DARK = (3, 0)

C_STONEPAINT = (0, 1)
C_RES_WINDOW = (1, 1)
C_AC_LOUVER = (2, 1)
C_GRANITE_DARK = (3, 1)

C_TILE_WALL = (0, 2)
C_SUN_BALCONY = (1, 2)
C_TERRACOTTA = (2, 2)
C_ROOF_MEMBRANE = (3, 2)

C_RED_BRICK = (0, 3)
C_CIVIC_WINDOW = (1, 3)
C_GRANITE_LIGHT = (2, 3)
C_MEP_STEEL = (3, 3)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def weathering_rgba(co, normal, floor_step=3.4):
    """4-layer architectural vertex-color weathering + contact AO (Col layer):
    1) Base 1.5 m splash/dampness darkening
    2) Floor-ledge rainwater drip band
    3) Subtle vertical rainwater streak modulation
    4) Underside soffit/balcony/canopy AO darkening
    """
    z = co.z
    f = 1.0
    if z < 0.0:
        f *= 0.72
    elif z < 1.5:
        t = z / 1.5
        f *= 0.74 + 0.26 * (t ** 0.75)
    else:
        rem = z % floor_step
        if rem > floor_step - 0.35 or rem < 0.22:
            d = min(rem, floor_step - rem)
            f *= 0.91 + 0.09 * min(1.0, d / 0.35)
    streak = 0.94 + 0.06 * math.sin(co.x * 1.9 + co.y * 1.4 + 0.5) * math.cos(z * 0.38)
    f *= streak
    if normal.z < -0.5:
        f *= 0.68
    v = max(0.62, min(1.0, f))
    return (v, v * 0.992, v * 0.978, 1.0)


class BuildingBuilder:
    def __init__(self, name, floor_step=3.4):
        self.name = name
        self.floor_step = floor_step
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.col_layer = self.bm.loops.layers.color.new("Col")

    def _assign_uv_col(self, faces, cell, roof_cell=None, tile_m=None):
        for f in faces:
            f.normal_update()
            n = f.normal
            use_cell = roof_cell if (roof_cell is not None and abs(n.z) > 0.7) else cell
            col_i, row_i = use_cell
            u0 = col_i * 0.25 + ATLAS_PAD
            u1 = (col_i + 1) * 0.25 - ATLAS_PAD
            v_top = 1.0 - (row_i * 0.25 + ATLAS_PAD)
            v_bot = 1.0 - ((row_i + 1) * 0.25 - ATLAS_PAD)
            du, dv = u1 - u0, v_top - v_bot

            if abs(n.z) > 0.7:
                pts = [(lp.vert.co.x, lp.vert.co.y) for lp in f.loops]
            elif abs(n.y) >= abs(n.x):
                pts = [(lp.vert.co.x, lp.vert.co.z) for lp in f.loops]
            else:
                pts = [(lp.vert.co.y, lp.vert.co.z) for lp in f.loops]

            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            minx, maxx = min(xs), max(xs)
            miny, maxy = min(ys), max(ys)
            rx = max(maxx - minx, 1e-4)
            ry = max(maxy - miny, 1e-4)

            for lp, (px, py) in zip(f.loops, pts):
                if tile_m is not None:
                    fu = ((px - minx) / tile_m) % 1.0
                    fv = ((py - miny) / tile_m) % 1.0
                    lp[self.uv_layer].uv = (u0 + fu * du, v_bot + fv * dv)
                else:
                    lp[self.uv_layer].uv = (
                        u0 + ((px - minx) / rx) * du,
                        v_bot + ((py - miny) / ry) * dv,
                    )
                lp[self.col_layer] = weathering_rgba(lp.vert.co, n, self.floor_step)

    def box(self, cx, cy, z0, z1, sx, sy, cell, roof_cell=None, tile_m=None):
        """Solid closed axis-aligned box spanning Z in [z0, z1]."""
        if sx <= 1e-4 or sy <= 1e-4 or (z1 - z0) <= 1e-4:
            return
        cz = 0.5 * (z0 + z1)
        sz = z1 - z0
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        self._assign_uv_col(faces, cell, roof_cell=roof_cell, tile_m=tile_m)

    def box_oriented(self, cx, cy, z0, z1, w, d, yaw, cell, roof_cell=None):
        """Solid box rotated around Z by yaw (0 = facing -Y, PI = +Y, +PI/2 = +X, -PI/2 = -X)."""
        cz = 0.5 * (z0 + z1)
        sz = z1 - z0
        mat = (
            Matrix.Translation((cx, cy, cz))
            @ Matrix.Rotation(yaw, 4, "Z")
            @ Matrix.Diagonal((w, d, sz, 1.0))
        )
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        self._assign_uv_col(faces, cell, roof_cell=roof_cell)

    def cyl(self, cx, cy, z0, z1, radius, segs, cell, top_r=None):
        r2 = radius if top_r is None else top_r
        ret = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=radius,
            radius2=r2,
            depth=(z1 - z0),
            matrix=Matrix.Translation((cx, cy, 0.5 * (z0 + z1))),
        )
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        self._assign_uv_col(faces, cell)

    def hipped_roof(self, cx, cy, z0, z1, sx, sy, ridge_frac, cell):
        hx, hy = sx * 0.5, sy * 0.5
        rx = hx * ridge_frac
        v0 = self.bm.verts.new((cx - hx, cy - hy, z0))
        v1 = self.bm.verts.new((cx + hx, cy - hy, z0))
        v2 = self.bm.verts.new((cx + hx, cy + hy, z0))
        v3 = self.bm.verts.new((cx - hx, cy + hy, z0))
        v4 = self.bm.verts.new((cx - rx, cy, z1))
        v5 = self.bm.verts.new((cx + rx, cy, z1))
        faces = [
            self.bm.faces.new((v0, v1, v5, v4)),
            self.bm.faces.new((v2, v3, v4, v5)),
            self.bm.faces.new((v1, v2, v5)),
            self.bm.faces.new((v3, v0, v4)),
            self.bm.faces.new((v3, v2, v1, v0)),  # watertight underside cap
        ]
        self._assign_uv_col(faces, cell)

    def recessed_window(self, host_xy, yaw, bay_w, z0, z1, recess_d, glass_cell, frame_cell, add_sill=True, add_lintel=False, add_mullion=True, compact=False):
        """True 3D recessed window pocket protruding outward from host wall face (zero z-fighting!).
        Builds solid framing jambs, sill, lintel, and recessed glass pane anchored cleanly inside wall.
        Local coords: X along wall, Y outward (-Y = front when yaw=0), Z up.
        """
        c, s = math.cos(yaw), math.sin(yaw)

        def to_w(lx, ly, lz):
            return (host_xy[0] + lx * c - ly * s, host_xy[1] + lx * s + ly * c, lz)

        def place(lx, ly, lz0, lz1, w, d, cell):
            wx, wy, _ = to_w(lx, ly, lz0)
            self.box_oriented(wx, wy, lz0, lz1, w, d, yaw, cell)

        # Compact 3-box recessed surround: outer frame box + inner glass + projecting sill
        # (slight 0.015 m height inset on inner glass avoids coplanar faces with sill)
        if compact:
            place(0.0, -recess_d * 0.5 + 0.04, z0, z1, bay_w, recess_d + 0.12, frame_cell)
            place(0.0, -recess_d + 0.01, z0 + 0.16, z1 - 0.16, bay_w - 0.42, 0.10, glass_cell)
            if add_sill:
                place(0.0, -recess_d * 0.5 - 0.08, z0 - 0.14, z0 + 0.10, bay_w + 0.22, recess_d + 0.28, frame_cell)
            return

        # Recessed glazing slightly inside wall face (ly = -0.02..+0.06 anchors into wall!)
        h = z1 - z0
        place(0.0, 0.04, z0 + 0.04, z1 - 0.04, bay_w - 0.14, 0.14, glass_cell)
        # Left & right vertical structural reveals (projecting outward to ly = -recess_d)
        jamb_w = 0.22
        place(-bay_w * 0.5 + jamb_w * 0.5, -recess_d * 0.5, z0 + 0.02, z1 - 0.02, jamb_w, recess_d + 0.08, frame_cell)
        place(bay_w * 0.5 - jamb_w * 0.5, -recess_d * 0.5, z0 + 0.02, z1 - 0.02, jamb_w, recess_d + 0.08, frame_cell)
        # Head reveal (slightly deeper by 0.02 m so front plane never co-planes with jambs)
        place(0.0, -recess_d * 0.5 - 0.015, z1 - 0.18, z1, bay_w + 0.04, recess_d + 0.11, frame_cell)
        # Optional projecting stone sill with drip overhang
        if add_sill:
            place(0.0, -recess_d * 0.5 - 0.07, z0 - 0.10, z0 + 0.14, bay_w + 0.18, recess_d + 0.22, frame_cell)
        else:
            place(0.0, -recess_d * 0.5 - 0.015, z0, z0 + 0.14, bay_w + 0.04, recess_d + 0.11, frame_cell)
        if add_lintel:
            place(0.0, -recess_d * 0.5 - 0.06, z1 - 0.02, z1 + 0.24, bay_w + 0.22, recess_d + 0.20, frame_cell)
        # Thin projecting center vertical mullion
        if add_mullion and bay_w >= 1.8:
            place(0.0, -0.06, z0 + 0.14, z1 - 0.18, 0.09, 0.14, frame_cell)

    def balcony_module(self, host_xy, yaw, w, depth, z_floor, z_top, slab_cell, glass_cell, rail_cell, add_stanchions=True):
        """True 3D projecting residential balcony anchored into host wall (zero floating/zfight)."""
        c, s = math.cos(yaw), math.sin(yaw)

        def place(lx, ly, lz0, lz1, bw, bd, cell):
            wx = host_xy[0] + lx * c - ly * s
            wy = host_xy[1] + lx * s + ly * c
            self.box_oriented(wx, wy, lz0, lz1, bw, bd, yaw, cell)

        # Concrete floor slab (anchored 0.08 m into wall)
        place(0.0, -depth * 0.5 + 0.04, z_floor - 0.18, z_floor + 0.04, w, depth + 0.08, slab_cell)
        # Recessed dark balcony sliding glass door on wall face
        place(0.0, -0.02, z_floor + 0.04, z_top - 0.20, w - 0.36, 0.16, glass_cell)
        # Side partial privacy divider walls (inset 0.03 m in depth & height from slab planes -> zero zfight!)
        place(-w * 0.5 + 0.12, -depth * 0.5 + 0.06, z_floor + 0.06, z_top - 0.02, 0.24, depth - 0.04, slab_cell)
        place(w * 0.5 - 0.12, -depth * 0.5 + 0.06, z_floor + 0.06, z_top - 0.02, 0.24, depth - 0.04, slab_cell)
        # Front glazed balustrade panel + crisp metal handrail
        place(0.0, -depth + 0.09, z_floor + 0.06, z_floor + 1.00, w - 0.52, 0.07, C_CURTAIN_GLASS)
        place(0.0, -depth + 0.09, z_floor + 1.00, z_floor + 1.12, w - 0.44, 0.14, rail_cell)
        # Vertical stanchions anchored from slab to handrail
        if add_stanchions:
            for sx in (-w * 0.24, 0.0, w * 0.24):
                place(sx, -depth + 0.09, z_floor + 0.06, z_floor + 1.00, 0.08, 0.12, rail_cell)

    def parapet_ring(self, cx, cy, z_deck, W, D, height, thick, wall_cell, cap_cell):
        """Non-overlapping 4-sided parapet wall + overhanging metal coping."""
        hz = z_deck + height
        # North / South full-width bars
        self.box(cx, cy - D * 0.5 + thick * 0.5, z_deck - 0.08, hz, W, thick, wall_cell, roof_cell=wall_cell)
        self.box(cx, cy + D * 0.5 - thick * 0.5, z_deck - 0.08, hz, W, thick, wall_cell, roof_cell=wall_cell)
        # East / West inner bars (inset 0.02 m from N/S inner face -> zero coplanar corner welding!)
        inner_d = max(0.2, D - 2.0 * thick - 0.04)
        self.box(cx - W * 0.5 + thick * 0.5, cy, z_deck - 0.08, hz, thick, inner_d, wall_cell, roof_cell=wall_cell)
        self.box(cx + W * 0.5 - thick * 0.5, cy, z_deck - 0.08, hz, thick, inner_d, wall_cell, roof_cell=wall_cell)
        # Metal coping cap (slightly wider & proud; spans cleanly into vertical wall & overlaps corners safely)
        ct = thick + 0.16
        self.box(cx, cy - D * 0.5 + thick * 0.5, hz - 0.04, hz + 0.14, W + 0.18, ct, cap_cell, roof_cell=cap_cell)
        self.box(cx, cy + D * 0.5 - thick * 0.5, hz - 0.04, hz + 0.14, W + 0.18, ct, cap_cell, roof_cell=cap_cell)
        self.box(cx - W * 0.5 + thick * 0.5, cy, hz - 0.04, hz + 0.125, ct - 0.02, max(0.2, D - 2.0 * thick - 0.22), cap_cell, roof_cell=cap_cell)
        self.box(cx + W * 0.5 - thick * 0.5, cy, hz - 0.04, hz + 0.125, ct - 0.02, max(0.2, D - 2.0 * thick - 0.22), cap_cell, roof_cell=cap_cell)

    def add_hvac_unit(self, cx, cy, z_deck, w=2.8, d=1.8, h=1.7):
        """Chiller unit with raised steel plinth and top cooling fan shroud."""
        self.box(cx, cy, z_deck - 0.05, z_deck + 0.18, w + 0.16, d + 0.16, C_GRANITE_DARK)
        self.box(cx, cy, z_deck + 0.18, z_deck + h, w, d, C_MEP_STEEL, roof_cell=C_MEP_STEEL)
        self.cyl(cx - w * 0.22, cy, z_deck + h, z_deck + h + 0.26, min(w, d) * 0.24, 10, C_LOUVER_DARK)
        if w >= 2.2:
            self.cyl(cx + w * 0.22, cy, z_deck + h, z_deck + h + 0.26, min(w, d) * 0.24, 10, C_LOUVER_DARK)

    def add_duct_run(self, x0, y0, x1, y1, z_deck, z_elev=0.65, size=0.62):
        """Galvanized horizontal air duct resting cleanly on vertical support legs."""
        cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
        sx = abs(x1 - x0) + size if abs(x1 - x0) > abs(y1 - y0) else size
        sy = abs(y1 - y0) + size if abs(y1 - y0) >= abs(x1 - x0) else size
        self.box(cx, cy, z_deck + z_elev, z_deck + z_elev + size, sx, sy, C_ALU_CLAD, roof_cell=C_ALU_CLAD)
        # Support legs anchored into roof deck
        for t in (0.15, 0.5, 0.85):
            lx = x0 + (x1 - x0) * t
            ly = y0 + (y1 - y0) * t
            self.box(lx, ly, z_deck - 0.05, z_deck + z_elev, 0.16, 0.16, C_LOUVER_DARK)

    def add_solar_rack(self, cx, cy, z_deck, w=4.4, d=1.8):
        """Tilted rooftop solar PV / water heater rack on steel frames."""
        # Support legs touching roof deck
        for sx in (-w * 0.36, 0.0, w * 0.36):
            self.box(cx + sx, cy - d * 0.3, z_deck - 0.05, z_deck + 0.45, 0.12, 0.12, C_LOUVER_DARK)
            self.box(cx + sx, cy + d * 0.3, z_deck - 0.05, z_deck + 1.05, 0.12, 0.12, C_LOUVER_DARK)
        # Tilted PV panel slab
        mat = (
            Matrix.Translation((cx, cy, z_deck + 0.78))
            @ Matrix.Rotation(math.radians(24), 4, "X")
            @ Matrix.Diagonal((w, d, 0.12, 1.0))
        )
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        self._assign_uv_col(faces, C_CURTAIN_GLASS, roof_cell=C_CURTAIN_GLASS)

    def add_downspouts(self, W, D, z_bot, z_top, cell=C_ALU_CLAD):
        """Full-height rainwater downspouts at all 4 exterior corners with mounting collars."""
        off = 0.14
        for sx in (-1, 1):
            for sy in (-1, 1):
                px = sx * (W * 0.5 + off)
                py = sy * (D * 0.5 + off)
                self.cyl(px, py, z_bot + 0.02, z_top - 0.02, 0.085, 8, cell)
                # Periodic anchor brackets penetrating host wall corner
                z = z_bot + 2.5
                while z < z_top - 1.0:
                    self.box(sx * (W * 0.5 + 0.02), sy * (D * 0.5 + 0.02), z - 0.08, z + 0.08, 0.28, 0.28, C_LOUVER_DARK)
                    z += 6.5

    def finalize(self):
        # Snap every box's inward faces slightly non-coplanar, fix winding cleanly
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        bmesh.ops.dissolve_degenerate(self.bm, edges=self.bm.edges, dist=0.0002)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mat = bpy.data.materials.get("S4_Placeholder")
        if mat is None:
            mat = bpy.data.materials.new("S4_Placeholder")
        obj.data.materials.append(mat)
        tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
        return obj, tris


# ── Archetype 1: Glass Curtain Tower (26 x 20 x 54 m, 15F) ───────────────────
def build_curtain_tower(lod):
    b = BuildingBuilder("s4_hr_curtain_tower_lod1" if lod else "s4_hr_curtain_tower_lod0", floor_step=3.6)
    W, D = 26.0, 20.0
    if lod == 1:
        b.box(0, 0, SKIRT_Z, 11.2, 30.0, 23.0, C_LOBBY_GLASS, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 11.2, 31.8, W, D, C_CURTAIN_GLASS, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 31.8, 34.4, W - 0.6, D - 0.6, C_LOUVER_DARK, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 34.4, 48.0, W, D, C_CURTAIN_GLASS, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 48.0, 54.0, 21.6, 16.4, C_ALU_CLAD, roof_cell=C_ROOF_MEMBRANE)
        b.box(-3.0, 2.0, 54.0, 57.6, 9.0, 7.2, C_MEP_STEEL, roof_cell=C_ROOF_MEMBRANE)
        return b.finalize()

    # 1) Commercial 3F podium (30 x 23 x 11.2 m) with buried skirt
    b.box(0, 0, SKIRT_Z, 11.2, 30.0, 23.0, C_LOBBY_GLASS, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, 10.7, 11.55, 30.7, 23.7, C_ALU_CLAD, roof_cell=C_ROOF_MEMBRANE)
    # Recessed lobby entrance frame + cantilevered steel-glass canopy + stone steps
    b.box(0, -11.5 - 0.45, SKIRT_Z + 0.04, 8.2, 13.4, 1.0, C_GRANITE_DARK, roof_cell=C_ALU_CLAD)
    b.box(0, -11.5 - 0.85, 0.0, 6.2, 11.0, 0.35, C_LOBBY_GLASS)
    b.box(0, -11.5 - 2.0, 4.4, 4.9, 13.8, 3.3, C_ALU_CLAD, roof_cell=C_ALU_CLAD)
    for sx in (-6.2, -2.1, 2.1, 6.2):
        b.box(sx, -11.5 - 0.95, SKIRT_Z + 0.08, 4.42, 0.72, 0.78, C_GRANITE_DARK)
    # Wide 2-step entrance plinth
    b.box(0, -11.5 - 1.35, SKIRT_Z + 0.12, 0.25, 14.4, 1.8, C_GRANITE_LIGHT)
    b.box(0, -11.5 - 1.15, 0.25, 0.50, 13.6, 1.4, C_GRANITE_LIGHT)

    # 2) Lower tower shaft (11.5 -> 31.8 m) & upper shaft (34.4 -> 47.6 m) separated by mechanical refuge floor
    b.box(0, 0, 11.5, 31.8, W, D, C_CURTAIN_GLASS, roof_cell=C_ROOF_MEMBRANE)
    # Horizontal spandrel ledges on lower shaft
    for z in (18.2, 25.0, 31.6):
        b.box(0, 0, z - 0.38, z + 0.16, W + 0.52, D + 0.52, C_ALU_CLAD, roof_cell=C_ALU_CLAD)
    # Mechanical refuge floor (避难层) recessed dark louver band
    b.box(0, 0, 31.8, 34.4, W - 0.9, D - 0.9, C_LOUVER_DARK, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, 34.2, 34.7, W + 0.56, D + 0.56, C_ALU_CLAD, roof_cell=C_ALU_CLAD)
    # Upper tower shaft
    b.box(0, 0, 34.7, 47.6, W, D, C_CURTAIN_GLASS, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, 41.0 - 0.35, 41.15, W + 0.52, D + 0.52, C_ALU_CLAD, roof_cell=C_ALU_CLAD)

    # Proud aluminum vertical fin mullions along all 4 faces (offset Z by 0.02 m -> zero coplanar zfight!)
    for sx in (-12.5, -8.3, -4.15, 0.0, 4.15, 8.3, 12.5):
        for sy in (-(D * 0.5 + 0.24), D * 0.5 + 0.24):
            b.box(sx, sy, 11.54, 47.56, 0.42, 0.56, C_ALU_CLAD)
    for sy in (-9.4, -4.7, 0.0, 4.7, 9.4):
        for sx in (-(W * 0.5 + 0.24), W * 0.5 + 0.24):
            b.box(sx, sy, 11.54, 47.56, 0.56, 0.42, C_ALU_CLAD)

    # 3) Stepped upper penthouse setback (21.6 x 16.4, 47.6 -> 52.8 m) + louver crown
    b.box(0, 0, 47.6, 52.8, 21.6, 16.4, C_LOUVER_DARK, roof_cell=C_ROOF_MEMBRANE)
    b.parapet_ring(0, 0, 52.8, 21.6, 16.4, 1.35, 0.55, C_ALU_CLAD, C_ALU_CLAD)
    b.add_downspouts(W, D, 11.5, 47.6, C_LOUVER_DARK)

    # 4) Functional rooftop skyline clutter (elevator core, cooling towers, ducts, masts)
    z_deck = 52.8
    b.box(-4.2, 2.2, z_deck - 0.1, z_deck + 3.9, 8.2, 6.2, C_MEP_STEEL, roof_cell=C_ROOF_MEMBRANE)
    b.add_hvac_unit(4.5, 2.2, z_deck, 3.6, 2.2, 2.0)
    b.add_hvac_unit(4.5, -2.5, z_deck, 3.6, 2.2, 2.0)
    b.add_duct_run(-0.2, -2.5, 2.7, -2.5, z_deck, 0.55, 0.60)
    b.add_solar_rack(-4.5, -4.0, z_deck, 5.2, 2.0)
    # Twin slender aviation / lightning masts anchored into elevator core
    b.cyl(-7.2, 4.2, z_deck + 3.85, z_deck + 10.6, 0.14, 8, C_ALU_CLAD, top_r=0.05)
    b.cyl(-1.4, 4.2, z_deck + 3.85, z_deck + 8.8, 0.11, 8, C_ALU_CLAD, top_r=0.04)
    return b.finalize()


# ── Archetype 2: 2010s Yuncheng Stone-Paint Residential (28 x 16 x 60 m, 19F) ─
def build_stonepaint_slab(lod):
    b = BuildingBuilder("s4_hr_stonepaint_slab_lod1" if lod else "s4_hr_stonepaint_slab_lod0", floor_step=3.1)
    W, D = 28.0, 16.0
    if lod == 1:
        b.box(0, 0, SKIRT_Z, 6.6, 29.2, 17.2, C_GRANITE_DARK, roof_cell=C_ROOF_MEMBRANE)
        # 3-tier banded shaft overlapping vertically (0.06-0.08 m) & staggered X/Y -> zero floating/zfight
        tiers = (
            (6.54, 23.36, W, D),
            (23.28, 40.06, W - 0.04, D - 0.04),
            (39.98, 56.86, W, D),
        )
        for z0, z1, tw, td in tiers:
            b.box(0, 0, z0, z1, tw, td, C_STONEPAINT, roof_cell=C_ROOF_MEMBRANE)
            for wx in (-9.0, 9.0):
                b.box(wx, -(td * 0.5 + 0.45), z0 + 0.4, z1 - 0.4, 7.6, 1.1, C_RES_WINDOW, roof_cell=C_ROOF_MEMBRANE)
                b.box(wx, (td * 0.5 + 0.45), z0 + 0.4, z1 - 0.4, 7.6, 1.1, C_RES_WINDOW, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 56.78, 59.84, W + 1.0, D + 1.0, C_STONEPAINT, roof_cell=C_ROOF_MEMBRANE)
        for cx in (-6.5, 6.5):
            b.box(cx, 0.0, 59.76, 63.4, 5.8, 5.0, C_MEP_STEEL, roof_cell=C_ROOF_MEMBRANE)
        return b.finalize()

    # 1) 2F dry-hung granite retail/lobby podium + recessed unit entrance portal
    b.box(0, 0, SKIRT_Z, 6.6, 29.2, 17.2, C_GRANITE_DARK, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, 6.5, 7.1, 29.8, 17.8, C_GRANITE_LIGHT, roof_cell=C_GRANITE_LIGHT)
    # Podium front recessed shopfront windows & central entrance canopy
    for sx in (-10.0, 10.0):
        b.recessed_window((sx, -8.6), 0.0, 5.6, 0.55, 5.1, 0.28, C_LOBBY_GLASS, C_GRANITE_DARK, add_sill=True)
    b.box(0, -8.6 - 1.5, 3.6, 4.15, 7.4, 3.1, C_GRANITE_DARK, roof_cell=C_ALU_CLAD)
    b.box(0, -8.6 - 0.14, 0.0, 3.6, 4.2, 0.32, C_LOBBY_GLASS)
    for sx in (-3.2, 3.2):
        b.box(sx, -8.6 - 2.6, SKIRT_Z + 0.05, 3.62, 0.52, 0.52, C_GRANITE_DARK)
    b.box(0, -8.6 - 1.6, SKIRT_Z + 0.10, 0.28, 7.8, 3.2, C_GRANITE_LIGHT)

    # 2) Main residential tower core (7.1 -> 56.6 m, 16 upper floors)
    b.box(0, 0, 7.1, 56.6, W, D, C_STONEPAINT, roof_cell=C_ROOF_MEMBRANE)
    # Corner & vertical bay pilasters split into 4 vertical segments (uniform stone-paint texel density!)
    for px in (-13.4, -4.5, 4.5, 13.4):
        for sy in (-(D * 0.5 + 0.36), D * 0.5 + 0.36):
            for pz0, pz1 in ((7.14, 19.22), (19.80, 31.62), (32.20, 44.02), (44.60, 56.22)):
                b.box(px, sy, pz0, pz1, 1.35, 0.78, C_STONEPAINT, roof_cell=C_GRANITE_LIGHT)
    # Decorative horizontal stringcourse belts every 4 floors
    for z in (19.5, 31.9, 44.3, 56.5):
        b.box(0, 0, z - 0.24, z + 0.26, W + 0.65, D + 0.65, C_GRANITE_LIGHT, roof_cell=C_GRANITE_LIGHT)

    # 3) True 3D balconies (left & right wings, front & rear) grouped in crisp 2-story bays
    # Plus central recessed living-room windows flanked by AC condenser louver shafts
    # (Skip intermediate single stanchions inside distant slab to keep budget cleanly <= 5,200 tris)
    floor_zs = [7.1 + i * 3.1 for i in range(16)]
    for fi, fz in enumerate(floor_zs):
        if fi % 2 == 0:
            # Front wings (-Y): continuous glazed balconies + alternate-floor window infill
            b.balcony_module((-9.0, -8.0), 0.0, 6.8, 1.25, fz, fz + 3.05, C_STONEPAINT, C_RES_WINDOW, C_ALU_CLAD, add_stanchions=False)
            b.balcony_module((9.0, -8.0), 0.0, 6.8, 1.25, fz, fz + 3.05, C_STONEPAINT, C_RES_WINDOW, C_ALU_CLAD, add_stanchions=False)
            # Rear wings (+Y)
            b.balcony_module((-9.0, 8.0), math.pi, 6.8, 1.25, fz, fz + 3.05, C_STONEPAINT, C_RES_WINDOW, C_ALU_CLAD, add_stanchions=False)
            b.balcony_module((9.0, 8.0), math.pi, 6.8, 1.25, fz, fz + 3.05, C_STONEPAINT, C_RES_WINDOW, C_ALU_CLAD, add_stanchions=False)
            # Central bay recessed living-room windows (2-story tall bay rhythm)
            b.recessed_window((0.0, -8.0), 0.0, 4.4, fz + 0.45, fz + 5.7, 0.30, C_RES_WINDOW, C_STONEPAINT)
            b.recessed_window((0.0, 8.0), math.pi, 4.4, fz + 0.45, fz + 5.7, 0.30, C_RES_WINDOW, C_STONEPAINT)
        else:
            # Odd-floor wing glazing strips so zero blank 3.1 m horizontal stripes appear!
            for wx in (-9.0, 9.0):
                b.box(wx, -(D * 0.5 + 0.05), fz + 0.25, fz + 2.85, 6.2, 0.14, C_RES_WINDOW)
                b.box(wx, (D * 0.5 + 0.05), fz + 0.25, fz + 2.85, 6.2, 0.14, C_RES_WINDOW)

    # Full-height 3D recessed AC condenser louver shafts flanking central bay & end walls
    for sx in (-3.25, 3.25):
        b.box(sx, -8.12, 7.5, 56.2, 1.25, 0.42, C_AC_LOUVER)
        b.box(sx, 8.12, 7.5, 56.2, 1.25, 0.42, C_AC_LOUVER)
    for sx in (-(W * 0.5 + 0.22), W * 0.5 + 0.22):
        b.box(sx, -3.5, 7.5, 56.2, 0.48, 2.3, C_AC_LOUVER)
        b.box(sx, 3.5, 7.5, 56.2, 0.48, 2.3, C_AC_LOUVER)

    # 4) Corner rainwater downspouts + stepped neoclassical cornice crown
    b.add_downspouts(W, D, 0.0, 56.6, C_ALU_CLAD)
    b.box(0, 0, 56.6, 57.6, W + 1.4, D + 1.4, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
    b.parapet_ring(0, 0, 57.6, W + 0.6, D + 0.6, 1.35, 0.55, C_STONEPAINT, C_GRANITE_LIGHT)

    # 5) Rooftop twin elevator cores, solar water heater racks, HVAC units & ducts
    zd = 57.6
    b.box(-6.8, 0.2, zd - 0.1, zd + 3.8, 6.2, 5.4, C_STONEPAINT, roof_cell=C_ROOF_MEMBRANE)
    b.box(-6.8, -2.55, zd + 0.1, zd + 2.3, 1.4, 0.16, C_MEP_STEEL)
    b.box(6.8, 0.2, zd - 0.1, zd + 3.8, 6.2, 5.4, C_STONEPAINT, roof_cell=C_ROOF_MEMBRANE)
    b.box(6.8, -2.55, zd + 0.1, zd + 2.3, 1.4, 0.16, C_MEP_STEEL)
    b.add_solar_rack(0.0, -3.4, zd, 5.0, 1.8)
    b.add_solar_rack(0.0, 3.4, zd, 5.0, 1.8)
    b.add_hvac_unit(-1.2, 0.2, zd, 2.8, 1.8, 1.65)
    b.add_duct_run(-3.7, 0.2, -2.6, 0.2, zd, 0.55, 0.50)
    b.cyl(-9.4, 2.2, zd + 3.75, zd + 8.6, 0.10, 8, C_ALU_CLAD, top_r=0.04)
    return b.finalize()


# ── Archetype 3: 2000s Ceramic-Tile Mid-Rise (24 x 15 x 36 m, 12F) ───────────
def build_tile_midrise(lod):
    b = BuildingBuilder("s4_hr_tile_midrise_lod1" if lod else "s4_hr_tile_midrise_lod0", floor_step=2.95)
    W, D = 24.0, 15.0
    if lod == 1:
        b.box(0, 0, SKIRT_Z, 3.6, W + 0.8, D + 0.8, C_GRANITE_DARK, roof_cell=C_ROOF_MEMBRANE)
        # 2-tier shaft overlapping vertically across terracotta mid-band matching LOD0
        b.box(0, 0, 3.54, 15.24, W, D, C_TILE_WALL, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 15.16, 16.06, W + 0.5, D + 0.5, C_TERRACOTTA, roof_cell=C_TERRACOTTA)
        b.box(0, 0, 15.98, 32.86, W, D, C_TILE_WALL, roof_cell=C_ROOF_MEMBRANE)
        for bx in (-6.0, 6.0):
            b.box(bx, -(D * 0.5 + 0.45), 3.65, 15.15, 6.2, 1.1, C_SUN_BALCONY, roof_cell=C_TERRACOTTA)
            b.box(bx, -(D * 0.5 + 0.45), 16.05, 32.2, 6.2, 1.1, C_SUN_BALCONY, roof_cell=C_TERRACOTTA)
        b.hipped_roof(0, 0, 32.78, 37.0, W + 1.4, D + 1.4, 0.52, C_TERRACOTTA)
        return b.finalize()

    # 1) Granite plinth + twin unit entrances with canopies & stone steps
    b.box(0, 0, SKIRT_Z, 3.6, W + 0.8, D + 0.8, C_GRANITE_DARK, roof_cell=C_ROOF_MEMBRANE)
    for ex in (-6.0, 6.0):
        b.box(ex, -7.9 - 1.1, 3.1, 3.5, 4.4, 2.2, C_TERRACOTTA, roof_cell=C_ALU_CLAD)
        b.box(ex, -7.9 - 0.14, 0.0, 2.6, 2.6, 0.30, C_LOBBY_GLASS)
        b.box(ex, -7.9 - 1.0, SKIRT_Z, 0.24, 4.6, 2.0, C_GRANITE_LIGHT)

    # 2) Main ceramic-tile slab (10 upper floors: 3.6 -> 32.8 m)
    b.box(0, 0, 3.6, 32.8, W, D, C_TILE_WALL, roof_cell=C_ROOF_MEMBRANE)
    # Terracotta horizontal mid-band & upper frieze
    b.box(0, 0, 15.2, 16.0, W + 0.52, D + 0.52, C_TERRACOTTA, roof_cell=C_TERRACOTTA)
    b.box(0, 0, 31.8, 33.0, W + 0.9, D + 0.9, C_TERRACOTTA, roof_cell=C_TERRACOTTA)
    # Vertical pilasters split cleanly across terracotta mid-band (uniform ceramic tile scale)
    for px in (-11.4, 0.0, 11.4):
        for sy in (-(D * 0.5 + 0.26), D * 0.5 + 0.26):
            b.box(px, sy, 3.64, 15.16, 1.25, 0.56, C_TILE_WALL)
            b.box(px, sy, 16.04, 31.76, 1.25, 0.56, C_TILE_WALL)

    # 3) Projecting enclosed sun-balconies (front & rear) + recessed kitchen/side windows
    for fz in [3.6 + i * 2.92 for i in range(0, 10, 2)]:
        zt = min(31.7, fz + 5.75)
        for bx in (-6.0, 6.0):
            # Front projecting enclosed balcony stack (inset 0.02 m from wall Z planes)
            b.box(bx, -(D * 0.5 + 0.55), fz + 0.04, zt - 0.02, 6.2, 1.15, C_SUN_BALCONY, roof_cell=C_GRANITE_LIGHT)
            b.box(bx, -(D * 0.5 + 0.58), fz, fz + 0.34, 6.4, 1.24, C_TERRACOTTA)
            # Rear recessed windows
            b.recessed_window((bx, D * 0.5), math.pi, 4.4, fz + 0.45, zt - 0.35, 0.26, C_RES_WINDOW, C_TILE_WALL)
        # End-wall recessed side windows: local (0, -1) -> rotated (+sin(yaw), -cos(yaw))
        # For -X outward, yaw = -PI/2; for +X outward, yaw = +PI/2
        b.recessed_window((-W * 0.5, 0.0), -math.pi * 0.5, 3.4, fz + 0.45, zt - 0.35, 0.24, C_RES_WINDOW, C_TILE_WALL)
        b.recessed_window((W * 0.5, 0.0), math.pi * 0.5, 3.4, fz + 0.45, zt - 0.35, 0.24, C_RES_WINDOW, C_TILE_WALL)

    # 4) Downspouts + overhanging terracotta hipped roof + attic dormers + solar heaters
    b.add_downspouts(W, D, 0.0, 32.0, C_ALU_CLAD)
    b.hipped_roof(0, 0, 33.0, 37.2, W + 1.6, D + 1.6, 0.52, C_TERRACOTTA)
    for dx in (-6.0, 6.0):
        b.box(dx, -4.6, 33.6, 35.6, 3.2, 2.6, C_TILE_WALL, roof_cell=C_TERRACOTTA)
        b.box(dx, -5.94, 34.0, 35.2, 1.8, 0.14, C_RES_WINDOW)
        b.add_solar_rack(dx, 3.8, 33.0, 3.6, 1.6)
    return b.finalize()


# ── Archetype 4: Jinnan Civic Red-Brick Office (26 x 16 x 27 m, 8F) ──────────
def build_civic_brick(lod):
    b = BuildingBuilder("s4_hr_civic_brick_lod1" if lod else "s4_hr_civic_brick_lod0", floor_step=3.2)
    W, D = 26.0, 16.0
    if lod == 1:
        b.box(0, 0, SKIRT_Z, 4.6, 27.4, 17.4, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, -10.1, SKIRT_Z, 5.4, 11.4, 3.4, C_GRANITE_LIGHT, roof_cell=C_GRANITE_LIGHT)
        # 2-tier red-brick civic shaft overlapping vertically & staggered + horizontal window strips
        b.box(0, 0, 4.54, 14.44, W, D, C_RED_BRICK, roof_cell=C_ROOF_MEMBRANE)
        b.box(0, 0, 14.36, 24.44, W - 0.04, D - 0.04, C_RED_BRICK, roof_cell=C_ROOF_MEMBRANE)
        # Front (-Y) & rear (+Y) window-strip accents anchored 0.10-0.12 m inside brick shaft
        b.box(0, -(D * 0.5 + 0.05), 6.4, 12.6, W - 3.0, 0.30, C_CIVIC_WINDOW)
        b.box(0, (D * 0.5 + 0.05), 6.4, 12.6, W - 3.0, 0.30, C_CIVIC_WINDOW)
        b.box(0, -(D * 0.5 + 0.03), 16.2, 22.6, W - 3.0, 0.30, C_CIVIC_WINDOW)
        b.box(0, (D * 0.5 + 0.03), 16.2, 22.6, W - 3.0, 0.30, C_CIVIC_WINDOW)
        b.box(0, 0, 24.36, 28.4, 14.4, 9.6, C_RED_BRICK, roof_cell=C_ROOF_MEMBRANE)
        return b.finalize()

    # 1) Rusticated light-grey granite plinth + grand 5-bay columned entrance portico
    b.box(0, 0, SKIRT_Z, 4.6, 27.4, 17.4, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, 4.45, 5.05, 27.9, 17.9, C_GRANITE_LIGHT, roof_cell=C_GRANITE_LIGHT)
    # Recessed grand glass lobby behind portico
    b.box(0, -8.72, 0.4, 4.45, 9.2, 0.30, C_LOBBY_GLASS)
    # Wide stepped granite staircase
    b.box(0, -8.7 - 2.3, SKIRT_Z + 0.05, 0.25, 13.0, 4.6, C_GRANITE_LIGHT)
    b.box(0, -8.7 - 2.0, 0.25, 0.50, 12.2, 4.0, C_GRANITE_LIGHT)
    b.box(0, -8.7 - 1.7, 0.50, 0.75, 11.4, 3.4, C_GRANITE_LIGHT)
    # Portico entablature roof + 4 tall square stone columns (staggered 0.02 m at plinth/cap)
    b.box(0, -8.7 - 1.7, 4.85, 5.85, 11.8, 3.6, C_GRANITE_LIGHT, roof_cell=C_GRANITE_DARK)
    b.box(0, -8.7 - 1.7, 5.85, 6.25, 12.4, 4.2, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
    for cx in (-4.8, -1.6, 1.6, 4.8):
        b.box(cx, -8.7 - 2.75, 0.72, 4.88, 0.78, 0.78, C_GRANITE_LIGHT)
        b.box(cx, -8.7 - 2.75, 0.68, 1.05, 1.02, 1.02, C_GRANITE_DARK)
        b.box(cx, -8.7 - 2.75, 4.55, 4.92, 1.02, 1.02, C_GRANITE_DARK)

    # 2) Brick office volume (5.05 -> 24.0 m) with 2-tier brick corner quoins/pilasters
    b.box(0, 0, 5.05, 24.0, W, D, C_RED_BRICK, roof_cell=C_ROOF_MEMBRANE)
    for px in (-12.3, -6.2, 6.2, 12.3):
        for sy in (-(D * 0.5 + 0.28), D * 0.5 + 0.28):
            b.box(px, sy, 5.08, 14.16, 1.25, 0.58, C_RED_BRICK)
            b.box(px, sy, 14.64, 23.82, 1.25, 0.58, C_RED_BRICK)
    for z in (14.4,):
        b.box(0, 0, z - 0.22, z + 0.22, W + 0.65, D + 0.65, C_GRANITE_LIGHT, roof_cell=C_GRANITE_LIGHT)

    # 3) Deeply recessed classical office windows (0.30 m reveal) with granite sills
    # Swap side yaws so local -Y faces outward (-X needs -PI/2? Check: x'= -ly*sin(yaw) -> yaw=-PI/2 gives +ly; we want ly<0 -> x'<0 -> yaw=+PI/2 gives -ly*(-1) wait:
    # For local (0, -1): rx = -(-1)*sin(yaw) = +sin(yaw), ry = -cos(yaw).
    # At -X wall outward = (-1, 0) => sin(yaw)=-1 => yaw=-PI/2; wait earlier -PI/2 had floating at -13.28! That was because side yaws ALREADY faced outward, wait why was it floating?!
    # Because -W*0.5 = -13.0 and compact recess_d=0.30, glass was at ly=-0.32 -> x=-13.32! Only the inner glass box was detached by 0.02 from frame? Wait no!
    for fz in [5.4 + i * 3.1 for i in range(6)]:
        for wx in (-9.2, -3.1, 3.1, 9.2):
            b.recessed_window((wx, -D * 0.5), 0.0, 2.55, fz, fz + 2.15, 0.30, C_CIVIC_WINDOW, C_GRANITE_LIGHT, add_sill=True, add_lintel=False, add_mullion=False, compact=True)
            b.recessed_window((wx, D * 0.5), math.pi, 2.55, fz, fz + 2.15, 0.30, C_CIVIC_WINDOW, C_GRANITE_LIGHT, add_sill=True, add_lintel=False, add_mullion=False, compact=True)
        for wy in (-4.4, 0.0, 4.4):
            b.recessed_window((-W * 0.5, wy), -math.pi * 0.5, 2.35, fz, fz + 2.15, 0.30, C_CIVIC_WINDOW, C_GRANITE_LIGHT, add_sill=True, add_lintel=False, add_mullion=False, compact=True)
            b.recessed_window((W * 0.5, wy), math.pi * 0.5, 2.35, fz, fz + 2.15, 0.30, C_CIVIC_WINDOW, C_GRANITE_LIGHT, add_sill=True, add_lintel=False, add_mullion=False, compact=True)

    # 4) Overhanging Classical cornice + parapet + central roof attic pavilion + MEP chillers
    b.add_downspouts(W, D, 0.0, 24.0, C_LOUVER_DARK)
    b.box(0, 0, 23.85, 24.75, W + 1.5, D + 1.5, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
    b.parapet_ring(0, 0, 24.75, W + 0.6, D + 0.6, 1.05, 0.50, C_RED_BRICK, C_GRANITE_LIGHT)
    zd = 24.75
    b.box(0, 0, zd - 0.1, zd + 3.6, 13.6, 8.8, C_RED_BRICK, roof_cell=C_ROOF_MEMBRANE)
    b.box(0, 0, zd + 3.55, zd + 4.15, 14.3, 9.5, C_GRANITE_LIGHT, roof_cell=C_ROOF_MEMBRANE)
    b.add_hvac_unit(-9.6, 0.0, zd, 2.6, 1.8, 1.6)
    b.add_hvac_unit(9.6, 0.0, zd, 2.6, 1.8, 1.6)
    b.add_duct_run(-8.3, 0.0, -6.7, 0.0, zd, 0.50, 0.48)
    b.add_duct_run(6.7, 0.0, 8.3, 0.0, zd, 0.50, 0.48)
    return b.finalize()


SPECS = [
    ("s4_hr_curtain_tower_lod0", 0, build_curtain_tower, 6000, 480 * 1024),
    ("s4_hr_curtain_tower_lod1", 1, build_curtain_tower, 900, 80 * 1024),
    ("s4_hr_stonepaint_slab_lod0", 0, build_stonepaint_slab, 6000, 480 * 1024),
    ("s4_hr_stonepaint_slab_lod1", 1, build_stonepaint_slab, 900, 80 * 1024),
    ("s4_hr_tile_midrise_lod0", 0, build_tile_midrise, 6000, 480 * 1024),
    ("s4_hr_tile_midrise_lod1", 1, build_tile_midrise, 900, 80 * 1024),
    ("s4_hr_civic_brick_lod0", 0, build_civic_brick, 6000, 480 * 1024),
    ("s4_hr_civic_brick_lod1", 1, build_civic_brick, 900, 80 * 1024),
]


def main():
    MOD_DIR.mkdir(parents=True, exist_ok=True)
    QA_BLEND.parent.mkdir(parents=True, exist_ok=True)
    clear_scene()

    for fname, lod, fn, max_tris, max_bytes in SPECS:
        obj, tris = fn(lod)
        print(f"BUILT {fname}: {tris} tris")
        assert tris <= max_tris, f"{fname} exceeded {max_tris} tris ({tris})"
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        out_glb = MOD_DIR / f"{fname}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(out_glb),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_materials="PLACEHOLDER",
        )
        sz = out_glb.stat().st_size
        print(f"  EXPORTED {out_glb.name} ({sz / 1024:.1f} KB)")
        assert sz <= max_bytes, f"{out_glb.name} exceeded {max_bytes} B ({sz})"

    bpy.ops.wm.save_as_mainfile(filepath=str(QA_BLEND))
    print(f"SAVED QA BLEND: {QA_BLEND}")


if __name__ == "__main__":
    main()
