const REVOKE_DELAY_MS = 60000;
const captureStore = new Map();

function sendError(sendResponse, message) {
  sendResponse({ ok: false, error: message || "Offscreen request failed." });
}

function buildBlob(buffer, mimeType) {
  return new Blob([buffer], { type: mimeType });
}

function dataUrlToBlob(dataUrl, fallbackMimeType) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(dataUrl || "");
  if (!match) {
    throw new Error("Invalid data URL.");
  }
  const mimeType = match[1] || fallbackMimeType || "application/octet-stream";
  const isBase64 = Boolean(match[2]);
  const data = match[3] || "";
  let bytes;
  if (isBase64) {
    const binary = atob(data);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    bytes = new TextEncoder().encode(decodeURIComponent(data));
  }
  return { blob: buildBlob(bytes, mimeType), mimeType };
}

function triggerDownload(objectUrl, filename) {
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.click();
}

function handleStoreCapture(message, sendResponse) {
  const payload = message.payload || {};
  const captureId = payload.captureId;
  const dataUrl = payload.dataUrl;
  const mimeType =
    typeof payload.mimeType === "string" && payload.mimeType
      ? payload.mimeType
      : "image/png";

  if (!captureId || !dataUrl) {
    sendError(sendResponse, "Invalid capture payload.");
    return;
  }

  try {
    const parsed = dataUrlToBlob(dataUrl, mimeType);
    captureStore.set(captureId, {
      blob: parsed.blob,
      dataUrl,
      mimeType: parsed.mimeType,
      sizeBytes: parsed.blob.size
    });
    sendResponse({ ok: true, sizeBytes: parsed.blob.size, mimeType: parsed.mimeType });
  } catch (error) {
    sendError(sendResponse, error && error.message ? error.message : "Store failed.");
  }
}

function handleFetchCapture(message, sendResponse) {
  const payload = message.payload || {};
  const captureId = payload.captureId;
  const entry = captureStore.get(captureId);
  if (!entry) {
    sendError(sendResponse, "Capture not found.");
    return;
  }
  sendResponse({
    ok: true,
    dataUrl: entry.dataUrl,
    mimeType: entry.mimeType,
    sizeBytes: entry.sizeBytes
  });
}

function handleDownloadBuffer(message, sendResponse) {
  const payload = message.payload || {};
  const dataUrl = payload.dataUrl;
  const filename = payload.filename;
  const mimeType =
    typeof payload.mimeType === "string" && payload.mimeType
      ? payload.mimeType
      : "application/octet-stream";

  if (!dataUrl || !filename) {
    sendError(sendResponse, "Invalid download payload.");
    return;
  }

  try {
    const parsed = dataUrlToBlob(dataUrl, mimeType);
    const blob = parsed.blob;
    const objectUrl = URL.createObjectURL(blob);
    triggerDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_DELAY_MS);
    sendResponse({ ok: true });
  } catch (error) {
    sendError(sendResponse, error && error.message ? error.message : "Download failed.");
  }
}

function handleDownloadCapture(message, sendResponse) {
  const payload = message.payload || {};
  const captureId = payload.captureId;
  const filename = payload.filename;
  const entry = captureStore.get(captureId);
  if (!entry || !filename) {
    sendError(sendResponse, "Capture not found.");
    return;
  }
  try {
    const objectUrl = URL.createObjectURL(entry.blob);
    triggerDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_DELAY_MS);
    sendResponse({ ok: true });
  } catch (error) {
    sendError(sendResponse, error && error.message ? error.message : "Download failed.");
  }
}

function handleReleaseCapture(message, sendResponse) {
  const payload = message.payload || {};
  const captureId = payload.captureId;
  if (captureId && captureStore.has(captureId)) {
    captureStore.delete(captureId);
  }
  sendResponse({ ok: true });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== "offscreen") {
    return false;
  }

  if (message.type === "OFFSCREEN_STORE_CAPTURE") {
    handleStoreCapture(message, sendResponse);
    return true;
  }

  if (message.type === "OFFSCREEN_FETCH_CAPTURE") {
    handleFetchCapture(message, sendResponse);
    return true;
  }

  if (message.type === "OFFSCREEN_DOWNLOAD") {
    handleDownloadBuffer(message, sendResponse);
    return true;
  }

  if (message.type === "OFFSCREEN_DOWNLOAD_CAPTURE") {
    handleDownloadCapture(message, sendResponse);
    return true;
  }

  if (message.type === "OFFSCREEN_RELEASE_CAPTURE") {
    handleReleaseCapture(message, sendResponse);
    return true;
  }

  return false;
});
