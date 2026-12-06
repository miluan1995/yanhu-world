#!/usr/bin/env python3
"""Blender CLI to validate a generated .blend or a folder of saved building scenes."""
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from yanhu_building_kit.validator import validate_asset

def validate_open_scene(bpy,path):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    bid=Path(path).stem;root=bpy.data.collections.get("YH_"+bid)
    if root is None: raise ValueError("missing root collection YH_"+bid)
    def child(prefix): return next((c for c in root.children if c.name.startswith(prefix)),None)
    result={"root":root,"lod0":child("LOD0"),"lod1":child("LOD1"),"collision":child("COLLISION"),"entrance":child("ENTRANCE")}
    check=validate_asset(result)
    return {"building_id":bid,"passed":check.passed,"errors":check.errors,"warnings":check.warnings,"metrics":check.metrics}

def main():
    import bpy
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p=argparse.ArgumentParser();p.add_argument("--blend",action="append",required=True);p.add_argument("--report")
    a=p.parse_args(argv);rows=[]
    for f in a.blend:
        try: rows.append(validate_open_scene(bpy,f))
        except Exception as e: rows.append({"building_id":Path(f).stem,"passed":False,"errors":[str(e)]})
    report={"schema":"yanhu-validation-report/1","passed":all(x["passed"] for x in rows),"assets":rows}
    output=json.dumps(report,ensure_ascii=False,indent=2)
    if a.report: Path(a.report).parent.mkdir(parents=True,exist_ok=True);Path(a.report).write_text(output,encoding="utf8")
    print(output)
    if not report["passed"]: raise SystemExit(1)
if __name__=="__main__":main()
