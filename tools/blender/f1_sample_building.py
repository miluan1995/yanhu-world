#!/usr/bin/env python3
"""Build one evidence-labelled F1 street-slice building in Blender and export GLB.

Run with Blender 4.2+:
  blender --background --python tools/blender/f1_sample_building.py -- \
    --buildings app/public/data/buildings.json \
    --facades app/public/data/facades.json \
    --building-id B03533 \
    --out-dir build/blender-f1

Audit-only mode does not import bpy:
  python tools/blender/f1_sample_building.py --buildings ... --facades ... --building-id B03533 --audit-only

Coordinates and heights are taken from the project's generated building/facade data.
Facade detail is procedural and explicitly marked estimated until a geolocated, rights-cleared
photo and survey evidence are supplied. This is a geometry workflow sample, not a claim that
the current facade matches the real building.
"""
from __future__ import annotations
import argparse
import json
import math
import os
import sys
from pathlib import Path


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser()
    p.add_argument("--buildings", required=True)
    p.add_argument("--facades", required=True)
    p.add_argument("--building-id", default="B03533")
    p.add_argument("--out-dir", default="build/blender-f1")
    p.add_argument("--audit-only", action="store_true")
    p.add_argument("--floor-height", type=float, default=None,
                   help="Override floor height in metres; otherwise use facade style metadata.")
    return p.parse_args(argv)


def load_inputs(args):
    bdata = json.loads(Path(args.buildings).read_text(encoding="utf-8"))
    fdata = json.loads(Path(args.facades).read_text(encoding="utf-8"))
    buildings = bdata.get("b", [])
    matches = [(i, b) for i, b in enumerate(buildings) if b.get("id") == args.building_id]
    if len(matches) != 1:
        raise ValueError(f"expected exactly one {args.building_id}, found {len(matches)}")
    index, b = matches[0]
    pts = b.get("p")
    if not isinstance(pts, list) or len(pts) < 3:
        raise ValueError("footprint must contain at least 3 vertices")
    pts = [(float(p[0]), float(p[1])) for p in pts]
    if any(not math.isfinite(v) for p in pts for v in p):
        raise ValueError("footprint contains non-finite coordinates")
    if len(set(pts)) < 3:
        raise ValueError("footprint has fewer than 3 unique points")
    h, base = float(b["h"]), float(b["y"])
    if not (math.isfinite(h) and math.isfinite(base) and 2.5 <= h <= 250):
        raise ValueError(f"invalid building height/base: h={h}, y={base}")
    fac = fdata.get("city", {})
    if fac.get("n") != len(buildings):
        raise ValueError("facades.city.n does not match buildings.b length; refusing index-based join")
    style = int(fac["s"][index]) if index < len(fac.get("s", "")) else 0
    color = fac.get("c", ["#d7d3cb"] * len(buildings))[index]
    style_meta = fdata.get("styles", {}).get(str(style), {})
    floor_h = float(args.floor_height or style_meta.get("floor", 3.0) or 3.0)
    if not (2.5 <= floor_h <= 6.0):
        raise ValueError(f"unreasonable storey height {floor_h}")
    floors = max(1, min(60, int(round(h / floor_h))))
    return {
        "id": b["id"], "index": index, "points": pts, "height": h, "base": base,
        "style": style, "style_name": style_meta.get("name", "unknown"),
        "color": color, "floor_height": floor_h, "floors_est": floors,
        "source": {"footprint": "app/public/data/buildings.json", "facade_class": "app/public/data/facades.json"},
    }


def polygon_area(points):
    return 0.5 * sum(points[i][0] * points[(i+1) % len(points)][1]
                     - points[(i+1) % len(points)][0] * points[i][1]
                     for i in range(len(points)))


def audit(record):
    pts = record["points"]
    area = abs(polygon_area(pts))
    if area < 4:
        raise ValueError(f"footprint area too small: {area:.2f} m2")
    edges = [math.dist(pts[i], pts[(i+1) % len(pts)]) for i in range(len(pts))]
    if min(edges) < 0.5:
        raise ValueError(f"degenerate footprint edge: {min(edges):.3f} m")
    return {"id": record["id"], "index": record["index"], "vertices": len(pts),
            "area_m2": round(area, 2), "height_m": record["height"],
            "base_y_m": record["base"], "facade_style": record["style_name"],
            "facade_style_id": record["style"], "floor_height_m": record["floor_height"],
            "estimated_floors": record["floors_est"], "edge_lengths_m": [round(x, 2) for x in edges],
            "evidence_limit": "footprint/height/class only; facade geometry and details are estimates"}


