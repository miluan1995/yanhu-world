#!/usr/bin/env python3
"""Blender CLI: generate one real or synthetic Yanhu building asset."""
import argparse, json, sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from yanhu_building_kit.data_loader import load_building_record
from yanhu_building_kit.schema import BuildingRecord
from yanhu_building_kit.archetypes import build_archetype
from yanhu_building_kit.validator import validate_asset
from yanhu_building_kit.exporter import export_glb

def args_after_double_dash():
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p=argparse.ArgumentParser()
    p.add_argument("--building-id",required=True);p.add_argument("--buildings",default="app/public/data/buildings.json")
    p.add_argument("--facades",default="app/public/data/facades.json");p.add_argument("--floors",default="app/public/data/bldg_floors.json")
    p.add_argument("--preset");p.add_argument("--out-dir",required=True);p.add_argument("--export-glb",action="store_true")
    p.add_argument("--synthetic",action="store_true");p.add_argument("--archetype")
    p.add_argument("--width",type=float);p.add_argument("--depth",type=float);p.add_argument("--height",type=float)
    p.add_argument("--floors-count",type=float,default=1);p.add_argument("--seed",type=int,default=1)
    return p.parse_args(argv)

def main():
    import bpy
    a=args_after_double_dash();out=Path(a.out_dir);out.mkdir(parents=True,exist_ok=True)
    if a.synthetic:
        if not all((a.archetype,a.width,a.depth,a.height)): raise ValueError("synthetic requires archetype,width,depth,height")
        w,d=a.width,a.depth
        rec=BuildingRecord(a.building_id,-1,((0.,0.),(w,0.),(w,d),(0.,d)),a.height,0.,a.floors_count,a.height/a.floors_count,None,0,"synthetic","estimated",False,a.archetype,a.archetype,(),(),a.seed,False,0.,0.15,{"synthetic":True,"estimated":True})
    else:
        rec=load_building_record(a.building_id,a.buildings,a.facades,a.floors,a.preset)
    result=build_archetype(rec,{"collection_name":"YH_"+rec.building_id})
    check=validate_asset(result)
    if not check.passed: raise RuntimeError(json.dumps(check.errors,ensure_ascii=False))
    if a.export_glb:
        result_glb=export_glb(result,out/(rec.building_id+".glb"))
        if not result_glb["passed_budget"]: raise RuntimeError("GLB exceeds 3 MB budget")
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(rec.building_id+".blend")))
    print(json.dumps({"building_id":rec.building_id,"validation":check.metrics},ensure_ascii=False))

if __name__=="__main__": main()
