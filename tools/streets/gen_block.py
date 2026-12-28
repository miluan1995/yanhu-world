"""Street-pipeline block geometry (网上运城 streets-wip, ?streets=1). Pure Python, no bpy: blender_build.py turns the
triangle lists into Blender meshes and exports the glTF; run this file alone for a tri / size dry-run.

Input: tools/streets/<BLOCK>.json (footprint ids + OSM centreline), app/public/data/buildings.json (3D-GloBFP / Overture
footprints + heights), app/public/data/facades.json (r12/r13 facade style, shop row, wall colour, shop edges).
Optional tools/streets/muse_<BLOCK>.json (Muse per-building JSON, stage-1 contract) overrides floors / height / colour.

Per building (LOD0, own procedural geometry, no photo pixels):
  walls (material city_wall, r12 facade atlas): height snapped to whole storeys of the style (【估】), shop ground floor
    gH tall, recessed 0.45 m behind 0.6 m corner piers on the road-facing shop edges (se) with soffit + returns;
    high-rises (style 4 or >= 24 m): top two storeys as a darker crown band (【估】 colour from the 豆包 F1 photos).
  roof parts (material city_roof, roofs.js aRoof kinds): flat slab, parapet with coping, string course at the shop line,
    entrance canopies on se edges, balconies (slab + railing) on the long sides of high-rises, lift-machine rooms /
    stair housings / water tanks / solar heaters, grey-tile gables on lane houses and low shophouses (roofs.js rules).
Vertex streams follow build_city.py (city.js converts them): walls uv0 = (bays, storeys) uv1 = (v roof line, seed/997)
uv2 = (style + 16·shop, metres per v); roofs uv0 = metres, uv1 as walls, uv2 = (aRoof kind, u), uv3 = (aRoof v, 0).
Colours: linear RGB floats (COLOR_0). LOD1: plain prisms (walls + flat roof), colour = LOD0 mean albedo.
"""
import json, math, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DATA = os.path.join(ROOT, 'app', 'public', 'data')

def s2l(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def hexc(h): return [int(h[1:3], 16) / 255.0, int(h[3:5], 16) / 255.0, int(h[5:7], 16) / 255.0]   # sRGB 0..1
def lin(c): return [s2l(v) for v in c]
def mul(c, k): return [min(1.0, v * k) for v in c]
def mix(a, b, t): return [a[i] + (b[i] - a[i]) * t for i in range(3)]
def H(i, k):
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - math.floor(x)

# ---- colours (sRGB numbers; 【估】 unless noted) ----
K = {k: hexc(v) for k, v in dict(tile='#5d6163', ridge='#44484a', cap='#b9b6ae', felt='#6f6c68', steel='#c9cccd', tankW='#e4e2dc',
     tube='#2a3540', frame='#a7abad', canopy='#d7d8d6', canopyRed='#9e3a32', slab='#e6e4de', rail='#8f9598',
     crown='#7d5c54').items()}   # crown: median of the dark red-brown top bands of the 红旗街 towers in 豆包 F1/01–02 (local photos; number only) 【估】
TINT = ['#f2eee6', '#e6ded0', '#f4f1ec', '#dcd6cc', '#e9e2d6', '#d7d9da']   # main.js roof slab tint
GH = {0: 4.2, 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0, 7: 5.0}               # main.js shop ground-floor heights 【估】

# ---------------- 2D helpers (x, z) ----------------
def area2(p): return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))
def pip(x, z, p):
    ins, j = False, len(p) - 1
    for i in range(len(p)):
        ax, az = p[i]; bx, bz = p[j]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax: ins = not ins
        j = i
    return ins
def inset(p, t):   # = roofs.js inset (negative t = outward)
    s = 1 if area2(p) >= 0 else -1; n = len(p); out = []
    for i in range(n):
        a, b, c = p[(i + n - 1) % n], p[i], p[(i + 1) % n]
        e1 = (b[0] - a[0], b[1] - a[1]); e2 = (c[0] - b[0], c[1] - b[1]); l1 = math.hypot(*e1) or 1; l2 = math.hypot(*e2) or 1
        n1 = (-e1[1] / l1 * s, e1[0] / l1 * s); n2 = (-e2[1] / l2 * s, e2[0] / l2 * s)
        m = (n1[0] + n2[0], n1[1] + n2[1]); ml = math.hypot(*m) or 1; m = (m[0] / ml, m[1] / ml)
        ch = max(0.35, m[0] * n1[0] + m[1] * n1[1]); out.append((b[0] + m[0] * t / ch, b[1] + m[1] * t / ch))
    return out
def obb(p):   # = roofs.js obb
    best = None; A = abs(area2(p)) / 2
    for i in range(len(p)):
        a, b = p[i], p[(i + 1) % len(p)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.5: continue
        ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        S = [q[0] * ux + q[1] * uz for q in p]; T = [-q[0] * uz + q[1] * ux for q in p]
        ar = (max(S) - min(S)) * (max(T) - min(T))
        if best is None or ar < best['ar']:
            sc, tc = (max(S) + min(S)) / 2, (max(T) + min(T)) / 2
            best = dict(ar=ar, cx=sc * ux - tc * uz, cz=sc * uz + tc * ux, u=(ux, uz), hu=(max(S) - min(S)) / 2, hv=(max(T) - min(T)) / 2)
    if not best: return None
    if best['hu'] < best['hv']:
        ux, uz = best['u']; best['u'] = (-uz, ux); best['hu'], best['hv'] = best['hv'], best['hu']
    best['fill'] = A / (best['ar'] or 1); return best
def earclip(p):   # CCW-or-CW simple polygon → triangles (index triples)
    idx = list(range(len(p))); s = 1 if area2(p) >= 0 else -1; tris = []; guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1; n = len(idx); found = False
        for k in range(n):
            i0, i1, i2 = idx[(k - 1) % n], idx[k], idx[(k + 1) % n]; a, b, c = p[i0], p[i1], p[i2]
            cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if cr * s <= 1e-9: continue
            ok = True
            for j in idx:
                if j in (i0, i1, i2): continue
                q = p[j]
                d1 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); d2 = (c[0] - b[0]) * (q[1] - b[1]) - (c[1] - b[1]) * (q[0] - b[0]); d3 = (a[0] - c[0]) * (q[1] - c[1]) - (a[1] - c[1]) * (q[0] - c[0])
                if d1 * s >= 0 and d2 * s >= 0 and d3 * s >= 0: ok = False; break
            if ok: tris.append((i0, i1, i2)); idx.pop(k); found = True; break
        if not found: break
    if len(idx) == 3: tris.append(tuple(idx))
    elif len(idx) > 3:   # degenerate leftovers: fan
        for k in range(1, len(idx) - 1): tris.append((idx[0], idx[k], idx[k + 1]))
    return tris

