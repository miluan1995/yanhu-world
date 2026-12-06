#!/usr/bin/env python3
"""terrain-2 (?tr2=1): 中条山 sky-view factor (P3) + de-lit Sentinel-2 ground colour (P5). Own code (MIT, like the repo).
Research: work/ref-terrain-1/TERRAIN.md §2 P3 + P5, skill realistic-terrain-webgl §1.3 + §1.5.

Inputs: app/public/data/saltlake/face.bin / far.bin (GLO-30 30 m / terrarium 100 m, already in the repo), tex/face_col.jpg,
        ../../s2face.npz from pipeline/fetch_s2_face.py (Sentinel-2 L2A summer scenes, Earth Search STAC, not in the repo).
Outputs (app/public/data/saltlake/tex/):
  face_svf.png  8-bit terrain sky-occlusion on the face grid nodes (961×748, 30 m): cosine-weighted sky visibility of the
                tilted surface with the terrain horizon / the same with only its own plane as horizon (1 = open, 0 = closed).
                16 azimuths, horizon by marching 30 m → 10 km (geometric steps ×1.17, bilinear DEM, the far grid past the
                face box, earth curvature + refraction R' = 7/6 R). SVF = Δaz/2π Σ[(n·a)(π/2−h−sin2h/2) + n_y cos²h]
                (HORAYZON topo_param.pyx sky_view_factor, MIT; Timonen & Westerholm 2010 for the horizon idea).
  far_svf.png   same on the far grid (712×511, 100 m, 100 m → 12 km).
  face_s2.webp  20 m RGB (1440×1121) ground colour for the range: Sentinel-2 L2A B4/B3/B2 per scene, SCL-masked (veg/bare/
                unclassified only), de-lit by SCS+C (Soenen 2005: ρ' = ρ(cos s·cos θz + C)/(cos i·V + C·S), C = a/b of the
                per-band regression ρ = a + b·cos i on slopes > 5°), i.e. divided by the shading baked into the image at
                that scene's sun, with V = terrain cast-shadow visibility and S = the sky-occlusion above; per-pixel median
                over the scenes; then used as COLOUR MODULATION of the hand-tuned palette: Lab = palette low-pass (σ 1 km) +
                (S2 − S2 low-pass), so the range keeps the palette's broad colour (look-4 gate) and takes Sentinel-2's real
                < 1 km pattern (forest / rock / quarry / village patches) instead of the palette's painted curvature.
Contains modified Copernicus Sentinel data 2023–2025. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and
© Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
"""
import json, math, os, sys, time
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, spline_filter

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, '..', 'app', 'public', 'data', 'saltlake')
S2F = os.environ.get('S2FACE', os.path.abspath(os.path.join(HERE, '..', '..', 's2face.npz')))
REP = os.environ.get('T2REPORT', os.path.abspath(os.path.join(HERE, '..', '..', 'build_terrain2.json')))
face = json.load(open(os.path.join(D, 'face.json'))); far = json.load(open(os.path.join(D, 'far.json')))
WL = json.load(open(os.path.join(D, 'meta.json')))['water_level']
GH = np.fromfile(os.path.join(D, 'face.bin'), np.float32).reshape(face['nz'], face['nx']).astype(np.float64)
FH = np.fromfile(os.path.join(D, 'far.bin'), np.float32).reshape(far['nz'], far['nx']).astype(np.float64)
RE = 6371e3 * 7 / 6
NAZ = 16
rep = {}

def sampler():
    """height at world x/z: face grid (bilinear) inside its box, far grid outside"""
    def h(x, z):
        fi = (z - face['z0']) / face['step']; fj = (x - face['x0']) / face['step']
        inside = (fi >= 0) & (fj >= 0) & (fi <= face['nz'] - 1) & (fj <= face['nx'] - 1)
        a = map_coordinates(GH, [fi, fj], order=1, mode='nearest')
        gi = (z - far['z0']) / far['step']; gj = (x - far['x0']) / far['step']
        b = map_coordinates(FH, [gi, gj], order=1, mode='nearest')
        return np.where(inside, a, b)
    return h
HS = sampler()

def normals(H, st):
    gz, gx = np.gradient(H, st)   # ±1 cell central difference (as the runtime normal map)
    n = np.stack([-gx, np.ones_like(H), -gz], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)

