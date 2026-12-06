#!/usr/bin/env python3
"""Blender CLI: generate the deterministic M1 sample batch, continuing on errors."""
import argparse,json,sys,traceback
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from yanhu_building_kit.data_loader import load_building_record
from yanhu_building_kit.schema import BuildingRecord
from yanhu_building_kit.archetypes import build_archetype
from yanhu_building_kit.validator import validate_asset
from yanhu_building_kit.exporter import export_glb

def main():
    import bpy
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p=argparse.ArgumentParser();p.add_argument("--config",required=True);p.add_argument("--out-dir",required=True)
    p.add_argument("--manifest");p.add_argument("--continue-on-error",action="store_true")
    p.add_argument("--buildings",default="app/public/data/buildings.json");p.add_argument("--facades",default="app/public/data/facades.json");p.add_argument("--floors",default="app/public/data/bldg_floors.json")
    a=p.parse_args(argv);cfg=json.loads(Path(a.config).read_text(encoding="utf8"));out=Path(a.out_dir);out.mkdir(parents=True,exist_ok=True)
    rows=[]
    for item in sorted(cfg["assets"],key=lambda x:x["building_id"]):
        bid=item["building_id"]
        try:
            if item.get("synthetic"):
                w,d,h=item["width_m"],item["depth_m"],item["height_m"];floors=float(item["floors"])
                rec=BuildingRecord(bid,-1,((0.,0.),(w,0.),(w,d),(0.,d)),h,0.,floors,h/floors,item.get("ground_m"),0,"synthetic","estimated",False,item["archetype"],item["archetype"],(),(),int(item["seed"]),False,0.,0.15,{"synthetic":True,"estimated":True})
            else:
                preset=str(Path(a.config).parent/item["preset"])
                rec=load_building_record(bid,a.buildings,a.facades,a.floors,preset)
            result=build_archetype(rec,{"collection_name":"YH_"+bid})
            check=validate_asset(result)
            if not check.passed: raise RuntimeError("; ".join(check.errors))
            glb=export_glb(result,out/bid/(bid+".glb"))
            if not glb["passed_budget"]: raise RuntimeError("GLB exceeds 3 MB")
            blend=out/bid/(bid+".blend");blend.parent.mkdir(parents=True,exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=str(blend))
            rows.append({"building_id":bid,"status":"success","archetype":rec.archetype,"metrics":check.metrics,"glb":glb})
        except Exception as e:
            rows.append({"building_id":bid,"status":"failed","error":str(e),"traceback":traceback.format_exc()})
            if not a.continue_on_error: raise
    manifest={"schema":"yanhu-building-manifest/1","assets":rows,"success":sum(x["status"]=="success" for x in rows),"failed":sum(x["status"]=="failed" for x in rows)}
    target=Path(a.manifest) if a.manifest else out/"manifest.json";target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf8")
    print(json.dumps({"manifest":str(target),"success":manifest["success"],"failed":manifest["failed"]},ensure_ascii=False))
if __name__=="__main__":main()