# ---------------- triangle accumulator ----------------
class Acc:
    """Non-indexed triangles. Per vertex: P (x,y,z app frame, y up), UV0, C (linear rgb), UV1, UV2, UV3."""
    def __init__(self): self.P, self.UV0, self.C, self.UV1, self.UV2, self.UV3 = [], [], [], [], [], []
    def ntri(self): return len(self.P) // 3
    def tri(self, a, b, c, nint, uvs, col, uv1, uv2s, uv3s):
        e1 = [b[i] - a[i] for i in range(3)]; e2 = [c[i] - a[i] for i in range(3)]
        n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        if math.sqrt(sum(v * v for v in n)) < 1e-9: return
        order = [0, 1, 2] if sum(n[i] * nint[i] for i in range(3)) >= 0 else [0, 2, 1]
        V = [a, b, c]
        for o in order:
            self.P.append(tuple(V[o])); self.UV0.append(tuple(uvs[o])); self.C.append(tuple(col)); self.UV1.append(tuple(uv1))
            self.UV2.append(tuple(uv2s[o])); self.UV3.append(tuple(uv3s[o]))
    def quad(self, q, nint, uvs, col, uv1, uv2s=None, uv3s=None):
        u2 = uv2s or [(0, 0)] * 4; u3 = uv3s or [(0, 0)] * 4
        self.tri(q[0], q[1], q[2], nint, [uvs[0], uvs[1], uvs[2]], col, uv1, [u2[0], u2[1], u2[2]], [u3[0], u3[1], u3[2]])
        self.tri(q[0], q[2], q[3], nint, [uvs[0], uvs[2], uvs[3]], col, uv1, [u2[0], u2[2], u2[3]], [u3[0], u3[2], u3[3]])

# roof-side helpers (roofs.js RoofAcc semantics: uv0 metres, aRoof kind/u/v in uv2/uv3)
def ruv(p, n):
    return (p[0] * -n[2] + p[2] * n[0], p[1]) if abs(n[1]) < 0.5 else (p[0], -p[2])
def rquad(acc, q, n, col, uv1, kind=3, kuv=None):
    kuv = kuv or [(0, 0)] * 4
    acc.quad(q, n, [ruv(p, n) for p in q], col, uv1, [(kind, k[0]) for k in kuv], [(k[1], 0) for k in kuv])
def rtri(acc, a, b, c, n, col, uv1, kind=3):
    acc.tri(a, b, c, n, [ruv(a, n), ruv(b, n), ruv(c, n)], col, uv1, [(kind, 0)] * 3, [(0, 0)] * 3)
def rbox(acc, x, y0, z, w, d, h, u, col, uv1, top=None):   # oriented box, no bottom
    ux, uz = u; vx, vz = -uz, ux; W, D, y1 = w / 2, d / 2, y0 + h
    P = lambda a, b, y: (x + ux * a + vx * b, y, z + uz * a + vz * b)
    cs = [(-W, -D), (W, -D), (W, D), (-W, D)]
    for k in range(4):
        (a0, b0), (a1, b1) = cs[k], cs[(k + 1) % 4]; am, bm = (a0 + a1) / 2, (b0 + b1) / 2; L = math.hypot(am, bm) or 1
        nn = ((ux * am + vx * bm) / L, 0, (uz * am + vz * bm) / L)
        rquad(acc, [P(a0, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b0, y1)], nn, col, uv1)
    rquad(acc, [P(*cs[k], y1) for k in range(4)], (0, 1, 0), top or col, uv1)
def hslab(acc, poly, y, n_up, col, uv1, kind=3):   # horizontal polygon
    for t in earclip(poly):
        rtri(acc, (poly[t[0]][0], y, poly[t[0]][1]), (poly[t[1]][0], y, poly[t[1]][1]), (poly[t[2]][0], y, poly[t[2]][1]), (0, 1 if n_up else -1, 0), col, uv1, kind)

# ---------------- one building ----------------
DET = {'tile_w': 1, 'tile_l': 2, 'stucco': 3, 'steel_c': 4}   # streets.js facade-detail atlas cells (CC0, kit_assets.py)

