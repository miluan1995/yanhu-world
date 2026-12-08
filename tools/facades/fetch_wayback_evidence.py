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



def _as_zoom(value):
    """Parse ArcGIS MinMapLevel/MaxMapLevel values without guessing."""
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return int(number) if number.is_integer() else number


def summarize_metadata(payload: dict, zoom: int) -> dict:
    """Select identify records whose declared scale range includes the zoom."""
    results = payload.get("results") or []
    matched, unresolved = [], []
    for result in results:
        if not isinstance(result, dict):
            continue
        attrs = result.get("attributes") or {}
        folded = {str(key).upper(): value for key, value in attrs.items()}
        min_level = _as_zoom(folded.get("MINMAPLEVEL"))
        max_level = _as_zoom(folded.get("MAXMAPLEVEL"))
        entry = {
            "layer_id": result.get("layerId"),
            "layer_name": result.get("layerName"),
            "min_map_level": min_level,
            "max_map_level": max_level,
            "src_date": folded.get("SRC_DATE"),
            "src_date2": folded.get("SRC_DATE2"),
            "capture_date_status": (
                "confirmed" if any(
                    value is not None and str(value).strip()
                    for value in (folded.get("SRC_DATE"), folded.get("SRC_DATE2"))
                ) else "missing"
            ),
            "src_res": folded.get("SRC_RES"),
            "samp_res": folded.get("SAMP_RES"),
            "src_desc": folded.get("SRC_DESC"),
            "nice_desc": folded.get("NICE_DESC"),
            "nice_name": folded.get("NICE_NAME"),
        }
        if min_level is None or max_level is None:
            unresolved.append(entry)
        elif min_level <= zoom <= max_level:
            matched.append(entry)

    unique, seen = [], set()
    for entry in matched:
        key = tuple(entry.get(k) for k in (
            "src_date", "src_date2", "src_res", "samp_res",
            "src_desc", "nice_desc", "nice_name",
        ))
        if key not in seen:
            seen.add(key)
            unique.append(entry)
    return {
        "requested_zoom": zoom,
        "selection_status": (
            "matched" if unique else
            "unresolved_no_zoom_range" if unresolved else
            "no_matching_layer"
        ),
        "selected_count": len(unique),
        "capture_date_status": (
            "confirmed" if any(entry["capture_date_status"] == "confirmed" for entry in unique)
            else "missing" if unique else "unavailable"
        ),
        "selected": unique,
        "unresolved_candidates": unresolved,
        "result_count": len(results),
        "error": payload.get("error"),
    }

def lonlat_for_tile_center(x: int, y: int, zoom: int) -> tuple[float, float]:
    """Return WGS84 longitude/latitude for the center of an XYZ tile."""
    n = 2 ** zoom
    lon = (x + 0.5) / n * 360.0 - 180.0
    mercator_y = math.pi * (1.0 - 2.0 * (y + 0.5) / n)
    lat = math.degrees(math.atan(math.sinh(mercator_y)))
    return lon, lat


def tiles_for_bbox(west: float, south: float, east: float, north: float,
                   zoom: int, max_tiles: int = 64) -> list[tuple[int, int]]:
    """Enumerate XYZ tiles intersecting a WGS84 bbox, inclusive of edge tiles."""
    if west > east or south > north:
        raise ValueError("bbox must satisfy west <= east and south <= north")
    if not (-180 <= west <= 180 and -180 <= east <= 180):
        raise ValueError("longitude outside WGS84 range")
    if not (-85.05112878 <= south <= 85.05112878 and
            -85.05112878 <= north <= 85.05112878):
        raise ValueError("latitude outside Web Mercator limits")
    x_w, y_n = xyz_for_lonlat(west, north, zoom)
    x_e, y_s = xyz_for_lonlat(east, south, zoom)
    tiles = [(x, y) for y in range(y_n, y_s + 1) for x in range(x_w, x_e + 1)]
    if len(tiles) > max_tiles:
        raise ValueError(f"bbox spans {len(tiles)} tiles; limit is {max_tiles}")
    return tiles


def changed_releases_for_tiles(catalog: list[dict], zoom: int,
                               tiles: list[tuple[int, int]],
                               pause: float = 0.0) -> list[dict]:
    """Return changed tile payloads per (release, x, y), using SHA-256."""
    changed = []
    previous_digest: dict[tuple[int, int], str] = {}
    for item in catalog:
        for x, y in tiles:
            payload = request_json(tilemap_url(item, zoom, x, y))
            sizes = payload.get("size") or []
            size = sizes[0] if sizes else None
            if not payload.get("valid", False) or size is None:
                continue
            tile = request_bytes(tile_url(item, zoom, x, y))
            digest = hashlib.sha256(tile).hexdigest()
            key = (x, y)
            if digest != previous_digest.get(key):
                changed.append({
                    **item, "tile_x": x, "tile_y": y, "tile_size": size,
                    "tile_sha256": digest, "_tile_data": tile,
                })
                previous_digest[key] = digest
            if pause:
                time.sleep(pause)
    return changed