def build_in_blender(record, out_dir):
    import bpy
    from mathutils import Vector

    out = Path(out_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    # Use a dedicated collection and clear only a previous generated collection.
    old = bpy.data.collections.get("F1_SAMPLE_GENERATED")
    if old:
        for obj in list(old.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(old)
    coll = bpy.data.collections.new("F1_SAMPLE_GENERATED")
    bpy.context.scene.collection.children.link(coll)

    pts = record["points"]
    y0, h, y1 = record["base"], record["height"], record["base"] + record["height"]
    area2 = polygon_area(pts) * 2
    # For x/z polygons, determine outward edge normal from winding.
    ccw = area2 > 0
    wall_verts, wall_faces = [], []
    for i, (ax, az) in enumerate(pts):
        bx, bz = pts[(i+1) % len(pts)]
        start = len(wall_verts)
        wall_verts.extend([(ax,y0,az),(bx,y0,bz),(bx,y1,bz),(ax,y1,az)])
        # Correct the face winding so the wall normals point outwards.
        wall_faces.append((start,start+3,start+2,start+1) if ccw else (start,start+1,start+2,start+3))
    mesh = bpy.data.meshes.new(record["id"] + "_shell_mesh")
    mesh.from_pydata(wall_verts, [], wall_faces)
    mesh.materials.clear()
    wall_mat = bpy.data.materials.new("Wall_" + record["color"].replace("#",""))
    wall_mat.diffuse_color = (*tuple(int(record["color"][i:i+2],16)/255 for i in (1,3,5)), 1)
    wall_mat["evidence"] = "colour class from facades.json; not a photo-verified per-pixel facade"
    mesh.materials.append(wall_mat)
    shell = bpy.data.objects.new(record["id"] + "_shell", mesh)
    coll.objects.link(shell)
    shell["building_id"] = record["id"]
    shell["source_footprint"] = record["source"]["footprint"]
    shell["evidence_grade"] = "B-footprint / C-height / D-facade-detail-unverified"
    shell["height_source"] = "generated building height; not independently surveyed"
    shell["facade_style"] = record["style_name"]

    # Roof cap: ngon footprint. It is intentionally a simple roof until roof-specific evidence exists.
    rv = [(x,y1,z) for x,z in pts]
    rm = bpy.data.meshes.new(record["id"] + "_roof_mesh")
    roof_face = tuple(range(len(rv)-1, -1, -1)) if ccw else tuple(range(len(rv)))
    rm.from_pydata(rv, [], [roof_face])
    # Triangulate the footprint cap so concave polygons export consistently to glTF.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(rm)
    if bm.faces:
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(rm)
    bm.free()
    rm.update()
    roof_mat = bpy.data.materials.new("Roof_neutral_unverified")
    roof_mat.diffuse_color = (0.30,0.31,0.31,1)
    roof_mat["evidence"] = "neutral placeholder; roof form/material not verified"
    rm.materials.append(roof_mat)
    roof = bpy.data.objects.new(record["id"] + "_roof", rm)
    coll.objects.link(roof)
    roof["evidence_grade"] = "D-unverified"

    # Build windows as a single mesh of shallow oriented boxes per facade edge.
    # The generated detail is a visual hypothesis, not a reconstruction from imagery.
    verts, faces = [], []
    frame_verts, frame_faces = [], []
    floors = record["floors_est"]
    floor_h = h / floors
    for i, (ax, az) in enumerate(pts):
        bx, bz = pts[(i+1) % len(pts)]
        dx, dz = bx-ax, bz-az
        length = math.hypot(dx,dz)
        if length < 2.0: continue
        ux, uz = dx/length, dz/length
        # right-hand normal for CCW polygon; invert for CW
        nx, nz = (uz, -ux) if ccw else (-uz, ux)
        bays = max(1, int(length // 3.2))
        bay_w = length / bays
        for fl in range(floors):
            bottom = y0 + fl*floor_h
            # First floor of old-shop style is treated as a larger opening, explicitly estimated.
            win_h = min(floor_h * (0.55 if fl == 0 and record["style"] == 5 else 0.48), 2.0)
            sill = bottom + (0.65 if fl == 0 else 0.85)
            if sill + win_h > bottom + floor_h - 0.18: continue
            for bay in range(bays):
                w = min(bay_w*0.56, 1.75 if fl == 0 else 1.45)
                if w < 0.45: continue
                u = (bay + 0.5) * bay_w
                cx, cz = ax + ux*u + nx*0.055, az + uz*u + nz*0.055
                cy = sill + win_h/2
                depth = 0.10
                base = len(verts)
                for du,dv,dn in [(-w/2,-win_h/2,-depth/2),(w/2,-win_h/2,-depth/2),
                                 (w/2,win_h/2,-depth/2),(-w/2,win_h/2,-depth/2),
                                 (-w/2,-win_h/2,depth/2),(w/2,-win_h/2,depth/2),
                                 (w/2,win_h/2,depth/2),(-w/2,win_h/2,depth/2)]:
                    verts.append((cx+ux*du+nx*dn,cy+dv,cz+uz*du+nz*dn))
                faces.extend([tuple(base+j for j in f) for f in
                    [(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]])
                # simple pale frame bars: left/right and lintel/sill; separate narrow box geometry.
                fw = 0.055
                for du,dv,bw,bh in [(-w/2,0,fw,win_h),(w/2,0,fw,win_h),(0,-win_h/2,w+fw,fw),(0,win_h/2,w+fw,fw)]:
                    cxx, czz = cx+ux*du+nx*0.075, cz+uz*du+nz*0.075
                    b0=len(frame_verts)
                    for su,sv,sn in [(-bw/2,-bh/2,-.035),(bw/2,-bh/2,-.035),(bw/2,bh/2,-.035),(-bw/2,bh/2,-.035),
                                     (-bw/2,-bh/2,.035),(bw/2,-bh/2,.035),(bw/2,bh/2,.035),(-bw/2,bh/2,.035)]:
                        frame_verts.append((cxx+ux*su+nx*sn,cy+dv+sv,czz+uz*su+nz*sn))
                    frame_faces.extend([tuple(b0+j for j in f) for f in
                        [(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]])
    def mesh_obj(name, vs, fs, mat):
        if not vs: return None
        me=bpy.data.meshes.new(name+"_mesh"); me.from_pydata(vs,[],fs); me.materials.append(mat)
        ob=bpy.data.objects.new(name,me); coll.objects.link(ob); return ob
    glass = bpy.data.materials.new("Window_glass_estimated")
    glass.diffuse_color=(0.10,0.16,0.20,1); glass.metallic=0.15; glass.roughness=0.22
    glass["evidence"]="procedural placeholder; glazing reflectance not measured"
    frame = bpy.data.materials.new("Window_frame_estimated")
    frame.diffuse_color=(0.72,0.73,0.72,1); frame.roughness=0.65
    mesh_obj(record["id"]+"_windows",verts,faces,glass)
    mesh_obj(record["id"]+"_window_frames",frame_verts,frame_faces,frame)

    # Floor slab / cornice bands as narrow extruded boxes are omitted from the main shell;
    # create visible horizontal bands only where they can be supported by the inferred storey grid.
    band_verts, band_faces = [], []
    for fl in range(1,floors):
        yy=y0+fl*floor_h
        for i,(ax,az) in enumerate(pts):
            bx,bz=pts[(i+1)%len(pts)]; dx,dz=bx-ax,bz-az; L=math.hypot(dx,dz) or 1
            nx,nz=(dz/L,-dx/L) if ccw else (-dz/L,dx/L)
            # Keep estimated cornice bands clearly outside the shell; 0.12 m offset avoids coincident surfaces.
            nx *= 3.0; nz *= 3.0
            start=len(band_verts)
            band_verts.extend([(ax+nx*.04,yy-.025,az+nz*.04),(bx+nx*.04,yy-.025,bz+nz*.04),
                               (bx+nx*.04,yy+.025,bz+nz*.04),(ax+nx*.04,yy+.025,az+nz*.04)])
            band_faces.append((start,start+1,start+2,start+3))
    trim=bpy.data.materials.new("Floor_bands_estimated"); trim.diffuse_color=(0.78,0.75,0.69,1)
    mesh_obj(record["id"]+"_floor_bands",band_verts,band_faces,trim)

    # Metadata sidecar preserves source and uncertainty in the exported project.
    meta = audit(record)
    meta.update({"generated_at":"runtime", "model_scope":"one-building geometry sample",
                 "facade_detail":"procedural estimate; no photo match claimed",
                 "roof_detail":"placeholder; no roof evidence supplied"})
    (out/(record["id"]+"_evidence.json")).write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding="utf-8")
    bpy.context.view_layer.objects.active=shell
    shell.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(record["id"]+".blend")))
    bpy.ops.export_scene.gltf(filepath=str(out/(record["id"]+".glb")), export_format="GLB",
                              export_apply=True, export_texcoords=True, export_normals=True,
                              export_materials="EXPORT", export_cameras=False, export_lights=False)
    return {"blend":str(out/(record["id"]+".blend")),"glb":str(out/(record["id"]+".glb")),
            "evidence":str(out/(record["id"]+"_evidence.json")),"objects":len(coll.objects)}


def main():
    args=parse_args()
    record=load_inputs(args)
    result=audit(record)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    if args.audit_only:
        return
    built=build_in_blender(record,args.out_dir)
    print(json.dumps({"build_result":built},ensure_ascii=False,indent=2))


if __name__=="__main__":
    main()