def build_building(b, bi, fac, styles, se_edges, muse=None, lod1=None, road=None):
    """b = buildings.json record, bi = its index, fac = (style, shop, '#hex'), se_edges = road-facing shop edge indices.
    Returns (wall Acc, roof Acc, meta). lod1 = Acc for the plain prism (walls + roof, colour = LOD0 mean)."""
    W, R = Acc(), Acc(); flags = []
    p = [tuple(q) for q in b['p']]
    if len(p) > 2 and math.hypot(p[0][0] - p[-1][0], p[0][1] - p[-1][1]) < 0.05: p = p[:-1]
    if area2(p) < 0: p = p[::-1]          # CCW in (x, z) → outward normal of a→c = (dz, -dx)
    s, shop, colhex = fac
    # An unresolved identity/coordinate conflict invalidates every Muse override,
    # not just floors. Preserve the original evidence note, but use the base
    # footprint and source height instead of a candidate facade, shop or roof.
    conflict = bool(muse and '【待确认】' in (muse.get('flags') or []))
    if muse:
        flags.append('Muse %s %s' % (' '.join(muse.get('flags') or []), muse.get('name', '')))
    if conflict:
        flags.append('Muse conflict: all overrides quarantined; source height retained')
        muse = None
    sg = ((muse or {}).get('facade') or {}).get('shop_ground')
    if isinstance(sg, bool) and s != 6:   # Muse任务4 一层底商 (shop_ground) wins over the facades.json shop row
        if int(sg) != shop: flags.append('Muse shop_ground %s (facades.json %d)' % (sg, shop))
        shop = int(sg)
    st = styles[str(s)]; fBay = st['bay']; fFl = st['floor'] or max(2.5, b['h'])
    h0 = b['h']; mf = (muse or {}).get('facade') or {}
    colhex = mf.get('colour_hex') or (muse or {}).get('colour_hex') or colhex
    wall = hexc(colhex); wl = lin(wall)
    shopB = bool(shop) and s != 6
    gH = GH.get(s, 4.2) if shopB else fFl
    if shopB and h0 <= gH + 0.5: shopB = False; gH = fFl
    # storeys 【估】: GloBFP height / style storey height, snapped (Muse floors / height_m win when given)
    if s == 6: floors, h = 1, h0
    elif muse and muse.get('floors'):
        floors = int(muse['floors']); h = (gH + (floors - 1) * fFl) if shopB else floors * fFl
    else:
        floors = (1 + max(0, round((h0 - gH) / fFl))) if shopB else max(1, round(h0 / fFl)); h = (gH + (floors - 1) * fFl) if shopB else floors * fFl
        flags.append('【估】 floors = round(GloBFP h %.1f m / style storey %.1f m)' % (h0, fFl))
    if muse and muse.get('height_m'): h = float(muse['height_m'])
    if conflict: h = float(h0)
    # facade detail (CC0 tile / render / 彩钢 normal + luminance, streets.js): Muse material, else the style 【估】
    mat_ = mf.get('material') or ''
    det = DET['tile_l'] if mat_ == '面砖' else DET['stucco'] if mat_ == '涂料' else 0 if mat_ in ('红砖', '玻璃幕墙') else None
    if det == DET['tile_l'] and floors >= 10: det = DET['tile_w']   # 【估】 high-rise 面砖 read as small square tiles
    if det is None: det = DET['steel_c'] if s in (6, 8) else DET['stucco'] if s in (2, 12) else DET['tile_l'] if s in (0, 1, 3, 5, 7) else DET['tile_w'] if s == 4 else 0
    y = b['y']; y0, y1 = y - 2.0, y + h; yg = y + gH if shopB else None
    seed = (bi % 997) / 997.0; vroof = (1 + (h - gH) / fFl) if shopB else h / fFl
    uv1 = (vroof, seed)
    tower = s == 4 or h > 24
    crown = tower and h >= 30 and floors >= 10
    yc = y1 - 2 * fFl if crown else None
    crl = lin(mix(wall, K['crown'], 0.65))
    if crown: flags.append('【估】 crown band colour (photo median)')
    n = len(p); se = set(se_edges or [])
    fs_code = lambda shp: s + 16 * shp
    # ---- walls ----
    for k in range(n):
        a, c = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1])
        if L < 0.05: continue
        ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L; nx, nz = uz, -ux; N = (nx, 0, nz)
        bays = max(1, round(L / fBay)); U = lambda t: t / L * bays
        def wq(t0, t1, ya, yb, va, vb, col, mpv, shp, off=0.0, nn=N):
            A = (a[0] + ux * t0 - nx * off, ya, a[1] + uz * t0 - nz * off); B = (a[0] + ux * t1 - nx * off, ya, a[1] + uz * t1 - nz * off)
            W.quad([A, B, (B[0], yb, B[2]), (A[0], yb, A[2])], nn, [(U(t0), va), (U(t1), va), (U(t1), vb), (U(t0), vb)], col, uv1, [(fs_code(shp), mpv)] * 4)
        if shopB:
            v0 = -2.0 / gH
            rec = k in se and L > 4.0
            if rec:   # recessed shopfront between corner piers (r 0.45 m, piers 0.6 m) 【估】
                r, pw = 0.45, 0.6
                wq(0, pw, y0, yg, v0, 1, wl, gH, 1); wq(L - pw, L, y0, yg, v0, 1, wl, gH, 1)
                wq(pw, L - pw, y0, yg, v0, 1, wl, gH, 1, off=r)
                for t, sg in ((pw, 1), (L - pw, -1)):   # returns (pier sides facing into the recess)
                    P0 = (a[0] + ux * t, a[1] + uz * t); P1 = (P0[0] - nx * r, P0[1] - nz * r)
                    W.quad([(P0[0], y0, P0[1]), (P1[0], y0, P1[1]), (P1[0], yg, P1[1]), (P0[0], yg, P0[1])], (ux * sg, 0, uz * sg),
                           [(0, v0), (r / fBay, v0), (r / fBay, 0.9), (0, 0.9)], wl, uv1, [(fs_code(0), gH)] * 4)
                # soffit (faces down) in wall colour, plain wall cell of the shop row
                P0 = (a[0] + ux * pw, a[1] + uz * pw); P1 = (a[0] + ux * (L - pw), a[1] + uz * (L - pw))
                q = [(P0[0], yg, P0[1]), (P1[0], yg, P1[1]), (P1[0] - nx * r, yg, P1[1] - nz * r), (P0[0] - nx * r, yg, P0[1] - nz * r)]
                W.quad(q, (0, -1, 0), [(U(pw), 0.97), (U(L - pw), 0.97), (U(L - pw), 0.97), (U(pw), 0.97)], wl, uv1, [(fs_code(1), gH)] * 4)
            else:
                wq(0, L, y0, yg, v0, 1, wl, gH, 1)
            if crown:
                wq(0, L, yg, yc, 1, 1 + (yc - yg) / fFl, wl, fFl, 1); wq(0, L, yc, y1, 1 + (yc - yg) / fFl, vroof, crl, fFl, 1)
            else:
                wq(0, L, yg, y1, 1, vroof, wl, fFl, 1)
        else:
            v0 = -2.0 / fFl
            if crown:
                wq(0, L, y0, yc, v0, (yc - y) / fFl, wl, fFl, 0); wq(0, L, yc, y1, (yc - y) / fFl, vroof, crl, fFl, 0)
            else:
                wq(0, L, y0, y1, v0, vroof, wl, fFl, 0)
    # ---- roof ----
    o = obb(p)
    kind = 'f'
    if s == 6: kind = 'g' if H(bi, 3) < 0.55 else 'x'
    elif s == 5 and h < 8.2 and o and o['hv'] < 7.5 and o['fill'] >= 0.82: kind = 'g' if H(bi, 3) < 0.6 else ('x' if H(bi, 4) < 0.5 else 'f')
    if o is None or o['fill'] < 0.82 or o['hv'] > 9 or o['hu'] > 40:
        if kind in ('g', 'x'): kind = 'f'
    if h < 4 and kind == 'f': kind = 'n'
    mr = (muse or {}).get('roof')
    if mr == '坡顶' and kind not in ('g', 'x') and o and o['fill'] >= 0.7 and o['hv'] <= 9 and o['hu'] <= 40: kind = 'g'
    elif mr in ('平顶', '女儿墙', '电梯机房', '太阳能') and kind in ('g', 'x'): kind = 'f'
    tint = hexc(TINT[ord(b['id'][-1]) % len(TINT)]); tl = lin(tint)
    if kind in ('g', 'x'): gable(R, o, y1, wl, kind == 'x', bi, uv1)
    else:
        hslab(R, p, y1, True, tl, uv1, kind=0)
        if kind == 'f':
            ph = 1.2 if tower else 0.9; th = 0.24; q = inset(p, th); y2 = y1 + ph; wc = mul(wl, 0.93); cap = lin(K['cap'])
            for k in range(n):
                a, c = p[k], p[(k + 1) % n]; ai, ci = q[k], q[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1
                N = ((c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L); Ni = (-N[0], 0, -N[2])
                rquad(R, [(a[0], y1, a[1]), (c[0], y1, c[1]), (c[0], y2, c[1]), (a[0], y2, a[1])], N, wc, uv1)
                rquad(R, [(ai[0], y1, ai[1]), (ci[0], y1, ci[1]), (ci[0], y2, ci[1]), (ai[0], y2, ai[1])], Ni, wc, uv1)
                rquad(R, [(a[0], y2, a[1]), (c[0], y2, c[1]), (ci[0], y2, ci[1]), (ai[0], y2, ai[1])], (0, 1, 0), cap, uv1)
            if o and h >= 6: kit(R, o, q, y1, wl, bi, s, tower, uv1, floors)
    # ---- string course at the shop line (0.14 m proud, 0.3 m) 【估】 ----
    if shopB:
        q = inset(p, -0.14); ya, yb = yg - 0.05, yg + 0.25; bc = lin(mul(wall, 0.86))
        for k in range(n):
            a, c = q[k], q[(k + 1) % n]; a0, c0 = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1
            N = ((c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L)
            rquad(R, [(a[0], ya, a[1]), (c[0], ya, c[1]), (c[0], yb, c[1]), (a[0], yb, a[1])], N, bc, uv1)
            rquad(R, [(a0[0], yb, a0[1]), (c0[0], yb, c0[1]), (c[0], yb, c[1]), (a[0], yb, a[1])], (0, 1, 0), bc, uv1)
            rquad(R, [(a0[0], ya, a0[1]), (c0[0], ya, c0[1]), (c[0], ya, c[1]), (a[0], ya, a[1])], (0, -1, 0), mul(bc, 0.7), uv1)
        for k in sorted(se):
            if k < n: canopy(R, p[k], p[(k + 1) % n], y + gH * 0.77, bi, k, uv1)
    # ---- floor-slab bands on walk-ups (0.08 m proud, 0.16 m tall at every storey line) 【估】 ----
    if not tower and s in (0, 1, 2, 3, 5) and floors >= 2:
        q = inset(p, -0.08); bc = lin(mul(wall, 0.9)); nbands = 0
        for f in range(1, floors):
            yl = (yg + (f - 1) * fFl) if shopB else (y + f * fFl)
            if shopB and f == 1: continue   # the string course already marks the shop line
            ya, yb = yl - 0.08, yl + 0.08
            for k in range(n):
                a, c = q[k], q[(k + 1) % n]; a0, c0 = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1
                N = ((c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L)
                rquad(R, [(a[0], ya, a[1]), (c[0], ya, c[1]), (c[0], yb, c[1]), (a[0], yb, a[1])], N, bc, uv1)
                rquad(R, [(a0[0], yb, a0[1]), (c0[0], yb, c0[1]), (c[0], yb, c[1]), (a[0], yb, a[1])], (0, 1, 0), bc, uv1)
            nbands += 1
        if nbands: flags.append('【估】 %d storey bands' % nbands)
    # ---- balconies on the long sides of high-rises 【估】 ----
    if tower and floors >= 6 and o:
        nb = 0
        for k in range(n):
            a, c = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1])
            if L < 10: continue
            ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L
            if abs(ux * o['u'][0] + uz * o['u'][1]) < 0.95: continue
            nx, nz = uz, -ux; t0, t1 = L * 0.18, L * 0.82
            top = (floors - 2) if crown else floors
            for f in range(1, top):
                yb = (yg + (f - 1) * fFl) if shopB else (y + f * fFl)
                if shopB and f == 1: continue
                ys = yb + 0.22 * fFl; balcony(R, a, ux, uz, nx, nz, t0, t1, ys, uv1); nb += 1
        if nb: flags.append('【估】 balconies: %d slabs on the long sides (depth 1.1 m)' % nb)
    W.UV3 = [(det, 0.0)] * len(W.P)
    # ---- outdoor AC units on road-facing walls (CC0 3dmodelscc0 AC_Unit_Outdoor, streets.js instances) 【估】 ----
    ac = []
    if road and floors >= 2 and s not in (6, 8, 11):
        for k in range(n):
            a, c = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1])
            if L < 6: continue
            ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L; nx, nz = uz, -ux; mx, mz = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
            if road(mx + nx * 3, mz + nz * 3) > road(mx, mz) - 1.5: continue   # wall does not face the street
            bays = max(1, round(L / fBay)); f0 = 2 if shopB else 1; f1 = (floors - 2) if crown else floors
            for f in range(f0, f1 + 1):
                ys = ((yg + (f - 2) * fFl) if shopB else (y + (f - 1) * fFl)) + 0.45
                for j in range(bays):
                    if H(bi * 131 + k * 17 + f, j) > (0.16 if tower else 0.22) or len(ac) >= 12: continue
                    t = (j + 0.5 + (0.3 if H(bi, j + f) < 0.5 else -0.3)) / bays * L
                    ac.append([round(a[0] + ux * t + nx * 0.28, 2), round(ys, 2), round(a[1] + uz * t + nz * 0.28, 2), round(math.atan2(nx, nz), 3)])
        if ac: flags.append('【估】 %d AC units (hash placement)' % len(ac))
    # ---- LOD1 prism ----
    if lod1 is not None:
        mean = lin(mul(wall, 0.6))
        for k in range(n):
            a, c = p[k], p[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1]) or 1; N = ((c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L)
            lod1.quad([(a[0], y0, a[1]), (c[0], y0, c[1]), (c[0], y1, c[1]), (a[0], y1, a[1])], N, [(0, 0)] * 4, mean, (0, 0))
        for t in earclip(p):
            lod1.tri(*[(p[i][0], y1, p[i][1]) for i in t], (0, 1, 0), [(0, 0)] * 3, lin(mul(tint, 0.72)), (0, 0), [(0, 0)] * 3, [(0, 0)] * 3)
    meta = dict(footprint_id=b['id'], index=bi, floors=floors, height_m=round(h, 2), height_globfp_m=h0, style=styles[str(s)]['name'],
                shop=int(shopB), roof=kind, flags=flags, tris_wall=W.ntri(), tris_roof=R.ntri(), detail=det, ac=ac)
    return W, R, meta

def canopy(R, a, c, y, bi, k, uv1):   # = roofs.js canopy (outward from the CCW footprint)
    L = math.hypot(c[0] - a[0], c[1] - a[1])
    if L < 3: return
    ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L; nx, nz = uz, -ux
    d, t, m = 1.1, 0.14, 0.3; col = lin(K['canopyRed'] if H(bi, 50 + k) < 0.25 else K['canopy'])
    A = (a[0] + ux * m, a[1] + uz * m); B = (c[0] - ux * m, c[1] - uz * m)
    P = lambda q, o, yy: (q[0] + nx * o, yy, q[1] + nz * o)
    rquad(R, [P(A, 0, y + t), P(B, 0, y + t), P(B, d, y + t), P(A, d, y + t)], (0, 1, 0), col, uv1)
    rquad(R, [P(A, d, y), P(B, d, y), P(B, d, y + t), P(A, d, y + t)], (nx, 0, nz), col, uv1)
    rquad(R, [P(B, 0, y), P(A, 0, y), P(A, d, y), P(B, d, y)], (0, -1, 0), mul(col, 0.7), uv1)

def balcony(R, a, ux, uz, nx, nz, t0, t1, ys, uv1):
    d, th, rh = 1.1, 0.14, 1.0; sl, rl = lin(K['slab']), lin(K['rail'])
    P = lambda t, o, yy: (a[0] + ux * t + nx * o, yy, a[1] + uz * t + nz * o)
    rquad(R, [P(t0, 0, ys), P(t1, 0, ys), P(t1, d, ys), P(t0, d, ys)], (0, 1, 0), sl, uv1)
    rquad(R, [P(t0, 0, ys - th), P(t1, 0, ys - th), P(t1, d, ys - th), P(t0, d, ys - th)], (0, -1, 0), mul(sl, 0.75), uv1)
    rquad(R, [P(t0, d, ys - th), P(t1, d, ys - th), P(t1, d, ys + rh), P(t0, d, ys + rh)], (nx, 0, nz), rl, uv1)       # slab edge + railing panel
    for t, sg in ((t0, -1), (t1, 1)):
        rquad(R, [P(t, 0, ys - th), P(t, d, ys - th), P(t, d, ys + rh), P(t, 0, ys + rh)], (ux * sg, 0, uz * sg), rl, uv1)

def kit(R, o, q, y1, wl, bi, s, tower, uv1, floors):   # roofs.js rooftop kit, reduced (no greenhouse; tank = box)
    cx, cz = o['cx'], o['cz']; ux, uz = o['u']; vx, vz = -uz, ux
    P = lambda a, b: (cx + ux * a + vx * b, cz + uz * a + vz * b)
    def inside(a, b, r=0.6):
        x, z = P(a, b); return all(pip(x + dx, z + dz, q) for dx, dz in ((r, r), (-r, -r), (r, -r), (-r, r)))
    felt, steel, tank = lin(K['felt']), lin(K['steel']), lin(K['tankW'])
    if tower:   # lift machine room + stair housing per core 【估】 4.2 × 6 × 3.6 m
        cores = max(1, round(o['hu'] * 2 / 30))
        for k in range(cores):
            a = -o['hu'] + (k + 0.5) * o['hu'] * 2 / cores
            if not inside(a, 0, 2.5): continue
            x, z = P(a, 0); rbox(R, x, y1, z, 4.2, min(6, o['hv'] * 1.4), 3.6, o['u'], mul(wl, 0.97), uv1, felt)
            if H(bi, 9 + k) < 0.5: rbox(R, x, y1 + 3.6, z, 2.0, 1.4, 1.1, o['u'], steel, uv1)
        return
    if floors < 3 or s == 5: return
    units = max(1, round(o['hu'] * 2 / 13)); uw = o['hu'] * 2 / units; side = -1 if H(bi, 5) < 0.5 else 1
    sv = side * max(0, o['hv'] - 3.0); occ = []
    if o['hv'] > 3.2:
        for k in range(units):
            a = -o['hu'] + (k + 0.5) * uw
            if not inside(a, sv * 0.4, 1.6): continue
            x, z = P(a, sv * 0.4); rbox(R, x, y1, z, 2.8, 4.6, 2.8, o['u'], wl, uv1, felt); occ.append((a, sv * 0.4, 1.9, 2.8))
            if H(bi, 20 + k) < 0.45: rbox(R, x, y1 + 2.8, z, 1.8, 1.1, 1.1, o['u'], steel if H(bi, 30 + k) < 0.5 else tank, uv1)
    nSol = int(H(bi, 6) * (units * 4 + 2)); placed = 0
    for t in range(nSol * 3):
        if placed >= nSol: break
        a = (H(bi, 40 + t) * 2 - 1) * (o['hu'] - 1.4); b = -side * (H(bi, 70 + t) * (o['hv'] - 1.4))
        if not inside(a, b, 1.3) or any(abs(a - oa) < ra + 1.1 and abs(b - ob) < rb + 1.2 for oa, ob, ra, rb in occ): continue
        occ.append((a, b, 1.0, 1.0)); solar(R, *P(a, b), y1, uv1); placed += 1

def solar(R, x, z, y1, uv1):   # tube panel facing south (+z), back frame, tank as a box 【估】
    Wd, L, tilt = 1.9, 1.7, 0.75; yb = y1 + 0.25; yt = yb + L * math.sin(tilt); zf = z + L * math.cos(tilt) / 2; zb = z - L * math.cos(tilt) / 2
    A, B, C, D = (x - Wd / 2, yb, zf), (x + Wd / 2, yb, zf), (x + Wd / 2, yt, zb), (x - Wd / 2, yt, zb)
    n = (0, math.cos(tilt), math.sin(tilt))
    rquad(R, [A, B, C, D], n, lin(K['tube']), uv1, 2, [(0, 0), (Wd, 0), (Wd, L), (0, L)])
    rquad(R, [B, A, D, C], (0, -n[1], -n[2]), lin(K['frame']), uv1)
    rbox(R, x, yt + 0.0, zb - 0.05, Wd + 0.1, 0.45, 0.45, (1, 0), lin(K['steel']), uv1)

def gable(R, o, y1, wl, xuan, bi, uv1):   # = roofs.js gable
    ux, uz = o['u']; vx, vz = -uz, ux
    P = lambda a, b, y: (o['cx'] + ux * a + vx * b, y, o['cz'] + uz * a + vz * b)
    hu, hv, ov = o['hu'], o['hv'], 0.35; ex = 0.45 if xuan else 0.05; pitch = 0.47 + H(bi, 11) * 0.08
    rh = min(2.6, hv * pitch); drop = ov * pitch; ye, yr = y1 - drop, y1 + rh; U = hu + ex; sl = math.hypot(hv + ov, rh + drop)
    tile, ridge = lin(K['tile']), lin(K['ridge'])
    for sg in (-1, 1):
        nrm = (vx * sg * rh, hv, vz * sg * rh); ln = math.sqrt(sum(v * v for v in nrm)); nrm = tuple(v / ln for v in nrm)
        rquad(R, [P(-U, sg * (hv + ov), ye), P(U, sg * (hv + ov), ye), P(U, 0, yr), P(-U, 0, yr)], nrm, tile, uv1, 1, [(0, sl), (2 * U, sl), (2 * U, 0), (0, 0)])
        rquad(R, [P(-U, sg * (hv + ov), ye - 0.12), P(U, sg * (hv + ov), ye - 0.12), P(U, sg * (hv + ov), ye), P(-U, sg * (hv + ov), ye)], (vx * sg, 0, vz * sg), ridge, uv1)
        a = sg * hu; rtri(R, P(a, -hv, y1), P(a, hv, y1), P(a, 0, yr - 0.05), (ux * sg, 0, uz * sg), wl, uv1)
    rbox(R, o['cx'], yr - 0.08, o['cz'], 2 * U + 0.1, 0.28, 0.32, o['u'], ridge, uv1)

# ---------------- block ----------------
def arc_param(chain):
    """centreline polylines → function (x, z) → (s along the concatenated chain, distance, side)."""
    segs = []; s0 = 0.0
    for li, line in enumerate(chain):
        for a, b in zip(line, line[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1]); segs.append((a, b, L, s0)); s0 += L
        if li + 1 < len(chain): s0 += math.hypot(chain[li + 1][0][0] - line[-1][0], chain[li + 1][0][1] - line[-1][1])
    def f(x, z):
        best = None
        for a, b, L, s in segs:
            dx, dz = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L or 1)))
            px, pz = a[0] + t * dx, a[1] + t * dz; d = math.hypot(x - px, z - pz)
            if best is None or d < best[1]: best = (s + t * L, d, 1 if dx * (z - a[1]) - dz * (x - a[0]) > 0 else -1)
        return best
    return f, s0

