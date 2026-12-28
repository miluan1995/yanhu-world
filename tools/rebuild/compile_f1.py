#!/usr/bin/env python3
"""Compile a read-only, experimental F1 world manifest from real repo inputs.

The old GLBs are imported as comparison assets, not certified replicas.
Unverified claims never become verified fields. No production data is edited.
"""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import struct
from collections import Counter

ROOT = Path(__file__).resolve().parents[2]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def unique(rows, field, label):
    out = {}
    for row in rows:
        key = row.get(field)
        require(isinstance(key, str) and key and key not in out,
                f'{label}: missing or duplicate {field}: {key}')
        out[key] = row
    return out


def polygon(points):
    require(isinstance(points, list) and len(points) >= 3, 'invalid polygon')
    require(all(isinstance(p, list) and len(p) == 2 and
                all(isinstance(v, (int, float)) and math.isfinite(v) for v in p)
                for p in points), 'invalid polygon coordinate')
    require(len({tuple(p) for p in points}) >= 3, 'degenerate polygon')
    area = abs(sum(a[0]*b[1] - b[0]*a[1]
                   for a, b in zip(points, points[1:] + points[:1]))) / 2
    require(area > 0.01, 'degenerate polygon area')
    return area


def coordinate(frame, x, z):
    lon, lat = frame['origin_wgs84']
    return [round(lon + x / frame['mx'], 8), round(lat - z / frame['my'], 8)]


def checked_glb(blocks, filename):
    require(isinstance(filename, str) and Path(filename).name == filename
            and filename.endswith('.glb'), 'unsafe GLB filename')
    path = blocks / filename
    raw = path.read_bytes()
    require(len(raw) >= 20, f'{filename}: truncated GLB')
    magic, version, total, chunk_len, chunk_type = struct.unpack_from('<4sIII4s', raw)
    require(magic == b'glTF' and version == 2 and total == len(raw)
            and chunk_type == b'JSON' and 20 + chunk_len <= total,
            f'{filename}: bad GLB envelope')
    data = json.loads(raw[20:20+chunk_len])
    require(data.get('asset', {}).get('version') == '2.0', f'{filename}: wrong asset version')
    return dict(file='streets/blocks/'+filename, bytes=len(raw),
                sha256=hashlib.sha256(raw).hexdigest()), data


