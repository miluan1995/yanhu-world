#!/usr/bin/env python3
"""gen_shots.py: regenerate tools/cine/shots.json from the world data, so every camera number can be traced.

usage: python3 tools/cine/gen_shots.py [--out tools/cine/shots.json]

Frame: the app's world frame (app/public/data/world.json "frame"): x east m, y up m (relative to the 钟楼 origin
elevation 362.75 m), z SOUTH m. As local ENU that is E = x, N = -z, U = y. Origin 运城钟楼 110.99099E 35.01529N.

Inputs (read only): app/public/data/landmarks.json (钟楼 pose, for the zl_* shots and the ?cam= fallback),
app/public/data/saltlake/causeway.json (跨湖大道 / 盐湖大道 centre line `cl`, deck heights `y`, water level `wl`),
app/public/data/saltlake/features.json (观景平台 edge + 彩虹门 arch).

Camera rule (Blender previs method, scenario-labs/skills, MIT): full-frame sensor 36 x 24 mm, 16:9 frame height
20.25 mm. Vertical FOV = 2 atan(20.25 / 2f). Distance for a framing: d = visible height (m) x f (mm) / 20.25 mm.
Every number marked 【估】 is an estimate until the camera solve against the reference stills is done.
"""
import argparse, json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, '..', '..', 'app', 'public', 'data'))
SENSOR_W, SENSOR_H169 = 36.0, 20.25


def vfov(f):
    return math.degrees(2 * math.atan(SENSOR_H169 / (2 * f)))