def horizons(X, Z, H, d0, dmax):
    """tan of the terrain horizon elevation per azimuth k (direction (sin a, −cos a) in x/z: a from north, clockwise)"""
    ds = []; d = d0
    while d < dmax: ds.append(d); d *= 1.17
    out = np.empty((NAZ,) + H.shape, np.float32)
    for k in range(NAZ):
        a = 2 * math.pi * k / NAZ; dx, dz = math.sin(a), -math.cos(a); best = np.full(H.shape, -10.0)
        for d in ds: best = np.maximum(best, (HS(X + dx * d, Z + dz * d) - d * d / (2 * RE) - H) / d)
        out[k] = best
    return out, ds

def svf_ratio(n, tanh):
    """sky occlusion = SVF(terrain horizon ∨ own plane) / SVF(own plane only)"""
    num = np.zeros(n.shape[:2]); den = np.zeros(n.shape[:2])
    for k in range(NAZ):
        a = 2 * math.pi * k / NAZ; dx, dz = math.sin(a), -math.cos(a)
        A = n[..., 0] * dx + n[..., 2] * dz; hp = np.arctan2(-A, n[..., 1])      # own plane's elevation in this direction
        ht = np.maximum(np.arctan(tanh[k]), hp)
        f = lambda h: A * (math.pi / 2 - h - np.sin(2 * h) / 2) + n[..., 1] * np.cos(h) ** 2
        num += f(ht); den += f(hp)
    return np.clip(num / np.maximum(den, 1e-6), 0, 1)

t0 = time.time()
# ---------------------------------------------------------------- P3 face grid
fz = face['z0'] + np.arange(face['nz']) * face['step']; fx = face['x0'] + np.arange(face['nx']) * face['step']
FX, FZ = np.meshgrid(fx, fz)
nF = normals(GH, face['step'])
hzF, dsF = horizons(FX, FZ, GH, face['step'], 10000)
svF = svf_ratio(nF, hzF)
mtn = (GH - WL) > 150
rep['face_svf'] = dict(steps=len(dsF), p1=float(np.percentile(svF[mtn], 1)), p10=float(np.percentile(svF[mtn], 10)), p50=float(np.percentile(svF[mtn], 50)), p90=float(np.percentile(svF[mtn], 90)), sec=round(time.time() - t0, 1))
Image.fromarray((svF * 255 + 0.5).astype(np.uint8), 'L').save(os.path.join(D, 'tex', 'face_svf.png'), optimize=True)
print('face svf', rep['face_svf'], flush=True)
# ---------------------------------------------------------------- P3 far grid
t1 = time.time()
gz_ = far['z0'] + np.arange(far['nz']) * far['step']; gx_ = far['x0'] + np.arange(far['nx']) * far['step']
GX, GZ = np.meshgrid(gx_, gz_)
nG = normals(FH, far['step'])
def HSfar(x, z): return map_coordinates(FH, [(z - far['z0']) / far['step'], (x - far['x0']) / far['step']], order=1, mode='nearest')
_HS = HS; HS = HSfar
hzG, dsG = horizons(GX, GZ, FH, far['step'], 12000)
HS = _HS
svG = svf_ratio(nG, hzG)
rep['far_svf'] = dict(steps=len(dsG), p10=float(np.percentile(svG[(FH - WL) > 150], 10)), p50=float(np.percentile(svG[(FH - WL) > 150], 50)), sec=round(time.time() - t1, 1))
Image.fromarray((svG * 255 + 0.5).astype(np.uint8), 'L').save(os.path.join(D, 'tex', 'far_svf.png'), optimize=True)
print('far svf', rep['far_svf'], flush=True)