def compile_world(root, streets, only=None):
    data = root/'app/public/data'
    spec_path = root/'tools/streets/F1.json'
    muse_path = root/'tools/streets/muse_F1.json'
    plan_path = root/'data/plan/plan.geojson'
    paths = [data/'world.json', data/'buildings.json', data/'facades.json',
             data/'roads.json', spec_path, muse_path, plan_path]
    source = {str(p.relative_to(root)): digest(p) for p in paths}
    world, raw_buildings, facades, roads, spec, muse, plan = map(read_json, paths)
    frame = plan['frame']
    require(frame['origin_wgs84'] == [world['origin']['lon'], world['origin']['lat']],
            'plan/world coordinate origin mismatch')
    require(frame['mx'] > 0 and frame['my'] > 0, 'invalid coordinate scale')
    # Legacy unmatched footprints may have null IDs; quarantine rather than
    # invent identifiers or let a dict silently overwrite them.
    unidentified = [i for i,row in enumerate(raw_buildings['b']) if not row.get('id')]
    b = unique([row for row in raw_buildings['b'] if row.get('id')], 'id', 'identified buildings')
    indices = {row['id']: i for i, row in enumerate(raw_buildings['b']) if row.get('id')}
    require(facades['city']['n'] == len(raw_buildings['b']), 'facade/building count mismatch')
    claim = unique(muse['buildings'], 'footprint_id', 'Muse')
    ids = spec['ids']
    evidence_path = root/'tools/rebuild/f1_public_evidence.json'
    observations = {}
    if evidence_path.exists():
        public = read_json(evidence_path)
        require(public.get('schema') == 'yanhu-f1-public-observations/v1', 'bad public observation schema')
        observations = unique(public['records'], 'id', 'public observations')
        require(set(observations) <= set(ids), 'public observation outside F1 scope')
        source[str(evidence_path.relative_to(root))] = digest(evidence_path)
    require(len(set(ids)) == len(ids), 'duplicate F1 target IDs')
    require(set(ids) <= b.keys(), 'unknown F1 footprint')
    require(set(ids) == claim.keys(), 'F1/Muse ID mismatch')

    street_index = read_json(streets/'streets.json')
    block_file = streets/'blocks/F1.json'
    block_info = read_json(block_file)
    rendered = unique(block_info['buildings'], 'footprint_id', 'GLB metadata')
    segments = unique([s for s in street_index['blocks'] if s['block']=='F1'],
                      'id', 'street segments')
    require(set(ids) == rendered.keys(), 'generated metadata ID mismatch')
    ownership = {}
    for sid, seg in segments.items():
        require(len(seg['ids']) == seg['n'], f'{sid}: building count mismatch')
        for fid in seg['ids']:
            require(fid not in ownership, f'{fid}: multiple segment owners')
            require(fid in b and fid in rendered, f'{fid}: unknown generated ID')
            require(rendered[fid]['segment'] == sid and rendered[fid]['index'] == indices[fid],
                    f'{fid}: metadata identity mismatch')
            ownership[fid] = sid
    require(set(ownership) == set(ids), 'segment ownership coverage mismatch')
    require(not only or only in segments, f'unknown segment: {only}')
    chosen = [only] if only else sorted(segments)
    compiled = []
    buildings = []
    for sid in chosen:
        seg = segments[sid]
        lod0, gl0 = checked_glb(streets/'blocks', seg['file'])
        lod1, gl1 = checked_glb(streets/'blocks', seg['lod1'])
        extras = [n.get('extras', {}) for n in gl0.get('nodes', [])]
        model_ids = Counter(e['footprint_id'] for e in extras if 'footprint_id' in e)
        require(model_ids == Counter(seg['ids']), f'{sid}: LOD0 node IDs mismatch')
        require(any(n.get('extras', {}).get('segment') == sid and
                    n['extras'].get('lod') == 1 for n in gl1.get('nodes', [])),
                f'{sid}: LOD1 segment metadata mismatch')
        for desc, count_key, bytes_key in ((lod0,'tris_lod0','bytes'),(lod1,'tris_lod1','bytes_lod1')):
            require(desc['bytes'] == seg[bytes_key], f'{sid}: manifest length mismatch')
            desc['triangles_reported'] = seg[count_key]
        compiled.append(dict(id=sid, bbox_xz_m=seg['bbox'], building_ids=seg['ids'],
                             lods={'0':lod0,'1':lod1}, ownership='segment'))
        for fid in seg['ids']:
            raw, m, display = b[fid], claim[fid], rendered[fid]
            p = raw['p']
            area = polygon(p)
            require(math.isfinite(raw['h']) and raw['h'] > 0 and math.isfinite(raw['y']),
                    f'{fid}: invalid height/base')
            center = [sum(v[0] for v in p)/len(p),sum(v[1] for v in p)/len(p)]
            tags = m.get('flags', [])
            status = 'conflict_unresolved' if '【待确认】' in tags else 'unverified_estimate'
            # Independent evidence is not present in this source pack. Do not
            # promote Muse labels, POI hints, or the rendered model to ground truth.
            def unknown(candidate=None):
                return {'verified_value':None, 'status':status, 'candidate':candidate,
                        'source_url_hint':m.get('source_url') or None}

            buildings.append(dict(
                id=fid, segment=sid, legacy_source_index=indices[fid], center_wgs84=coordinate(frame,*center),
                fields={
                    'footprint':{'source_value_xz_m':p, 'source_value_wgs84':[coordinate(frame,*v) for v in p],
                                 'area_m2':round(area,2),'verified_value':None,
                                 'status':'source_derived_unverified','source':'buildings.json'},
                    'base_y_m':{'source_value':raw['y'],'verified_value':None,'status':'source_derived_unverified'},
                    'height_m':{**unknown(m.get('height_m')), 'source_value':raw['h']},
                    'identity':unknown(m.get('name')), 'floors':unknown(m.get('floors')),
                    'facade':unknown(m.get('facade')), 'roof':unknown(m.get('roof')),
                },
                independent_observations=[observations[fid]] if fid in observations else [],
                collision={'polygon_xz_m':p, 'source':'footprint', 'status':'candidate'},
                legacy_render={'floors':display['floors'],'height_m':display['height_m'],
                               'style':display['style'],'shop':display['shop'],'roof':display['roof'],
                               'source_flags':tags},
            ))
    paths_road = []
    for road in roads:
        if road.get('n') not in spec['osm_names']:
            continue
        paths_road.append(dict(id=road['id'], name=road['n'], centerline_xz_m=road['p'],
                               centerline_wgs84=[coordinate(frame,*q) for q in road['p']],
                               width_m_candidate=road['w'], width_verified_m=None,
                               oneway=road.get('oneway'), status='source_derived_unverified'))
    require(paths_road, 'missing F1 road geometry')
    return {
        'schema':'yanhu-world-slice/v1', 'scope':only or 'F1', 'frame':frame,
        'source_hashes':source,
        'quarantined_legacy_source_indices':unidentified,
        'generated_manifest_sha256':digest(streets/'streets.json'),
        'generated_block_metadata_sha256':digest(block_file),
        'acceptance':{'geometric_linkage':'validated_id_ownership_and_glb_metadata',
                      'real_world_verification':'not_passed',
                      'collision_and_render':'not_tested_by_compiler'},
        'summary':{'buildings':len(buildings),'segments':len(compiled),
                   'verified_identity':0,'unverified_estimates':sum('【估】' in x['legacy_render']['source_flags'] for x in buildings),
                   'unresolved_conflicts':sum('【待确认】' in x['legacy_render']['source_flags'] for x in buildings),
                   'independent_observation_ids':sum(bool(x['independent_observations']) for x in buildings),
                   'source_url_hints':sum(bool(x['fields']['identity']['source_url_hint']) for x in buildings)},
        'segments':compiled, 'roads':paths_road, 'buildings':buildings,
    }