def load_block(block):
    spec = json.load(open(os.path.join(ROOT, 'tools', 'streets', block + '.json'), encoding='utf-8'))
    B = json.load(open(os.path.join(DATA, 'buildings.json')))['b']; F = json.load(open(os.path.join(DATA, 'facades.json')))
    C = F['city']; assert C['n'] == len(B), 'facades.json / buildings.json count mismatch'
    idx = {b['id']: i for i, b in enumerate(B)}
    mp = os.path.join(ROOT, 'tools', 'streets', 'muse_%s.json' % block); muse = {}
    if os.path.exists(mp):
        for m in json.load(open(mp, encoding='utf-8')).get('buildings', []):
            if m.get('footprint_id') and m['footprint_id'] != 'new': muse[m['footprint_id']] = m
    return spec, B, F, idx, muse

def segments(spec, B, idx, seg_len=400.0):
    f, total = arc_param(spec['centreline']); recs = []
    for fid in spec['ids']:
        b = B[idx[fid]]; P = b['p']; cx = sum(q[0] for q in P) / len(P); cz = sum(q[1] for q in P) / len(P)
        s, d, side = f(cx, cz); recs.append((s, fid, side, d))
    recs.sort(); segs = {}; k = -1; s_start = None
    for s, fid, side, d in recs:   # greedy: a block spans <= seg_len m of centreline (building centroids)
        if s_start is None or s - s_start > seg_len: k += 1; s_start = s
        segs.setdefault(k, []).append(fid)
    names = 'abcdefghijklmnop'
    return [(spec['block'] + '_' + names[i], segs[k]) for i, k in enumerate(sorted(segs))], {fid: (s, side, d) for s, fid, side, d in recs}