# ---------------------------------------------------------------- P5 Sentinel-2
S = np.load(S2F); T = float(S['st']); NX, NZ = int(S['nx']), int(S['nz'])
cx = face['x0'] + (np.arange(NX) + 0.5) * T; cz = face['z0'] + (np.arange(NZ) + 0.5) * T
fi = (cz - face['z0']) / face['step']; fj = (cx - face['x0']) / face['step']; FI, FJ = np.meshgrid(fi, fj, indexing='ij')
H20 = map_coordinates(spline_filter(GH, order=3), [FI, FJ], order=3, prefilter=False, mode='nearest')
gz0, gx0 = np.gradient(GH, face['step'])
gx20 = map_coordinates(gx0, [FI, FJ], order=1, mode='nearest'); gz20 = map_coordinates(gz0, [FI, FJ], order=1, mode='nearest')
n20 = np.stack([-gx20, np.ones_like(gx20), -gz20], -1); n20 /= np.linalg.norm(n20, axis=-1, keepdims=True)
sv20 = map_coordinates(svF, [FI, FJ], order=1, mode='nearest')
hz20 = np.stack([map_coordinates(hzF[k], [FI, FJ], order=1, mode='nearest') for k in range(NAZ)])
e20 = H20 - WL; slope = np.degrees(np.arccos(np.clip(n20[..., 1], -1, 1)))
B = ('red', 'green', 'blue')
# the STAC items carry raster:bands offset −0.1, but the pixels over the range read blue p5 ≈ 300 DN (dark forest) — with the
# −1000 offset that would be negative reflectance, so these COGs are already harmonised: OFF = 0 (measured 2026-12-06, T2OFF=)
OFF = float(os.environ.get('T2OFF', 0))
CPHYS = dict(zip(B, [float(v) for v in os.environ.get('T2C', '0.4,0.55,0.8').split(',')]))
corr = []; rows = []
for t in range(len(S['dates'])):
    el, az = np.radians(S['sun'][t][0]), np.radians(S['sun'][t][1])
    s = np.array([math.sin(az) * math.cos(el), math.sin(el), -math.cos(az) * math.cos(el)])
    cosi = n20 @ s; czn = n20[..., 1] * math.sin(el)
    # cast shadow at the scene's sun: horizon (interpolated between the two nearest azimuth bins) above the sun
    kf = (az / (2 * math.pi) * NAZ) % NAZ; k0 = int(kf) % NAZ; k1 = (k0 + 1) % NAZ; w = kf - int(kf)
    V = (np.arctan((1 - w) * hz20[k0] + w * hz20[k1]) < el - np.radians(0.3)).astype(np.float64)
    scl = S['scl'][t]; good = np.isin(scl, (4, 5, 7)) & (cosi > 0.15) & (V > 0)
    out = {}
    for b in B:
        r = S[b][t] * 1e-4 + OFF                      # BOA = DN/10000 (+ offset; see OFF)
        m = good & (e20 > 150) & (slope > 5) & np.isfinite(r) & (r > 0.003)
        bb, aa = np.polyfit(cosi[m], r[m], 1)
        # loop 1 used the regression C = a/b (Soenen): over this range ρ barely follows cos i at a 64–71° sun (b ≈ 0, even < 0 in
        # green/blue: forested shaded N slopes are darker AND greener — albedo anti-correlated with illumination), so a/b swung
        # 0.07 … 28 and over-corrected (high-pass corr with cos i +.03…+.09 → −.10…−.31, i.e. shading inverted). Physical C
        # instead: C = diffuse / beam-normal irradiance of a hazy summer noon (≈ .4 red, .55 green, .8 blue 【估】, T2C=)
        C = CPHYS[b]
        # loop 2 with that physical C still drove the corr to −.10…−.44: the ESA L2A product is already terrain-corrected by
        # Sen2Cor (DEM-based illumination in its BOA retrieval), so the residual shading is ~0 (corr +.07 red, ≈0 green/blue)
        # and any full SCS+C divides a shading that is not there. De-light = divide by the shading that IS left, measured:
        # β = slope of high-passed log ρ on high-passed (cos i·V + C·S) over the range, clipped ≥ 0 (a negative slope is the
        # albedo/aspect anti-correlation, not light), ρ' = ρ / exp(β·(shade − mean shade)); cast-shadowed pixels dropped.
        shade = cosi * V + C * sv20; hpf = lambda q: q - gaussian_filter(q, 10)
        lr = np.log(np.maximum(np.nan_to_num(r, nan=0.05), 1e-3)); X = hpf(shade)[m]; Y = hpf(lr)[m]
        beta = max(0.0, float(np.dot(X - X.mean(), Y - Y.mean()) / max(np.dot(X - X.mean(), X - X.mean()), 1e-9)))
        rc = r / np.exp(beta * (shade - float(shade[m].mean())))
        rc = np.clip(rc, r * 0.75, r * 1.35)
        out[b] = np.where(good & np.isfinite(r), rc, np.nan)
        hp = lambda q: q - gaussian_filter(np.nan_to_num(q, nan=float(np.nanmedian(q))), 10)
        mm = m & np.isfinite(rc)
        c0 = np.corrcoef(hp(np.log(np.maximum(r, 1e-3)))[mm], hp(cosi)[mm])[0, 1]; c1 = np.corrcoef(hp(np.log(np.maximum(rc, 1e-3)))[mm], hp(cosi)[mm])[0, 1]
        rows.append(dict(date=str(S['dates'][t]), band=b, beta=round(beta, 4), C_reg=round(float(aa / bb), 3) if abs(bb) > 1e-6 else None, sun_el=round(float(S['sun'][t][0]), 1), sun_az=round(float(S['sun'][t][1]), 1), C=round(float(C), 3), a=round(float(aa), 4), b=round(float(bb), 4), corr_before=round(float(c0), 3), corr_after=round(float(c1), 3), n=int(m.sum())))
    for b in B: S2b = out[b]; corr.append(S2b)
