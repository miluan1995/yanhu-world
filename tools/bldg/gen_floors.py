#!/usr/bin/env python3
# module-m4 (user 12-05 15:01): one editable table of floors + storey height per building, keyed by the stable footprint id
# of app/public/data/buildings.json. Written once from the CURRENT values (height kept within 1.5 mm), then hand-edited:
#   "B01234": [floors, storey_m]            height = floors × storey
#   "B01234": [floors, storey_m, ground_m]  shop buildings: height = ground + (floors − 1) × storey (ground = 底商 storey)
# main.js reads it at load (?bfl=0 ignores it); change a number, reload → that building is rebuilt with the new height and its
# facade grid (windows / balconies / AC per storey). Floors may be fractional here only because the source heights are
# GloBFP/OSM metres; put whole numbers when you edit. Re-running this script overwrites your edits — don't, edit the JSON.
import json, os
D = os.path.join(os.path.dirname(__file__), '../../app/public/data')
B = json.load(open(f'{D}/buildings.json'))['b']; F = json.load(open(f'{D}/facades.json'))
C = F['city']; GH = {0: 4.2, 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0, 7: 5.0}
out = {}
for i, b in enumerate(B):
    if b.get('f') == 'zl13' or C['n'] != len(B): continue
    s = int(C['s'][i], 36); st = F['styles'][str(s)]; shop = C['shop'][i] == '1'
    fl = st['floor'] or max(2.5, b['h']); h = b['h']
    lv = (C.get('lv') or {}).get(str(i))
    sb = shop and s != 6; g = GH.get(s, 4.2)
    if lv: h = g + (lv - 1) * fl if sb else lv * fl
    bid = b.get('id') or f'N{i:05d}'   # 22 hand-placed 'default' boxes have no footprint id → index id (same rule as main.js)
    if sb and h > g + 0.5: out[bid] = [round(1 + (h - g) / fl, 3), fl, g]
    else: out[bid] = [round(h / fl, 3), fl]
json.dump({'_doc': 'floors + storey height per building id (module-m4). [floors, storey_m] or [floors, storey_m, ground_m]; edit numbers, reload. tools/bldg/gen_floors.py', 'b': out},
          open(f'{D}/bldg_floors.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), os.path.getsize(f'{D}/bldg_floors.json'))