def road_dist(spec):
    CL = spec['centreline']
    def f(x, z):
        best = 1e9
        for c in CL:
            for i in range(len(c) - 1):
                (ax, az), (bx, bz) = c[i], c[i + 1]; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L2)); best = min(best, math.hypot(ax + dx * t - x, az + dz * t - z))
        return best
    return f

SIDEWALK = {'trunk': 4, 'primary': 4, 'secondary': 3.5, 'tertiary': 3, 'residential': 2, 'unclassified': 2}   # = roads.js
FC_MAX, FC_STEP = 12.0, 2.0   # forecourt: pave walk edge → building frontage when the setback is ≤ 12 m 【估】 (门前铺装); step = streetkit resample


def resample2(p, step=FC_STEP):   # = streetkit.js / roads.js resample (same vertex count and order)
    out = [list(p[0])]
    for i in range(1, len(p)):
        (ax, az), (bx, bz) = p[i - 1], p[i]; L = math.hypot(bx - ax, bz - az); n = max(1, math.ceil(L / step))
        for k in range(1, n + 1): out.append([ax + (bx - ax) * k / n, az + (bz - az) * k / n])
    return out

def _ray(x, z, dx, dz, polys, maxd):
    best = None
    for p in polys:
        n = len(p)
        for i in range(n):
            (ax, az), (bx, bz) = p[i], p[(i + 1) % n]; ex, ez = bx - ax, bz - az; den = dx * ez - dz * ex
            if abs(den) < 1e-9: continue
            t = ((ax - x) * ez - (az - z) * ex) / den; u = ((ax - x) * dz - (az - z) * dx) / den
            if 0 <= u <= 1 and 0 < t < maxd and (best is None or t < best): best = t
    return best