rep['scs_c'] = rows
for r in rows: print(r)
stack = np.stack(corr).reshape(len(S['dates']), 3, NZ, NX)
med = np.nanmedian(stack, axis=0)                  # (3, NZ, NX)
valid = np.all(np.isfinite(med), 0)
rep['s2_valid_mtn'] = float(valid[e20 > 150].mean())
# fill holes (cloud / shadow / no data) by a normalised gaussian of the valid neighbours
for c in range(3):
    v = np.where(valid, med[c], 0.0); wv = gaussian_filter(valid.astype(np.float64), 3); med[c] = np.where(valid, med[c], gaussian_filter(v, 3) / np.maximum(wv, 1e-6))
med = np.clip(np.nan_to_num(med, nan=0.05), 0.002, 1.0).transpose(1, 2, 0)

# ---------------------------------------------------------------- palette (face_col de-shaded exactly as the runtime does)
im = np.asarray(Image.open(os.path.join(D, face['tex'])).convert('RGB')).astype(np.float64) / 255
lin = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4); th, tw = lin.shape[:2]
ti = (np.arange(th) + 0.5) * (face['z1'] - face['z0']) / th / face['step']; tj = (np.arange(tw) + 0.5) * (face['x1'] - face['x0']) / tw / face['step']
TI, TJ = np.meshgrid(np.clip(ti, 0, face['nz'] - 1.001), np.clip(tj, 0, face['nx'] - 1.001), indexing='ij')
L1 = np.array([-0.55, 0.62, 0.2]); L1 /= np.linalg.norm(L1); L2 = np.array([0.55, 0.62, 0.2]); L2 /= np.linalg.norm(L2)
bl = lambda A: map_coordinates(A, [TI, TJ], order=1, mode='nearest')
x_, z_, eT = bl(gx0), bl(gz0), bl(GH) - WL; Ln = np.sqrt(x_ ** 2 + 1 + z_ ** 2); nn = np.stack([-x_ / Ln, 1 / Ln, -z_ / Ln], -1)
hs = 0.5 * np.clip(nn @ L1, 0, None) + 0.5 * np.clip(nn @ L2, 0, None)
wT = np.clip((eT - 120) / 200, 0, 1); wS = np.clip((190 - eT) / 80, 0, 1)
fac = (1 - wS) * np.maximum(1 + 1.4 * wT * (hs * 1.6 - 1), 0.25) + wS
sel = (wT > 0.5); sel[::1, :] &= ((np.add.outer(np.arange(th) * 7, np.arange(tw) * 13) & 15) == 0)
mf = float(np.sort(fac[sel])[sel.sum() // 2]) if sel.any() else 1.0
pal = lin / (fac / mf)[..., None]
rep['deshade_median'] = round(mf, 4)
# palette on the 20 m grid (area mean)
sig = 0.5 * T / 12.5
RI, RJ = np.meshgrid((np.arange(NZ) + 0.5) * T / ((face['z1'] - face['z0']) / th) - 0.5, (np.arange(NX) + 0.5) * T / ((face['x1'] - face['x0']) / tw) - 0.5, indexing='ij')
pal20 = np.stack([map_coordinates(gaussian_filter(pal[..., c], sig), [RI, RJ], order=1, mode='nearest') for c in range(3)], -1)

def lab(c):
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]); xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 216 / 24389, np.cbrt(np.maximum(xyz, 0)), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def unlab(L):
    fy = (L[..., 0] + 16) / 116; fx = fy + L[..., 1] / 500; fz = fy - L[..., 2] / 200
    inv = lambda f: np.where(f ** 3 > 216 / 24389, f ** 3, (116 * f - 16) / (24389 / 27))
    xyz = np.stack([inv(fx), inv(fy), inv(fz)], -1) * np.array([0.95047, 1.0, 1.08883])
    Mi = np.linalg.inv(np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])); return xyz @ Mi.T
