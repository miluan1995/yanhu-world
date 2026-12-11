"""Filter outer-city building footprints that encroach vehicular carriageways.

Runs inside pipeline/build_city.py right after PLAN keep-outs and before tile partitioning,
so both LOD0/LOD1/LOD2/band building meshes and plaza cutouts share the cleaned building list.
"""
import collections
import math

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

DEFAULT_WIDTH = dict(
    motorway=26, trunk=24, primary=20, secondary=16, tertiary=12,
    primary_link=8, secondary_link=8, trunk_link=8, motorway_link=8,
    tertiary_link=7, residential=7, unclassified=7, living_street=6,
)
CAR_CLASSES = set(DEFAULT_WIDTH.keys())


def _seg_dist(px, pz, ax, az, bx, bz):
    """Euclidean distance in XZ from point (px, pz) to segment (a, b)."""
    dx = bx - ax
    dz = bz - az
    l2 = dx * dx + dz * dz
    if l2 < 1e-9:
        return math.hypot(px - ax, pz - az)
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
    return math.hypot(px - (ax + t * dx), pz - (az + t * dz))


def _point_in_poly(px, pz, poly):
    """Ray-casting point-in-polygon check in XZ."""
    inside = False
    n = len(poly)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if (zi > pz) != (zj > pz):
            x_int = (xj - xi) * (pz - zi) / (zj - zi) + xi
            if px < x_int:
                inside = not inside
        j = i
    return inside


def road_carriageway_width(road_rec, plan=None, width_map=DEFAULT_WIDTH):
    """Return vehicular carriageway width in metres matching build_city.py street_prep(), or None."""
    t = road_rec.get('t') or {}
    c = t.get('highway')
    if c not in CAR_CLASSES:
        return None
    w = float(width_map.get(c, 7.0))
    if t.get('width'):
        try:
            w = max(2.0, min(60.0, float(str(t['width']).split()[0].replace('m', ''))))
        except ValueError:
            pass
    elif t.get('lanes') and c in ('primary', 'secondary', 'tertiary', 'trunk'):
        try:
            w = max(w * 0.5, int(t['lanes']) * 3.5 * (1 if t.get('oneway') == 'yes' else 2) + 2)
        except ValueError:
            pass
    if plan is not None:
        pr = plan.road(road_rec.get('id'))
        if pr is not None and pr.get('w_cw'):
            w = float(pr['w_cw'])
    return float(w)


def _poly_encroaches_segment(poly, x0, x1, z0, z1, ax, az, bx, bz, thr):
    """Return True if footprint polygon enters within thr metres of segment (a, b)."""
    if (
        max(ax, bx) + thr < x0
        or min(ax, bx) - thr > x1
        or max(az, bz) + thr < z0
        or min(az, bz) - thr > z1
    ):
        return False
    n = len(poly)
    for k in range(n):
        vx, vz = poly[k]
        nx, nz = poly[(k + 1) % n]
        if _seg_dist(vx, vz, ax, az, bx, bz) < thr:
            return True
        if _seg_dist((vx + nx) * 0.5, (vz + nz) * 0.5, ax, az, bx, bz) < thr:
            return True
    seg_len = math.hypot(bx - ax, bz - az)
    steps = max(1, int(math.ceil(seg_len / 4.0)))
    for k in range(steps + 1):
        u = k / steps
        if _point_in_poly(ax + (bx - ax) * u, az + (bz - az) * u, poly):
            return True
    return False