def _proj(x, z, p):   # nearest point on polyline p → (dist, px, pz)
    best = (1e9, 0.0, 0.0)
    for i in range(len(p) - 1):
        (ax, az), (bx, bz) = p[i], p[i + 1]; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L2)); px, pz = ax + dx * t, az + dz * t; d = math.hypot(px - x, pz - z)
        if d < best[0]: best = (d, px, pz)
    return best

def _rle(v): # ints → [[value, count], …]
    out = []
    for x in v:
        if out and out[-1][0] == x: out[-1][1] += 1
        else: out.append([x, 1])
    return out

def _med(v, k):
    h = k // 2; return [sorted(v[max(0, i - h):i + h + 1])[len(v[max(0, i - h):i + h + 1]) // 2] for i in range(len(v))]

def _avg(v, k):
    h = k // 2; return [sum(v[max(0, i - h):i + h + 1]) / len(v[max(0, i - h):i + h + 1]) for i in range(len(v))]

def kit_layout(r, partner, polys, others):
    """streets-4 kerb / walk layout of one kit carriageway, per 2 m resample vertex (= streetkit.js resample) and side
    (+ = n = (-tz, tx), as roads.js / streetkit frames). OSM maps 红旗西街 / 红旗东街 as two oneway carriageways ~10.5 m apart,
    each w 20 / 10 in roads.json; the old kit (and roads.js) put a 4 m walk on BOTH sides of each, so the inner walk lay on
    the other carriageway (median) and the outer carriageway ran into the shopfronts. Here:
      · median side (the partner carriageway's — or another parallel road's — centreline lies that side, ≤ 25 m): band edge e = D/2 − 0.6 (≥ 2.5),
        no walk: p = −D/2 (< 0) — streetkit draws the half median (raised, kerbed) from e to D/2;
      · outer side: frontage F = lateral ray from the centreline to the first footprint (≤ hw + sw + FC_MAX):
        e = clamp(F − sw − 0.3, 3.5, hw) taken as the minimum within ±60 m (straight kerb; the carriageway never runs into the
        buildings), walk e + 0.3 … e + sw, and a forecourt
        to F + 0.3 when the remaining setback is ≤ FC_MAX 【估】 and its midpoint is not on another road (side street);
      · smoothing: edges ±60 m min (outer), 5-tap median + 9-tap mean, paving 5-tap median. Values in decimetres (signed: p < 0 = median), RLE per side.
    Returns dict(e=[plus, minus], p=[plus, minus])."""
    pts = resample2(r['p']); hw = r['w'] / 2; sw = SIDEWALK[r['c']]; n = len(pts)
    xs = [q[0] for q in pts]; zs = [q[1] for q in pts]; pad = hw + sw + FC_MAX + 5
    near = [p for p in polys if min(q[0] for q in p) < max(xs) + pad and max(q[0] for q in p) > min(xs) - pad and min(q[1] for q in p) < max(zs) + pad and max(q[1] for q in p) > min(zs) - pad]
    E = {1: [hw] * n, -1: [hw] * n}; P = {1: [1e9] * n, -1: [1e9] * n}   # P: frontage (1e9 = none) or −D/2 on a median side
    par = [o for o in [partner] + others if o and min(q[0] for q in o['p']) < max(xs) + 30 and max(q[0] for q in o['p']) > min(xs) - 30
           and min(q[1] for q in o['p']) < max(zs) + 30 and max(q[1] for q in o['p']) > min(zs) - 30]
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]; tx, tz = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, tz) or 1; tx /= L; tz /= L; nx, nz = -tz, tx
        x, z = pts[i]; dP = {}
        for o in par:   # the partner carriageway, or any other roughly parallel road ≤ 25 m away (e.g. 376237286 west of 442)
            d, px, pz = _proj(x, z, o['p'])
            if d >= 25: continue
            q = _proj(x + tx * 3, z + tz * 3, o['p']); ox, oz = q[1] - px, q[2] - pz; ol = math.hypot(ox, oz)
            if ol > 1 and abs(ox * tx + oz * tz) / ol < 0.8: continue
            lat = (px - x) * nx + (pz - z) * nz; sd = 1 if lat > 0 else -1
            if o is not partner and abs(lat) > hw + o['w'] / 2 + 2: continue   # room for walks between them → not a median
            if sd not in dP or abs(lat) < abs(dP[sd]): dP[sd] = lat
        loc = None
        for sd in (1, -1):
            if sd in dP:
                E[sd][i] = max(2.5, min(hw, abs(dP[sd]) / 2 - 0.6)); P[sd][i] = -max(E[sd][i] + 0.3, abs(dP[sd]) / 2); continue
            if loc is None: loc = [p for p in near if min(abs(q[0] - x) + abs(q[1] - z) for q in p) < 90]
            F = _ray(x, z, nx * sd, nz * sd, loc, hw + sw + FC_MAX)
            if F is None: continue
            E[sd][i] = max(3.5, min(hw, F - sw - 0.3)); P[sd][i] = F   # frontage for now (resolved below)
    out = dict(e=[], p=[])
    for sd in (1, -1):
        med = [P[sd][i] < 0 for i in range(n)]
        # straight kerb: the narrowest clamp within ±60 m (outer side only), then 9-tap mean for gentle transitions
        e0 = [min(E[sd][j] for j in range(max(0, i - 30), min(n, i + 31)) if not med[j]) if not med[i] else E[sd][i] for i in range(n)]
        e = _avg(_med(e0, 5), 9); pp = []
        for i in range(n):
            if med[i]: pp.append(P[sd][i]); continue
            po = e[i] + sw; F = P[sd][i]
            if 0 < F - po <= FC_MAX:   # forecourt walk edge → frontage, unless its midpoint is on another road
                a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]; tx, tz = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, tz) or 1
                m = (po + F) / 2; mx, mz = pts[i][0] - tz / L * sd * m, pts[i][1] + tx / L * sd * m
                if not any(_proj(mx, mz, o['p'])[0] < o['w'] / 2 + 1 for o in others): po = F + 0.3
            pp.append(po)
        pv = _med(pp, 5); mv = _avg([-v if v < 0 else 0 for v in pp], 5)
        out['e'].append(_rle([int(round(v * 10)) for v in e]))
        out['p'].append(_rle([-int(round(max(mv[i], e[i] + 0.3) * 10)) if med[i] else max(int(round(pv[i] * 10)), int(round((e[i] + sw) * 10))) for i in range(n)]))
    return out

