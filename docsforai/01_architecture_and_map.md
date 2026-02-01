# Architecture and Map

## Extension Layout

- `extension/manifest.json`: MV3 manifest, permissions, entrypoints.
- `extension/background/service_worker.js`: Message listener scaffold.
- `extension/content/capture_content.js`: Content script for scrolling, metrics, and fixed element handling.
- `extension/popup/`: Action popup UI.
- `extension/options/`: Options/settings UI.
- `extension/offscreen/`: Offscreen document for blob-based downloads.
- `extension/shared/settings.js`: Settings defaults + serialization helpers.
- `extension/shared/capture_math.js`: Scroll plan and stitching math utilities.
- `extension/shared/export_utils.js`: Filename, PDF page sizing helpers, and export constants.
- `extension/shared/export_utils.js`: Export naming helpers and PDF page plan math.

## Settings Flow

- Storage key: `settings` in `chrome.storage.local`.
- Stored value: JSON string (serialized settings).
- Defaults: format=png, jpegQuality=92, scrollDelayMs=200, fileNameTemplate=title_timestamp, hideFixedElements=false.

## Capture Pipeline

- Popup sends `CAPTURE_REQUEST` to the service worker with settings.
- Service worker injects `capture_content.js`, computes a scroll plan, and captures viewports.
- Service worker stitches captured bitmaps into a single PNG blob in-memory, cropping repeated sticky headers/footers on non-first/last frames and adjusting scroll step to avoid gaps.
- Capture completion notifies the popup; the user confirms and chooses Download or Copy. The popup shows capture dimensions and estimated PNG size before export.
- Service worker exports the stitched capture to PDF/PNG/JPEG and downloads it on demand.
- Downloads are routed through an offscreen document that stores the stitched PNG (data URL payload) and triggers downloads. Clipboard copy is handled in the popup using a blob payload fetched from the offscreen store via the service worker. The offscreen document is kept briefly and closed after an idle timeout (also closed on service worker suspend).
- Capture calls are throttled/retried to stay within captureVisibleTab quota limits.
- Progress updates (`CAPTURE_PROGRESS`) stream 0-100% with status (capturing/stitching/exporting/done).

## Export Pipeline

- Default PDF page size: US Letter (612x792 pt).
- PDF export splits the stitched bitmap into multiple pages fit-to-width.
- Image export uses PNG (default) or JPEG based on settings.
- Export runs after stitching, converts to PNG/JPEG/PDF, and triggers downloads.

## Verification

- Load unpacked extension from `extension/` in `chrome://extensions`.
- Popup shows Capture button and default format.
- Options page saves format/delay/template and persists on reopen.
- Restricted page (e.g. `chrome://extensions`) shows error in popup.
