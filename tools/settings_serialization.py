from __future__ import annotations

import json
from typing import Any, Dict

VALID_FORMATS = {"png", "pdf", "jpeg"}
VALID_TEMPLATES = {"title_timestamp", "url_timestamp"}

DEFAULT_SETTINGS: Dict[str, Any] = {
    "format": "png",
    "jpegQuality": 92,
    "scrollDelayMs": 200,
    "fileNameTemplate": "title_timestamp",
    "hideFixedElements": False,
}


def normalize_settings(raw: Any) -> Dict[str, Any]:
    settings = {
        "format": DEFAULT_SETTINGS["format"],
        "jpegQuality": DEFAULT_SETTINGS["jpegQuality"],
        "scrollDelayMs": DEFAULT_SETTINGS["scrollDelayMs"],
        "fileNameTemplate": DEFAULT_SETTINGS["fileNameTemplate"],
        "hideFixedElements": DEFAULT_SETTINGS["hideFixedElements"],
    }

    if not isinstance(raw, dict):
        return settings

    format_value = raw.get("format")
    if isinstance(format_value, str) and format_value in VALID_FORMATS:
        settings["format"] = format_value

    delay_value = raw.get("scrollDelayMs")
    if isinstance(delay_value, (int, float)):
        delay_value = int(delay_value)
        if delay_value >= 0:
            settings["scrollDelayMs"] = delay_value

    quality_value = raw.get("jpegQuality")
    if isinstance(quality_value, (int, float)):
        quality_value = int(round(quality_value))
        if 0 <= quality_value <= 100:
            settings["jpegQuality"] = quality_value

    template_value = raw.get("fileNameTemplate")
    if isinstance(template_value, str) and template_value in VALID_TEMPLATES:
        settings["fileNameTemplate"] = template_value

    hide_value = raw.get("hideFixedElements")
    if isinstance(hide_value, bool):
        settings["hideFixedElements"] = hide_value

    return settings


def serialize_settings(raw: Any) -> str:
    return json.dumps(normalize_settings(raw), separators=(",", ":"))


def deserialize_settings(serialized: Any) -> Dict[str, Any]:
    if not isinstance(serialized, str) or not serialized.strip():
        return normalize_settings(None)

    try:
        parsed = json.loads(serialized)
    except json.JSONDecodeError:
        return normalize_settings(None)

    return normalize_settings(parsed)