def r(v, n=2):
    return [round(float(x), n) for x in v]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(HERE, 'shots.json'))
    a = ap.parse_args()
    L = [l for l in json.load(open(os.path.join(DATA, 'landmarks.json'))) if l['kind'] == 'zhonglou'][0]
    cw = json.load(open(os.path.join(DATA, 'saltlake', 'causeway.json')))
    F = json.load(open(os.path.join(DATA, 'saltlake', 'features.json')))
    cl, cy, WL = cw['cl'], cw['y'], cw['wl']
    deck = cw['deck']

    # chainage table along the centre line (N → S)
    S = [0.0]
    for i in range(1, len(cl)):
        S.append(S[-1] + math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]))

    def at(s, lat=0.0):
        """(x, y_deck, z) at chainage s, lat metres to the RIGHT of travel (N→S travel: right = west-ish)."""
        s = max(0.0, min(S[-1], s))
        i = next(k for k in range(1, len(S)) if S[k] >= s)
        t = (s - S[i - 1]) / ((S[i] - S[i - 1]) or 1)
        x = cl[i - 1][0] + (cl[i][0] - cl[i - 1][0]) * t
        z = cl[i - 1][1] + (cl[i][1] - cl[i - 1][1]) * t
        y = cy[i - 1] + (cy[i] - cy[i - 1]) * t if len(cy) == len(cl) else deck
        dx, dz = cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]
        n = math.hypot(dx, dz) or 1
        dx, dz = dx / n, dz / n
        rx, rz = -dz, dx                     # right-hand side in x-east / z-south
        return x + rx * lat, y, z + rz * lat, math.atan2(dx, dz)

    # 钟楼-local (x ⟂ 盬街, z along 盬街 south, y up) → world, same transform as main.js ?cam=
    c, s_ = math.cos(L['rot']), math.sin(L['rot'])

    def zl(x, y, z):
        return [L['x'] + x * c + z * s_, L['y'] + y, L['z'] - x * s_ + z * c]

    pe, ww = F['platform']['edge'], F['platform']['w']
    pcx, pcz = pe[0] + ww[0] * 25, pe[1] + ww[1] * 25
    ax, az = F['arch']['x'], F['arch']['z']

    def still(id_, title, pos, tgt, f, ref, note, query=None, subject=None):
        return {'id': id_, 'title': title, 'kind': 'still', 'status': '【估】', 'camera': {
            'pos': r(pos), 'target': r(tgt), 'focal_mm': f, 'sensor_mm': SENSOR_W, 'vfov_deg': round(vfov(f), 2)},
            't_start': 0.0, 't_end': 0.0, 'app_query': query or {'sl': '1', 't': 'noon', 'gi': '0', 'w': 'clear'},
            'reference': ref, 'subject': subject, 'notes': note}

    Y = lambda p: [p[0], p[1], p[2]]
    c0 = at(150); c1 = at(900)
    shots = [
        still('yj00', '观景台 + 跨湖大道路口 (NW steep oblique)', [pcx - 60, WL + 160, pcz - 180], [pcx + 40, WL, pcz + 30], 24,
              'yj_00_5.jpg', 'From saltlake-r1 shots.py "junction". ~160 m up, pitch ≈ -37°. 【估】'),
        still('yj02', '跨湖大道 straight ahead to the south shore', [c0[0], WL + 90, c0[2]], [c1[0], WL - 40, c1[2]], 24,
              'yj_02_6.jpg', 'saltlake-r1 "causeway" (was matched to yj_03_4; 02_6 is the same set-up). ~90 m up over the axis, pitch ≈ -10°. 【估】'),
        still('yj04', '高位斜俯: platform near, 七彩 dyke road + pond grid beyond (ENE)', [pcx - 190, WL + 230, pcz + 300],
              [pcx + 170, WL - 10, pcz - 330], 24, 'yj_04_6.jpg', 'saltlake-r1 "aerial" (matched to yj_05_6; 04_6 same set-up). 【估】'),
        still('yj07', 'causeway + pond grid, lower', [at(500, 80)[0], WL + 120, at(500, 80)[2]],
              [at(1100, -150)[0], WL - 20, at(1100, -150)[2]], 24, 'yj_07_6.jpg',
              'New estimate: ~120 m up, 80 m west of the axis, looking SSE-ish across to the east ponds. Needs the camera solve. 【估】'),
        still('yj10', 'platform + arch close, lower, more horizon', [pcx - 40, WL + 60, pcz - 70], [pcx + 20, WL, pcz + 15], 24,
              'yj_10_0.jpg', 'Same side as yj00 but ~60 m up, pitch ≈ -30° (TARGET.md). 【估】'),
        still('yj14', 'platform from the W over the mirror water, arch + city on the N horizon', [pcx - 150, WL + 38, pcz + 40],
              [ax + 20, WL + 8, az - 40], 24, 'yj_14_5.jpg', 'saltlake-r1 "platform". ~38 m up, pitch ≈ -10°. 【估】'),
        still('zl_top', '钟楼 high oblique (v18 0:21–1:21 reference)', zl(0, 75, -40), zl(0, 12, 0), 24, None,
              'No target still committed for 钟楼; reference is the user aerial video v18 (local only). ~75 m up, 40 m north of the tower, pitch ≈ -57°. 【估】',
              query={'t': 'noon', 'gi': '1', 'w': 'clear'}),
    ]
    # zl_orbit: 360° in 24 s, r 55 m, 32 m up, aim at 15 m (mid roof)
    keys = []
    for k in range(25):
        th = 2 * math.pi * k / 24
        keys.append({'t': round(k, 3), 'pos': r(zl(55 * math.sin(th), 32, -55 * math.cos(th))), 'target': r(zl(0, 15, 0)), 'focal_mm': 24})
    shots.append({'id': 'zl_orbit', 'title': '钟楼 orbit (v18 reference; night A/B vs v03 1:36–2:21)', 'kind': 'move', 'status': '【估】',
                  'camera': {'pos': keys[0]['pos'], 'target': keys[0]['target'], 'focal_mm': 24, 'sensor_mm': SENSOR_W, 'vfov_deg': round(vfov(24), 2)},
                  't_start': 0.0, 't_end': 24.0, 'interp': 'catmull', 'path': keys,
                  'app_query': {'t': 'noon', 'gi': '1', 'w': 'clear'}, 'reference': None,
                  'subject': {'id': 'zhonglou', 'min_width_px_1080p': 300}, 'notes': 'Radius 55 m, 32 m up, 15°/s. Speed 【估】; keys every 1 s (15°), Catmull-Rom.'})

    # ---------- 开机CG draft (≈30 s): e-bike on 盐湖大道, N → S ----------
    V, S0, LANE = 7.0, 60.0, 9.5        # 25 km/h (GB 17761 e-bike cap); start chainage; right outer lane 【估】
    def rider(t):
        x, y, z, h = at(S0 + V * t, LANE)
        return x, y, z, h
    track = [{'t': round(t / 2, 2), 'pos': r(rider(t / 2)[:3]), 'heading_rad': round(rider(t / 2)[3], 4)} for t in range(0, 61)]

    def move(id_, title, t0, t1, cam_fn, f_fn, note, min_w, dt=0.5):
        keys, t = [], t0
        while t <= t1 + 0.75 + 1e-9:      # keys run past the cut (blockout rule) so the camera never settles on it
            p, g = cam_fn(t)
            keys.append({'t': round(t, 3), 'pos': r(p), 'target': r(g), 'focal_mm': round(f_fn(t), 2)})
            t += dt
        return {'id': id_, 'title': title, 'kind': 'move', 'status': '【估】 draft', 'camera': {
            'pos': keys[0]['pos'], 'target': keys[0]['target'], 'focal_mm': keys[0]['focal_mm'], 'sensor_mm': SENSOR_W,
            'vfov_deg': round(vfov(keys[0]['focal_mm']), 2)}, 't_start': t0, 't_end': t1, 'interp': 'linear', 'path': keys,
            'app_query': {'sl': '1', 't': 'noon', 'gi': '0', 'w': 'clear', 'season': 'summer'},
            'reference': None, 'subject': {'id': 'ebike', 'track': 'ebike', 'min_width_px_1080p': min_w}, 'notes': note}

    def cg01(t):
        s = S0 + V * t; x, y, z, _ = at(s + 7.0, LANE - 2.0); rx, ry, rz, _ = rider(t)
        return [x, y + 1.1, z], [rx, ry + 1.0, rz]
    def cg02(t):
        s = S0 + V * t; x, y, z, _ = at(s - 6.0, LANE); gx, gy, gz, _ = at(s + 8.0, LANE)
        return [x, y + 2.2, z], [gx, gy + 1.2, gz]
    def cg03(t):
        s = S0 + V * t; x, y, z, _ = at(s, LANE + 14.0); rx, ry, rz, _ = rider(t)
        return [x, y + 5.0, z], [rx, ry + 1.0, rz]
    cam04 = at(S0 + V * 19.5 + 34, LANE + 70.0)
    def cg04(t):
        rx, ry, rz, _ = rider(t)
        return [cam04[0], WL + 6.0, cam04[2]], [rx, ry + 1.0, rz]
    e0 = at(140, 0); e1 = at(150, 0); far = at(900, 0)
    def cg05(t):
        u = min(1.0, max(0.0, (t - 22) / 8)); u = u * u * (3 - 2 * u)            # smoothstep ease (closed form in t)
        rx, ry, rz, _ = rider(t)
        p = [e0[0] + (e1[0] - e0[0]) * u, (e0[1] + 12) + ((WL + 90) - (e0[1] + 12)) * u, e0[2] + (e1[2] - e0[2]) * u]
        g = [rx + (far[0] - rx) * u, (ry + 1.0) + ((WL - 40) - (ry + 1.0)) * u, rz + (far[2] - rz) * u]
        return p, g

    cg = [
        move('cg01_lowlead', 'Camera car 7 m ahead, 1.1 m, 28 mm, looking back at the rider', 0, 6, cg01, lambda t: 28,
             'scenario blockout ex.2 shot 1: a distant first shot loses the vehicle scale. 2 m toward the median for a 3/4 view '
             '(head-on width 0.7 m would be ~149 px at 1080p, under 170). Expected subject ≈ 1.2 m wide at 7.1 m → ≈ 260 px. '
             'Speed cue: real lamps every 35.9 m (causeway.json lamp_spacing) and trees every 7 m (the example used 25 m poles).', 170),
        move('cg02_chase', 'Chase cam 6 m behind, 2.2 m up, 35 mm', 6, 12, cg02, lambda t: 35,
             'Like the app third-person cam but locked (no lerp). Subject ≈ 0.7 m wide from behind at 6 m → ≈ 210 px.', 170),
        move('cg03_side', 'High side tracking, 14 m right of the rider (west belt/crest), 5 m up, 50 mm, LINEAR', 12, 17, cg03, lambda t: 50,
             'Keys LINEAR at the rider speed (blockout ex.2 shot 2). Tree rows at 13.5–16.5 m lateral sit between camera and rider: '
             'intended trunk wipes, but run the occlusion check (ray to rider head) before approving. Side-on 1.8 m at 14.5 m → ≈ 330 px.', 170),
        move('cg04_wide', 'Wide from the west mirror lake, 6 m above the water, 35 mm, slow pan with the rider', 17, 22, cg04, lambda t: 35,
             'Signature 天空之镜 shot: causeway + its reflection. Rider ≈ 75 m away → ≈ 45 px (establishing, min 30 px).', 30),
        move('cg05_aerial', 'Rise and tilt-up reveal to the 屿境 yj02 framing (90 m up, 24 mm)', 22, 30, cg05, lambda t: 28 - 4 * min(1, max(0, (t - 22) / 8)),
             'Ends exactly on shot yj02 (屿境 盐湖公路 causeway frame). Focal eases 28 → 24 mm over 8 s (0.02 mm/frame at 24 fps, under the 0.5 mm/frame audit limit). '
             'Rider shrinks below the min after ~t 25 s by design; gate subject width only for t < 25 s.', 40),
    ]
    out = {
        'schema': 'yanhu-world/tools/cine/shots.schema.json',
        'version': 1,
        'frame': {'name': 'world', 'axes': 'x east m, y up m (relative to origin elevation), z SOUTH m; local ENU = (x, -z, y)',
                  'origin': {'lon': 110.99099, 'lat': 35.01529, 'elev_m': 362.75, 'name': '运城钟楼'}},
        'camera_model': {'sensor_mm': [36, 24], 'frame_height_169_mm': 20.25,
                         'vfov': '2*atan(20.25/(2*focal_mm)) — three.js PerspectiveCamera.fov is vertical',
                         'distance_rule': 'd_m = visible_height_m * focal_mm / 20.25  (full body 2.2 m, medium 1.0 m, close-up 0.4 m); same framing at a new focal: d2 = d1 * f2 / f1'},
        'defaults': {'fps': 24, 'size': [1920, 1080], 'warmup_frames': 8},
        'light': {'date_beijing': '2025-08-28', 'time_beijing': '14:00', 'note': '屿境 target: summer, soft high sun under thin cloud 【估】. Render mode must not read the real clock.'},
        'tracks': {'ebike': {'along': 'saltlake/causeway.json cl (跨湖大道 / 盐湖大道), N→S', 'speed_mps': V, 's0_m': S0,
                             'lane_offset_m': LANE, 'lane_note': 'right outer lane 【估】 (no lane data yet)', 'keys': track}},
        'sequences': {'opening_cg': {'title': '开机CG draft ≈30 s', 'shots': [s['id'] for s in cg], 'cuts_s': [6, 12, 17, 22],
                                     'duration_s': 30, 'status': 'draft 【估】: approve 12 stills before animating'}},
        'shots': shots + cg,
    }
    with open(a.out, 'w') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print('wrote', a.out, len(out['shots']), 'shots')


if __name__ == '__main__':
    main()
