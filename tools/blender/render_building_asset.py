#!/usr/bin/env python3
"""Blender CLI for fixed-camera review shots from a saved building .blend."""
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from yanhu_building_kit.renderer import render_review_shots

def main():
    import bpy
    argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    p=argparse.ArgumentParser();p.add_argument("--blend",required=True);p.add_argument("--out-dir",required=True)
    p.add_argument("--engine",default="BLENDER_EEVEE_NEXT");p.add_argument("--samples",type=int,default=32)
    p.add_argument("--resolution",default="960x540");p.add_argument("--shots",default="front,corner,street")
    a=p.parse_args(argv);bpy.ops.wm.open_mainfile(filepath=a.blend)
    bid=Path(a.blend).stem;root=bpy.data.collections.get("YH_"+bid)
    if root is None: raise ValueError("building root collection not found: YH_"+bid)
    def child(prefix): return next((c for c in root.children if c.name.startswith(prefix)),None)
    result={"root":root,"lod0":child("LOD0"),"lod1":child("LOD1")}
    w,h=[int(x) for x in a.resolution.lower().split("x")]
    shots=render_review_shots(result,a.out_dir,a.engine,a.samples,(w,h),tuple(x.strip() for x in a.shots.split(",") if x.strip()))
    print(json.dumps({"building_id":bid,"shots":shots},ensure_ascii=False))
if __name__=="__main__":main()
