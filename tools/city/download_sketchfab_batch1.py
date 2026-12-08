#!/usr/bin/env python3
"""
网上运城 · 网页端任务 3 一键拉取首批 16 款 Sketchfab CC-BY 原始 .glb 脚本
用法：
  export SKETCHFAB_API_TOKEN="你的Token"
  python3 download_sketchfab_batch1.py sketchfab_batch1_credits.json ./sketchfab_batch1_glb
"""
import os, sys, json, urllib.request, zipfile, io, shutil

def main():
    if len(sys.argv) < 2:
        print("Usage: python3 download_sketchfab_batch1.py sketchfab_batch1_credits.json [out_dir]")
        sys.exit(1)
    token = os.environ.get("SKETCHFAB_API_TOKEN", "").strip()
    if not token:
        print("ERROR: 请先设置环境变量 SKETCHFAB_API_TOKEN（Sketchfab -> Settings -> Password & API）")
        sys.exit(2)
    meta = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2] if len(sys.argv) > 2 else "./sketchfab_batch1_glb"
    os.makedirs(out_dir, exist_ok=True)
    headers = {"Authorization": f"Token {token}", "User-Agent": "yanhu-world-asset-fetcher/1.0"}

    for m in meta["models"]:
        uid, fname = m["uid"], m["filename"]
        print(f"[{m['id']}] requesting download URL for {uid} -> {fname} ...")
        try:
            req = urllib.request.Request(f"https://api.sketchfab.com/v3/models/{uid}/download", headers=headers)
            with urllib.request.urlopen(req, timeout=30) as r:
                dl = json.loads(r.read().decode("utf-8"))
            glb_info = dl.get("glb") or dl.get("gltf")
            if not glb_info or not glb_info.get("url"):
                print(f"  SKIP {m['id']}: no glb/gltf url returned")
                continue
            url = glb_info["url"]
            with urllib.request.urlopen(url, timeout=120) as r:
                raw = r.read()
            if dl.get("glb"):
                dst = os.path.join(out_dir, fname)
                with open(dst, "wb") as f:
                    f.write(raw)
                print(f"  OK GLB -> {dst} ({len(raw):,} B)")
            else:
                dst = os.path.join(out_dir, os.path.splitext(fname)[0] + "_gltf.zip")
                with open(dst, "wb") as f:
                    f.write(raw)
                print(f"  OK GLTF ZIP -> {dst} ({len(raw):,} B)")
        except Exception as e:
            print(f"  ERR {m['id']}: {e}")

if __name__ == "__main__":
    main()
