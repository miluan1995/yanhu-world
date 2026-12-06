"""Typed, Blender-independent records shared by the building kit."""
from dataclasses import dataclass, field
from typing import Any

@dataclass(frozen=True)
class BuildingRecord:
    building_id: str
    source_index: int
    footprint: tuple[tuple[float, float], ...]  # Blender ground plane: east, north
    height_m: float
    base_y_m: float
    floors: float
    storey_m: float
    ground_m: float | None
    facade_style_id: int
    facade_style_name: str
    facade_color: str
    is_shop: bool
    archetype: str
    primary_use: str
    ground_floor_use: tuple[str, ...]
    upper_floor_use: tuple[str, ...]
    seed: int
    photo_verified: bool = False
    confidence_dimensions: float = 0.0
    confidence_visual: float = 0.0
    overrides: dict[str, Any] = field(default_factory=dict)

@dataclass(frozen=True)
class ComponentSpec:
    component_id: str
    width_m: float
    height_m: float
    depth_m: float
    material_key: str
    provenance: str = "rule_generated"
    confidence: float = 0.2

@dataclass
class ValidationResult:
    passed: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)
