"""Reusable, version-tolerant Blender materials for Yanhu building assets."""
from __future__ import annotations

PALETTE = {
    "wall_warm": (0.58, 0.53, 0.46, 1.0),
    "wall_pale": (0.72, 0.69, 0.62, 1.0),
    "wall_cool": (0.48, 0.53, 0.55, 1.0),
    "concrete": (0.34, 0.34, 0.32, 1.0),
    "trim": (0.20, 0.21, 0.20, 1.0),
    "glass_blue": (0.075, 0.19, 0.24, 1.0),
    "glass_dark": (0.025, 0.065, 0.08, 1.0),
    "metal": (0.16, 0.18, 0.19, 1.0),
    "shopfront": (0.12, 0.15, 0.16, 1.0),
    "roof": (0.28, 0.28, 0.26, 1.0),
    "door": (0.24, 0.18, 0.13, 1.0),
}

def _set_input(node, candidates, value):
    for name in candidates:
        socket = node.inputs.get(name)
        if socket is not None:
            socket.default_value = value
            return True
    return False

def get_material(key, color=None, roughness=None, metallic=None):
    """Return a shared YH_MAT_* material; safe to call repeatedly."""
    import bpy
    rgba = color or PALETTE.get(key, PALETTE["wall_warm"])
    name = "YH_MAT_" + str(key).upper()
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.diffuse_color = rgba
        mat.use_nodes = True
    else:
        mat.diffuse_color = rgba
    node = next((n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled"), None)
    if node is not None:
        _set_input(node, ("Base Color",), rgba)
        _set_input(node, ("Roughness",), 0.72 if roughness is None else roughness)
        _set_input(node, ("Metallic",), 0.0 if metallic is None else metallic)
    return mat

def ensure_standard_materials():
    """Create/return the standard palette keyed by semantic material name."""
    return {key: get_material(key) for key in PALETTE}
