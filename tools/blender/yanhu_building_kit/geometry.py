"""Polygon geometry helpers; no axis-aligned rectangle assumption."""
from __future__ import annotations
import math

def distance(a, b):
    return math.hypot(b[0] - a[0], b[1] - a[1])

def signed_area(points):
    return 0.5 * sum(points[i][0] * points[(i+1) % len(points)][1] -
                     points[(i+1) % len(points)][0] * points[i][1]
                     for i in range(len(points)))

def validate_footprint(points, min_edge=0.5, min_area=4.0):
    errors = []
    if len(points) < 3:
        errors.append("footprint must contain at least 3 points")
        return errors
    if any(not math.isfinite(v) for p in points for v in p):
        errors.append("footprint contains non-finite coordinates")
    edges = [distance(points[i], points[(i+1) % len(points)]) for i in range(len(points))]
    if edges and min(edges) < min_edge:
        errors.append(f"shortest edge {min(edges):.3f}m is below {min_edge:.3f}m")
    area = abs(signed_area(points))
    if area < min_area:
        errors.append(f"footprint area {area:.3f}m2 is below {min_area:.3f}m2")
    return errors

def longest_edge_index(points):
    if len(points) < 2:
        raise ValueError("at least two points required")
    return max(range(len(points)), key=lambda i: distance(points[i], points[(i+1) % len(points)]))

def edge_frame(points, index):
    a, b = points[index], points[(index+1) % len(points)]
    length = distance(a, b)
    if length <= 0:
        raise ValueError("degenerate edge")
    tangent = ((b[0]-a[0])/length, (b[1]-a[1])/length)
    area = signed_area(points)
    normal_sign = -1.0 if area > 0 else 1.0
    normal = (tangent[1]*normal_sign, -tangent[0]*normal_sign)
    return {"start": a, "end": b, "length": length, "tangent": tangent, "normal": normal}