def kit_roads(block='F1'):
    """roads.json ways that run along the block centreline (every vertex within 6 m) plus their oneway partner carriageway
    (same name, mean distance ≤ 25 m): the street kit (streetkit.js) replaces their roads.js ribbons (main.js skips them when
    the kit is on). Returns [{id, c, w, sw, oneway, p, pair, L}] (L = kit_layout())."""
    spec = json.load(open(os.path.join(ROOT, 'tools', 'streets', block + '.json'), encoding='utf-8')); f = road_dist(spec)
    polys = [json.loads(b['p']) if isinstance(b['p'], str) else b['p'] for b in json.load(open(os.path.join(DATA, 'buildings.json')))['b']]
    R = [r for r in json.load(open(os.path.join(DATA, 'roads.json'))) if r['c'] in SIDEWALK]
    base = [r for r in R if max(f(*q) for q in r['p']) < 6]
    pair = {}
    for r in base:
        for o in R:
            if o is r or o.get('n') != r.get('n') or not (o.get('oneway') and r.get('oneway')) or o in base: continue
            pts = resample2(o['p'], 20); ds = [_proj(x, z, r['p'])[0] for x, z in pts]
            if sum(d < 25 for d in ds) >= 0.6 * len(ds): pair[r['id']] = o; pair[o['id']] = r
    kit = base + [o for o in R if o['id'] in pair and o not in base]
    others = [o for o in R if o not in kit]
    out = []
    for r in kit:
        out.append(dict(id=r['id'], c=r['c'], w=r['w'], sw=SIDEWALK[r['c']], oneway=bool(r.get('oneway')), p=r['p'],
                        pair=pair[r['id']]['id'] if r['id'] in pair else None, L=kit_layout(r, pair.get(r['id']), polys, others)))
    return out

