from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List
from urllib.parse import urlparse

DEFAULT_PDF_PAGE_WIDTH_PT = 612
DEFAULT_PDF_PAGE_HEIGHT_PT = 792
MAX_EXPORT_DIMENSION_PX = 20000
DEFAULT_JPEG_QUALITY = 0.92

TEMPLATE_TITLE = "title_timestamp"
TEMPLATE_URL = "url_timestamp"


def format_timestamp(value: Any = None) -> str:
    date_value = value if isinstance(value, datetime) else datetime.now()
    return (
        f"{date_value.year:04d}{date_value.month:02d}{date_value.day:02d}_"
        f"{date_value.hour:02d}{date_value.minute:02d}{date_value.second:02d}"
    )


def sanitize_filename_segment(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    trimmed = value.strip()
    if not trimmed:
        return ""
    cleaned = trimmed
    for ch in "\\/:*?\"<>|":
        cleaned = cleaned.replace(ch, "_")
    cleaned = "_".join(cleaned.split())
    cleaned = "".join(
        ch if ch.isalnum() or ch in {"_", "-", "."} else "_" for ch in cleaned
    )
    while "__" in cleaned:
        cleaned = cleaned.replace("__", "_")
    return cleaned.strip("_")


def extract_url_host(url: Any) -> str:
    if not isinstance(url, str) or not url.strip():
        return ""
    parsed = urlparse(url)
    return parsed.hostname or ""


def build_file_name(
    title: Any,
    url: Any,
    template: Any,
    extension: Any,
    timestamp: Any = None,
) -> str:
    use_template = TEMPLATE_URL if template == TEMPLATE_URL else TEMPLATE_TITLE
    safe_extension = (
        extension.strip().lower()
        if isinstance(extension, str) and extension.strip()
        else "png"
    )
    safe_timestamp = (
        timestamp.strip()
        if isinstance(timestamp, str) and timestamp.strip()
        else format_timestamp(timestamp)
    )

    if use_template == TEMPLATE_URL:
        base = sanitize_filename_segment(extract_url_host(url))
    else:
        base = sanitize_filename_segment(title)

    if not base and use_template != TEMPLATE_URL:
        base = sanitize_filename_segment(extract_url_host(url))

    if not base:
        base = "capture"

    return f"{base}_{safe_timestamp}.{safe_extension}"


def build_pdf_page_plan(
    image_width: Any,
    image_height: Any,
    page_width: Any,
    page_height: Any,
) -> Dict[str, Any]:
    if not all(isinstance(value, (int, float)) for value in [
        image_width,
        image_height,
        page_width,
        page_height,
    ]):
        return {"scale": 0, "pages": []}
    if image_width <= 0 or image_height <= 0 or page_width <= 0 or page_height <= 0:
        return {"scale": 0, "pages": []}

    scale = page_width / image_width
    if scale <= 0:
        return {"scale": 0, "pages": []}

    page_height_px = page_height / scale
    if page_height_px <= 0:
        return {"scale": scale, "pages": []}

    page_count = max(1, int((image_height + page_height_px - 1) // page_height_px))
    pages: List[Dict[str, Any]] = []
    for index in range(page_count):
        start_px = int(index * page_height_px)
        if index + 1 == page_count:
            end_px = int(image_height)
        else:
            end_px = int((index + 1) * page_height_px)
        height_px = max(1, end_px - start_px)
        pages.append(
            {
                "start_px": start_px,
                "height_px": height_px,
                "draw_height": height_px * scale,
            }
        )

    return {"scale": scale, "pages": pages}
