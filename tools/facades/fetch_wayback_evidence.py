#!/usr/bin/env python3
"""Acquire Esri World Imagery Wayback evidence for a single site.

The script is deliberately evidence-only: it downloads changed tiles and their
per-location source metadata; it never edits building classifications.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

CONFIG_URL = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json"
DEFAULT_LON = 110.981356
DEFAULT_LAT = 35.016314
DEFAULT_ZOOM = 18
USER_AGENT = "yanhu-world-wayback-evidence/1.0 (research)"


def xyz_for_lonlat(lon: float, lat: float, zoom: int) -> tuple[int, int]:
    if not -180 <= lon <= 180 or not -85.05112878 <= lat <= 85.05112878:
        raise ValueError("coordinate outside Web Mercator limits")
    if not 0 <= zoom <= 22:
        raise ValueError("zoom must be between 0 and 22")
    n = 2 ** zoom
    lat_rad = math.radians(lat)
    x = min(n - 1, max(0, int((lon + 180.0) / 360.0 * n)))
    y = min(n - 1, max(0, int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)))
    return x, y


def parse_release_date(item: dict) -> str:
    label = item.get("releaseDateLabel")
    if label and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(label)):
        return str(label)
    title = str(item.get("itemTitle", ""))
    match = re.search(r"(\d{4}-\d{2}-\d{2})", title)
    if not match:
        raise ValueError(f"release date missing: {title!r}")
    return match.group(1)


def normalize_catalog(payload) -> list[dict]:
    records = payload.values() if isinstance(payload, dict) else payload
    result = []
    for raw in records:
        if not isinstance(raw, dict) or not raw.get("itemURL"):
            continue
        try:
            date = parse_release_date(raw)
            template = raw["itemURL"]
            match = re.search(r"^(https?://.+?)/tile/\{?\w+\}?/\{level\}/\{row\}/\{col\}$", template)
            if not match:
                # Common catalog template contains the release number literally.
                match = re.search(r"^(https?://.+?)/tile/\d+/\{level\}/\{row\}/\{col\}$", template)
            if not match:
                continue
            result.append({**raw, "release_date": date, "tile_base": match.group(1)})
        except (ValueError, TypeError):
            continue
    return sorted(result, key=lambda item: item["release_date"])


def request_bytes(url: str, timeout: int = 45) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.read()


def request_json(url: str, timeout: int = 45):
    return json.loads(request_bytes(url, timeout).decode("utf-8"))


def tilemap_url(item: dict, zoom: int, x: int, y: int) -> str:
    release = item.get("releaseNum")
    if release is None:
        match = re.search(r"/tile/(\d+)/", item["itemURL"])
        if not match:
            raise ValueError("release number missing from itemURL")
        release = match.group(1)
    return f'{item["tile_base"]}/tilemap/{release}/{zoom}/{y}/{x}/1/1'


def tile_url(item: dict, zoom: int, x: int, y: int) -> str:
    release = item.get("releaseNum")
    if release is None:
        match = re.search(r"/tile/(\d+)/", item["itemURL"])
        if not match:
            raise ValueError("release number missing from itemURL")
        release = match.group(1)
    return f'{item["tile_base"]}/tile/{release}/{zoom}/{y}/{x}'


def changed_releases(catalog: list[dict], zoom: int, x: int, y: int, pause: float = 0.0) -> list[dict]:
    """Return releases with distinct tile content, not merely distinct byte sizes.

    Esri's size-only filter is faster but can exclude unique same-size tiles.
    Fetching and hashing the center tile mirrors the full-content comparison
    mode and retains same-size imagery updates.
    """
    changed, previous_digest = [], None
    for item in catalog:
        payload = request_json(tilemap_url(item, zoom, x, y))
        sizes = payload.get("size") or []
        size = sizes[0] if sizes else None
        if not payload.get("valid", False) or size is None:
            continue
        tile = request_bytes(tile_url(item, zoom, x, y))
        digest = hashlib.sha256(tile).hexdigest()
        if digest != previous_digest:
            changed.append({
                **item,
                "tile_size": size,
                "tile_sha256": digest,
                "_tile_data": tile,
            })
            previous_digest = digest
        if pause:
            time.sleep(pause)
    return changed


def metadata_url(item: dict, lon: float, lat: float, zoom: int) -> str:
    # ArcGIS identify expects map coordinates in the service spatial reference.
    radius = 156543.03392804097 * math.cos(math.radians(lat)) / (2 ** zoom)
    x = lon * 20037508.342789244 / 180.0
    y = math.log(math.tan((90.0 + lat) * math.pi / 360.0)) * 20037508.342789244 / math.pi
    extent = f"{x-radius},{y-radius},{x+radius},{y+radius}"
    params = {
        "f": "json", "geometry": f"{x},{y}", "geometryType": "esriGeometryPoint",
        "sr": "3857", "layers": "all", "tolerance": "3",
        "mapExtent": extent, "imageDisplay": "256,256,96",
        "returnGeometry": "false",
    }
    return item["metadataLayerUrl"].rstrip("/") + "/identify?" + urllib.parse.urlencode(params)


def acquire(lon: float, lat: float, zoom: int, out_dir: Path, pause: float = 0.0):
    out_dir.mkdir(parents=True, exist_ok=True)
    x, y = xyz_for_lonlat(lon, lat, zoom)
    catalog_payload = request_json(CONFIG_URL)
    catalog = normalize_catalog(catalog_payload)
    if not catalog:
        raise RuntimeError("Wayback catalog contained no usable releases")
    (out_dir / "catalog_snapshot.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    changed = changed_releases(catalog, zoom, x, y, pause)
    records = []
    for item in changed:
        tile = item.pop("_tile_data")
        stem = f'{item["release_date"]}_r{item.get("releaseNum", "unknown")}'
        image_path = out_dir / f"{stem}.jpg"
        image_path.write_bytes(tile)
        metadata = request_json(metadata_url(item, lon, lat, zoom))
        metadata_path = out_dir / f"{stem}.metadata.json"
        metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
        records.append({
            "release_date": item["release_date"],
            "release_num": item.get("releaseNum"),
            "item_title": item.get("itemTitle"),
            "tile_size": item.get("tile_size"),
            "tile_path": image_path.name,
            "tile_bytes": len(tile),
            "metadata_path": metadata_path.name,
            "metadata_result_count": len(metadata.get("results", [])),
            "metadata_error": metadata.get("error"),
        })
        if pause:
            time.sleep(pause)
    manifest = {
        "source": "Esri World Imagery Wayback",
        "coordinate_wgs84": {"longitude": lon, "latitude": lat},
        "tile_xyz": {"zoom": zoom, "x": x, "y": y},
        "catalog_count": len(catalog),
        "changed_release_count": len(changed),
        "records": records,
        "warning": "Wayback release date is not imagery capture date. Read SRC_DATE/SRC_DATE2 from metadata identify results.",
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lon", type=float, default=DEFAULT_LON)
    parser.add_argument("--lat", type=float, default=DEFAULT_LAT)
    parser.add_argument("--zoom", type=int, default=DEFAULT_ZOOM)
    parser.add_argument("--out", default="artifacts/wayback/B06475")
    parser.add_argument("--pause", type=float, default=0.15)
    args = parser.parse_args()
    result = acquire(args.lon, args.lat, args.zoom, Path(args.out), args.pause)
    print(json.dumps({k: v for k, v in result.items() if k != "records"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