def acquire_extent(west: float, south: float, east: float, north: float,
                   zoom: int, out_dir: Path, pause: float = 0.15,
                   max_tiles: int = 64):
    """Acquire every changed Wayback tile intersecting a footprint bbox."""
    tiles = tiles_for_bbox(west, south, east, north, zoom, max_tiles)
    out_dir.mkdir(parents=True, exist_ok=True)
    catalog_payload = request_json(CONFIG_URL)
    catalog = normalize_catalog(catalog_payload)
    if not catalog:
        raise RuntimeError("Wayback catalog contained no usable releases")
    (out_dir / "catalog_snapshot.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    changed = changed_releases_for_tiles(catalog, zoom, tiles, pause)
    records = []
    for item in changed:
        tile = item.pop("_tile_data")
        x, y = item["tile_x"], item["tile_y"]
        stem = f'{item["release_date"]}_r{item.get("releaseNum", "unknown")}_x{x}_y{y}'
        image_path = out_dir / f"{stem}.jpg"
        image_path.write_bytes(tile)
        tile_lon, tile_lat = lonlat_for_tile_center(x, y, zoom)
        metadata_path = out_dir / f"{stem}.metadata.json"
        metadata_summary_path = out_dir / f"{stem}.metadata_summary.json"
        metadata_error = None
        try:
            metadata = request_json(metadata_url(item, tile_lon, tile_lat, zoom))
            metadata_summary = summarize_metadata(metadata, zoom)
        except Exception as exc:
            # Metadata is supplemental: a transient identify timeout must not
            # discard the imagery tile or abort the remaining extent.
            metadata_error = f"{type(exc).__name__}: {exc}"
            metadata = {"error": metadata_error, "results": []}
            metadata_summary = {
                "requested_zoom": zoom,
                "selection_status": "request_failed",
                "selected_count": 0,
                "capture_date_status": "unavailable",
                "selected": [],
                "unresolved_candidates": [],
                "result_count": 0,
                "error": metadata_error,
            }
        metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
        metadata_summary_path.write_text(
            json.dumps(metadata_summary, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        records.append({
            "release_date": item["release_date"], "release_num": item.get("releaseNum"),
            "item_title": item.get("itemTitle"), "tile_x": x, "tile_y": y,
            "tile_sha256": item["tile_sha256"], "tile_size": item.get("tile_size"),
            "tile_path": image_path.name, "tile_bytes": len(tile),
            "metadata_path": metadata_path.name, "metadata_summary_path": metadata_summary_path.name,
            "metadata_result_count": metadata_summary["result_count"],
            "metadata_selected_count": metadata_summary["selected_count"],
            "metadata_selection_status": metadata_summary["selection_status"],
            "metadata_capture_date_status": metadata_summary["capture_date_status"],
            "metadata_error": metadata_error or metadata.get("error"),
            "metadata_status": "failed" if metadata_error else "ok",
        })
        if pause:
            time.sleep(pause)
    manifest = {
        "source": "Esri World Imagery Wayback",
        "extent_wgs84": {"west": west, "south": south, "east": east, "north": north},
        "zoom": zoom, "tile_count": len(tiles),
        "tiles_xyz": [{"x": x, "y": y} for x, y in tiles],
        "catalog_count": len(catalog), "changed_tile_release_count": len(changed),
        "records": records,
        "warning": "Wayback release date is not imagery capture date. Read SRC_DATE/SRC_DATE2 from each tile's metadata identify results.",
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return manifest


def acquire(lon: float, lat: float, zoom: int, out_dir: Path, pause: float = 0.0):
    """Backward-compatible single-center-tile acquisition."""
    return acquire_extent(lon, lat, lon, lat, zoom, out_dir, pause, max_tiles=1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lon", type=float, default=DEFAULT_LON)
    parser.add_argument("--lat", type=float, default=DEFAULT_LAT)
    parser.add_argument("--west", type=float, default=110.9805036569)
    parser.add_argument("--south", type=float, default=35.0157737630)
    parser.add_argument("--east", type=float, default=110.9820623769)
    parser.add_argument("--north", type=float, default=35.0170151240)
    parser.add_argument("--zoom", type=int, default=DEFAULT_ZOOM)
    parser.add_argument("--max-tiles", type=int, default=64)
    parser.add_argument("--out", default="artifacts/wayback/B06475")
    parser.add_argument("--pause", type=float, default=0.15)
    args = parser.parse_args()
    result = acquire_extent(
        args.west, args.south, args.east, args.north, args.zoom,
        Path(args.out), args.pause, args.max_tiles,
    )
    print(json.dumps({k: v for k, v in result.items() if k != "records"},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