SIG = float(os.environ.get('T2SIG', 1000)) / T
Lp, Ls = lab(np.clip(pal20, 0, 1)), lab(med)
GL = float(os.environ.get('T2GL', 1.5)); GC = float(os.environ.get('T2GC', 1.0))
lowp = np.stack([gaussian_filter(Lp[..., c], SIG) for c in range(3)], -1); lows = np.stack([gaussian_filter(Ls[..., c], SIG) for c in range(3)], -1)
# loop 2 (palette low-pass + S2 detail only) read as a flat hazy sheet: Sentinel-2's own detail over the range is L* σ 4.3 vs
# the palette's painted curvature 15.0 (the summer canopy is uniform; ESA L2A is terrain-corrected, so no shading either) —
# the reference stills' 'pale spurs, near-black gullies' is light + occlusion, which the live sun / JFA / SVF now supply
# only partly at the 76° gate sun. So the painted mid-band is kept at KP (L .6, chroma .5; TERRAIN.md P3: halve the painted
# gully darkening once SVF exists) and Sentinel-2's real < 1 km pattern is added on top.
# loop 2 (SwiftShader SA1/SP1/SH1: range local contrast main 6.51 → 4.98 at s2mtn 1, ref 8.99 — tr1 already removed the baked
# light's contrast, the .6 palette share took more): palette mid-band kept whole (L 1, chroma .7), S2 luminance detail × 1.5.
KPL = float(os.environ.get('T2KPL', 1.0)); KPC = float(os.environ.get('T2KPC', 0.7))
Lt = lowp + (Lp - lowp) * np.array([KPL, KPC, KPC]) + (Ls - lows) * np.array([GL, GC, GC])
Lt[..., 0] = np.clip(Lt[..., 0], 0, 100)
tgt = np.clip(unlab(Lt), 0, 1)
m2 = e20 > 150
rep['mix'] = dict(KPL=KPL, KPC=KPC, GL=GL, GC=GC, sigma_m=SIG * T)
rep['lab_mtn'] = dict(palette_mean=Lp[m2].mean(0).round(2).tolist(), palette_Lstd=round(float(Lp[m2][:, 0].std()), 2), s2_mean=Ls[m2].mean(0).round(2).tolist(), s2_Lstd=round(float(Ls[m2][:, 0].std()), 2),
                      target_mean=Lt[m2].mean(0).round(2).tolist(), target_Lstd=round(float(Lt[m2][:, 0].std()), 2),
                      hp_std_palette=round(float((Lp - lowp)[m2][:, 0].std()), 2), hp_std_s2=round(float((Ls - lows)[m2][:, 0].std()), 2))
print('lab', rep['lab_mtn'])
srgb = np.where(tgt <= 0.0031308, tgt * 12.92, 1.055 * np.power(tgt, 1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(D, 'tex', 'face_s2.webp'), quality=int(os.environ.get('T2Q', 90)), method=6)
# previews (local, not in the repo)
pv = lambda a: Image.fromarray((np.clip(np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.clip(a, 0, None), 1 / 2.4) - 0.055), 0, 1) * 255).astype(np.uint8))
PD = os.path.abspath(os.path.join(HERE, '..', '..'))
pv(np.clip(pal20, 0, 1)).save(os.path.join(PD, 'pv_palette20.jpg')); pv(np.clip(med * 1.0, 0, 1)).save(os.path.join(PD, 'pv_s2delit.jpg')); pv(tgt).save(os.path.join(PD, 'pv_target.jpg'))
raw = np.stack([np.nanmedian(S[b] * 1e-4 + OFF, 0) for b in B], -1); pv(np.clip(np.nan_to_num(raw, nan=0), 0, 1)).save(os.path.join(PD, 'pv_s2raw.jpg'))
Image.fromarray((svF * 255).astype(np.uint8)).save(os.path.join(PD, 'pv_svf.png'))
rep['sec'] = round(time.time() - t0, 1)
json.dump(rep, open(REP, 'w'), indent=1); print('done', rep['sec'])