def filter_road_encroaching_buildings(
    buildings, osm_roads, lon0, lat0, mx, my,
    plan=None, margin=0.35, min_thr=1.0, cell_size=100.0,
    min_overlap_pct=1.0, audit_records=None,
):
    """Filter substantial carriageway overlaps; keep sub-1% slivers for manual review."""
    segs = []
    grid = {}
    max_thr = min_thr
    for r in osm_roads:
        w = road_carriageway_width(r, plan=plan)
        if w is None:
            continue
        raw_pts = r.get('p') or []
        if len(raw_pts) < 2:
            continue
        cls = (r.get('t') or {}).get('highway', 'unclassified')
        thr = max(min_thr, w * 0.5 - margin)
        max_thr = max(max_thr, thr)
        pts = [((lo - lon0) * mx, -(la - lat0) * my) for lo, la in raw_pts]
        pad = thr + 2.0
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            si = len(segs)
            segs.append((ax, az, bx, bz, thr, cls, r.get('id'), w))
            gx0 = int(math.floor((min(ax, bx) - pad) / cell_size))
            gx1 = int(math.floor((max(ax, bx) + pad) / cell_size))
            gz0 = int(math.floor((min(az, bz) - pad) / cell_size))
            gz1 = int(math.floor((max(az, bz) + pad) / cell_size))
            for gx in range(gx0, gx1 + 1):
                for gz in range(gz0, gz1 + 1):
                    grid.setdefault((gx, gz), []).append(si)

    kept = []
    by_cls = collections.Counter()
    review_by_cls = collections.Counter()
    dropped = 0
    review_kept = 0
    review_invalid = 0
    for b in buildings:
        poly = b.get('p') or []
        if len(poly) < 3:
            kept.append(b)
            continue
        xs = [q[0] for q in poly]
        zs = [q[1] for q in poly]
        x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
        gx0 = int(math.floor((x0 - max_thr) / cell_size))
        gx1 = int(math.floor((x1 + max_thr) / cell_size))
        gz0 = int(math.floor((z0 - max_thr) / cell_size))
        gz1 = int(math.floor((z1 + max_thr) / cell_size))
        seen = set()
        hit_segments = []
        for gx in range(gx0, gx1 + 1):
            for gz in range(gz0, gz1 + 1):
                for si in grid.get((gx, gz), ()):
                    if si in seen:
                        continue
                    seen.add(si)
                    ax, az, bx, bz, thr, cls, road_id, road_width = segs[si]
                    if _poly_encroaches_segment(poly, x0, x1, z0, z1, ax, az, bx, bz, thr):
                        hit_segments.append((ax, az, bx, bz, thr, cls, road_id, road_width))
        if not hit_segments:
            kept.append(b)
            continue

        poly_geom = Polygon(poly)
        if not poly_geom.is_valid or poly_geom.area <= 1e-6:
            review_invalid += 1
            kept.append(b)
            if audit_records is not None:
                audit_records.append({
                    'building_index': b.get('i'),
                    'building_id': b.get('id') or ('C%d' % b.get('i', -1)),
                    'center_x_m': round(float(b.get('x', (x0 + x1) * 0.5)), 2),
                    'center_z_m': round(float(b.get('z', (z0 + z1) * 0.5)), 2),
                    'area_m2': round(float(b.get('a', 0.0)), 2),
                    'height_m': round(float(b.get('h', 0.0)), 2),
                    'source': b.get('src') or b.get('source') or b.get('s'),
                    'decision': 'keep_review_invalid_polygon',
                    'reason': 'invalid_or_zero_area_footprint',
                    'footprint_xz': [[round(float(q[0]), 2), round(float(q[1]), 2)] for q in poly],
                })
            continue

        lines = [LineString([(s[0], s[1]), (s[2], s[3])]) for s in hit_segments]
        road_buffers = [line.buffer(s[4]) for line, s in zip(lines, hit_segments)]
        road_buffer_union = unary_union(road_buffers)
        overlap = poly_geom.intersection(road_buffer_union)
        overlap_area = float(overlap.area)
        overlap_pct = 100.0 * overlap_area / float(poly_geom.area)
        min_distances = [poly_geom.distance(line) for line in lines]
        nearest_i = min(range(len(lines)), key=lambda i: min_distances[i])
        ax, az, bx, bz, thr, hit_cls, road_id, road_width = hit_segments[nearest_i]
        center_x = float(b.get('x', (x0 + x1) * 0.5))
        center_z = float(b.get('z', (z0 + z1) * 0.5))
        decision = 'drop' if overlap_pct >= min_overlap_pct else 'keep_review_low_overlap'

        if decision == 'drop':
            dropped += 1
            by_cls[hit_cls] += 1
        else:
            kept.append(b)
            review_kept += 1
            review_by_cls[hit_cls] += 1

        if audit_records is not None:
            audit_records.append({
                'building_index': b.get('i'),
                'building_id': b.get('id') or ('C%d' % b.get('i', -1)),
                'center_x_m': round(center_x, 2),
                'center_z_m': round(center_z, 2),
                'area_m2': round(float(b.get('a', poly_geom.area)), 2),
                'height_m': round(float(b.get('h', 0.0)), 2),
                'source': b.get('src') or b.get('source') or b.get('s'),
                'road_osm_id': road_id,
                'road_class': hit_cls,
                'road_width_m': round(float(road_width), 2),
                'buffer_threshold_m': round(float(thr), 2),
                'centerline_distance_m': round(_seg_dist(center_x, center_z, ax, az, bx, bz), 2),
                'minimum_footprint_distance_m': round(float(min(min_distances)), 3),
                'buffer_overlap_area_m2': round(overlap_area, 3),
                'buffer_overlap_pct': round(overlap_pct, 5),
                'decision': decision,
                'building_bbox_xz': [round(x0, 2), round(z0, 2), round(x1, 2), round(z1, 2)],
                'footprint_xz': [[round(float(q[0]), 2), round(float(q[1]), 2)] for q in poly],
                'matched_road_segment_xz': [[round(ax, 2), round(az, 2)], [round(bx, 2), round(bz, 2)]],
                'matched_road_segments_xz': [
                    {
                        'road_osm_id': seg[6],
                        'road_class': seg[5],
                        'road_width_m': round(float(seg[7]), 2),
                        'buffer_threshold_m': round(float(seg[4]), 2),
                        'coordinates_xz': [[round(float(seg[0]), 2), round(float(seg[1]), 2)], [round(float(seg[2]), 2), round(float(seg[3]), 2)]],
                    }
                    for seg in hit_segments
                ],
                'matched_road_segment_count': len(hit_segments),
                'reason': 'carriageway_buffer_overlap' if decision == 'drop' else 'sub_1pct_overlap_keep_for_review',
            })

    stats = {
        'total': len(buildings),
        'dropped': dropped,
        'kept': len(kept),
        'review_kept': review_kept,
        'review_invalid': review_invalid,
        'min_overlap_pct': float(min_overlap_pct),
        'by_cls': dict(by_cls),
        'review_by_cls': dict(review_by_cls),
    }
    return kept, stats