def write_evidence_csv(path, compiled):
    with path.open('w', newline='', encoding='utf-8-sig') as f:
        cols = ['id','segment','longitude','latitude','identity_candidate','source_url_hint',
                'identity_verified','floors_verified','height_m_verified','facade_photo_ref',
                'roof_photo_ref','evidence_date','review_status']
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for b in compiled['buildings']:
            i = b['fields']['identity']
            w.writerow(dict(id=b['id'],segment=b['segment'],longitude=b['center_wgs84'][0],
                            latitude=b['center_wgs84'][1],identity_candidate=i['candidate'],
                            source_url_hint=i['source_url_hint'],review_status=i['status']))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--streets', type=Path, default=ROOT/'app/public/data/streets')
    p.add_argument('--segment', help='e.g. F1_d; default all F1')
    p.add_argument('--out', type=Path, required=True)
    args = p.parse_args()
    compiled = compile_world(ROOT, args.streets, args.segment)
    args.out.mkdir(parents=True,exist_ok=True)
    (args.out/'world-slice.json').write_text(json.dumps(compiled, ensure_ascii=False, sort_keys=True,
                                                      separators=(',',':'))+'\n',encoding='utf-8')
    write_evidence_csv(args.out/'evidence-collection.csv',compiled)
    print(json.dumps(compiled['summary'],ensure_ascii=False))


if __name__ == '__main__':
    main()