AC_SEG = 14
def build_block(block='F1'):
    spec, B, F, idx, muse = load_block(block)
    C = F['city']; styles = F['styles']; out = []
    segs, arc = segments(spec, B, idx)
    rd = road_dist(spec)
    for name, fids in segs:
        parts = []; l1 = Acc()
        for fid in fids:
            bi = idx[fid]; b = B[bi]
            fac = (int(C['s'][bi], 36), 1 if C['shop'][bi] == '1' else 0, C['c'][bi])
            se = C.get('se', {}).get(str(bi))
            W, R, meta = build_building(b, bi, fac, styles, se, muse.get(fid), l1, rd)
            meta['arc_m'] = round(arc[fid][0], 1); meta['muse'] = fid in muse
            parts.append((W, R, meta))
        # AC budget: ≤ AC_SEG units per segment (1.2 k tris each after simplification), the ones nearest the street win
        allac = sorted(((rd(q[0], q[2]) + 0.01 * q[1], id(m), i) for _, _, m in parts for i, q in enumerate(m['ac'])))[:AC_SEG]
        keep = {(mid, i) for _, mid, i in allac}
        for _, _, m in parts:
            m['ac'] = [q for i, q in enumerate(m['ac']) if (id(m), i) in keep]
            m['flags'] = [f for f in m['flags'] if 'AC units' not in f] + (['【估】 %d AC units (hash placement, nearest-street budget)' % len(m['ac'])] if m['ac'] else [])
        out.append((name, parts, l1))
    return out

if __name__ == '__main__':
    blk = sys.argv[1] if len(sys.argv) > 1 else 'F1'
    tot = 0
    for name, parts, l1 in build_block(blk):
        t = sum(W.ntri() + R.ntri() for W, R, m in parts); tot += t
        arcs = [m['arc_m'] for _, _, m in parts]
        print(name, len(parts), 'bld', 'LOD0 tris', t, 'LOD1 tris', l1.ntri(), 'arc %.0f–%.0f m' % (min(arcs), max(arcs)))
    print('total LOD0 tris', tot)
