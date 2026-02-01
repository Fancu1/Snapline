# Interfaces and Events

## Runtime Messages

### Popup -> Service Worker
- `CAPTURE_REQUEST`
  - Payload: `{ tabId, settings }`
  - Settings: `format`, `scrollDelayMs`, `fileNameTemplate`, `hideFixedElements`
- `EXPORT_REQUEST`
  - Payload: `{ jobId, settings }`
- `CLIPBOARD_REQUEST`
  - Payload: `{ jobId }`
  - Response: `{ dataUrl, mimeType, sizeBytes }`

### Service Worker -> Popup
- `CAPTURE_PROGRESS`
  - Payload: `{ jobId, stepIndex, stepCount, percent, status, format? }`
  - Status values: `capturing`, `stitching`, `ready`, `error`
  - Error: `errorCode` in payload + `errorMessage` on message
- `CAPTURE_COMPLETE`
  - Payload: `{ jobId, width, height, sizeBytes }`

### Service Worker -> Content Script
- `CAPTURE_SCROLL`
  - Payload: `{ jobId, position, delayMs }`
  - Response metrics include: `totalHeight`, `scrollY`, `stickyTopHeight`, `stickyBottomHeight`

### Service Worker -> Offscreen Document
- `OFFSCREEN_DOWNLOAD`
  - Payload: `{ dataUrl, mimeType, filename }`
- `OFFSCREEN_STORE_CAPTURE`
  - Payload: `{ captureId, dataUrl, mimeType }`
- `OFFSCREEN_FETCH_CAPTURE`
  - Payload: `{ captureId }`
- `OFFSCREEN_DOWNLOAD_CAPTURE`
  - Payload: `{ captureId, filename }`
- `OFFSCREEN_RELEASE_CAPTURE`
  - Payload: `{ captureId }`

## Export Result Contract

```ts
interface ExportResult {
  jobId: string;
  format: "pdf" | "png" | "jpeg";
  fileName: string;
  status: "done";
}
```

## Error Codes

- `EXPORT_FAILED`
- `DOWNLOAD_FAILED`
- `SIZE_LIMIT_EXCEEDED`
- `VIEWPORT_CAPTURE_FAILED`
- `CAPTURE_PLAN_FAILED`
- `STITCH_FAILED`
