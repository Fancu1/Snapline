from __future__ import annotations

from typing import Iterable, List


def build_scroll_plan(total_height: float, viewport_height: float) -> List[int]:
    if not isinstance(total_height, (int, float)) or not isinstance(
        viewport_height, (int, float)
    ):
        return []
    if total_height <= 0 or viewport_height <= 0:
        return []

    max_scroll = max(0, int(total_height - viewport_height))
    positions = []
    current = 0
    while current < max_scroll:
        positions.append(current)
        current += int(viewport_height)
    positions.append(max_scroll)
    return positions


def calculate_offsets(positions: Iterable[int], device_pixel_ratio: float) -> List[int]:
    if not isinstance(device_pixel_ratio, (int, float)):
        return []
    return [round(position * device_pixel_ratio) for position in positions]


def calculate_canvas_height(
    total_height: float,
    viewport_height: float,
    positions: Iterable[int],
    device_pixel_ratio: float,
) -> int:
    if total_height <= 0 or viewport_height <= 0:
        return 0

    offsets = calculate_offsets(positions, device_pixel_ratio)
    if not offsets:
        return max(1, round(total_height * device_pixel_ratio))

    viewport_px = round(viewport_height * device_pixel_ratio)
    max_bottom = max(offset + viewport_px for offset in offsets)
    base_height = round(total_height * device_pixel_ratio)
    return int(max(base_height, max_bottom))
