import { buildScrollPlan } from "../shared/capture_math.js";
import {
  buildFileName,
  buildPdfPagePlan,
  DEFAULT_JPEG_QUALITY,
  DEFAULT_PDF_PAGE_HEIGHT_PT,
  DEFAULT_PDF_PAGE_WIDTH_PT,
  MAX_EXPORT_DIMENSION_PX
} from "../shared/export_utils.js";
import { normalizeSettings } from "../shared/settings.js";

const MAX_DELAY_MS = 2000;
const PDF_PAGE_WIDTH_PT = DEFAULT_PDF_PAGE_WIDTH_PT;
const PDF_PAGE_HEIGHT_PT = DEFAULT_PDF_PAGE_HEIGHT_PT;
const MIN_CAPTURE_INTERVAL_MS = 500;
const MAX_CAPTURE_RETRIES = 3;
const OFFSCREEN_IDLE_MS = 30000;
const MAX_OFFSCREEN_MESSAGE_BYTES = 32 * 1024 * 1024;
let activeJob = null;
let lastCapture = null;
let lastCaptureAt = 0;
let offscreenCloseTimer = null;
let offscreenCaptureStored = false;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function blobToDataUrl(blob) {
  const buffer = await blob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const mimeType = blob.type || "application/octet-stream";
  return `data:${mimeType};base64,${base64}`;
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(dataUrl || "");
  if (!match) {
    throw createError("EXPORT_FAILED", "Invalid capture data URL.");
  }
  const mimeType = match[1] || "application/octet-stream";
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
  return new Blob([bytes], { type: mimeType });
}

function sendRuntimeMessage(message) {
  try {
    chrome.runtime.sendMessage(message);
  } catch (error) {
    // Ignore if no listeners are active.
  }
}

function sendProgress(payload, errorMessage) {
  sendRuntimeMessage({ type: "CAPTURE_PROGRESS", payload, errorMessage });
}

function sendComplete(jobId, result) {
  sendRuntimeMessage({
    type: "CAPTURE_COMPLETE",
    jobId,
    width: result.width,
    height: result.height,
    sizeBytes: result.sizeBytes
  });
}

function getTab(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(tab);
    });
  });
}

function executeContentScript(tabId) {
  return new Promise((resolve, reject) => {
    chrome.scripting.executeScript(
      {
        target: { tabId },
        files: ["content/capture_content.js"]
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(true);
      }
    );
  });
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response || { ok: false, error: "No response." });
    });
  });
}

function captureVisibleTab(windowId) {
  return new Promise((resolve, reject) => {
    chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(dataUrl);
    });
  });
}

async function waitForCaptureSlot() {
  const now = Date.now();
  const elapsed = now - lastCaptureAt;
  const waitMs = Math.max(0, MIN_CAPTURE_INTERVAL_MS - elapsed);
  if (waitMs > 0) {
    await delay(waitMs);
  }
}

async function captureVisibleTabWithRetry(windowId) {
  let attempt = 0;
  let backoff = MIN_CAPTURE_INTERVAL_MS;
  while (true) {
    await waitForCaptureSlot();
    try {
      const dataUrl = await captureVisibleTab(windowId);
      lastCaptureAt = Date.now();
      return dataUrl;
    } catch (error) {
      const message =
        error && typeof error === "object" && error.message ? error.message : "";
      if (
        message.includes("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND") &&
        attempt < MAX_CAPTURE_RETRIES
      ) {
        attempt += 1;
        await delay(backoff);
        backoff = Math.min(backoff * 2, MAX_DELAY_MS);
        continue;
      }
      throw error;
    }
  }
}

function clampDelay(delayMs) {
  if (!Number.isFinite(delayMs)) {
    return 0;
  }
  return Math.min(Math.max(0, Math.floor(delayMs)), MAX_DELAY_MS);
}

function computePercent(stepIndex, stepCount) {
  if (stepCount <= 0) {
    return 0;
  }
  const ratio = (stepIndex + 1) / stepCount;
  return Math.min(95, Math.max(0, Math.round(ratio * 95)));
}

function createError(code, message) {
  return { code, message };
}

async function loadBitmap(dataUrl) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return createImageBitmap(blob);
}

function loadBitmapFromBlob(blob) {
  return createImageBitmap(blob);
}

function formatPdfNumber(value) {
  if (!Number.isFinite(value)) {
    return "0";
  }
  const rounded = Math.round(value * 100) / 100;
  return rounded.toString();
}

function normalizeJpegQuality(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value > 1) {
      return Math.min(1, Math.max(0, value / 100));
    }
    return Math.min(1, Math.max(0, value));
  }
  return DEFAULT_JPEG_QUALITY;
}

function ensureExportSize(width, height) {
  if (width > MAX_EXPORT_DIMENSION_PX || height > MAX_EXPORT_DIMENSION_PX) {
    throw createError(
      "SIZE_LIMIT_EXCEEDED",
      "Capture too large to export. Try a smaller page."
    );
  }
}

function downloadUrl(url, filename) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(
      {
        url,
        filename,
        saveAs: false,
        conflictAction: "uniquify"
      },
      (downloadId) => {
        if (chrome.runtime.lastError || !downloadId) {
          const message = chrome.runtime.lastError
            ? chrome.runtime.lastError.message
            : "Download failed.";
          reject(createError("DOWNLOAD_FAILED", message));
          return;
        }
        resolve(downloadId);
      }
    );
  });
}

function hasOffscreenDocument() {
  return new Promise((resolve) => {
    if (!chrome.offscreen || !chrome.offscreen.hasDocument) {
      resolve(false);
      return;
    }
    chrome.offscreen.hasDocument((exists) => {
      if (chrome.runtime.lastError) {
        resolve(false);
        return;
      }
      resolve(Boolean(exists));
    });
  });
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) {
    throw createError("EXPORT_FAILED", "Offscreen document API unavailable.");
  }
  const exists = await hasOffscreenDocument();
  if (exists) {
    return;
  }
  await new Promise((resolve, reject) => {
    chrome.offscreen.createDocument(
      {
        url: "offscreen/offscreen.html",
        reasons: ["BLOBS"],
        justification: "Download capture exports with blob URLs."
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(
            createError("EXPORT_FAILED", chrome.runtime.lastError.message)
          );
          return;
        }
        resolve(true);
      }
    );
  });
}

async function closeOffscreenDocument() {
  if (!chrome.offscreen || !chrome.offscreen.closeDocument) {
    return;
  }
  const exists = await hasOffscreenDocument();
  if (!exists) {
    return;
  }
  await new Promise((resolve) => {
    chrome.offscreen.closeDocument(() => resolve(true));
  });
}

function scheduleOffscreenClose() {
  if (offscreenCloseTimer) {
    clearTimeout(offscreenCloseTimer);
  }
  offscreenCloseTimer = setTimeout(() => {
    offscreenCloseTimer = null;
    if (offscreenCaptureStored) {
      return;
    }
    closeOffscreenDocument().catch(() => {});
  }, OFFSCREEN_IDLE_MS);
}

if (chrome.runtime && chrome.runtime.onSuspend) {
  chrome.runtime.onSuspend.addListener(() => {
    if (offscreenCloseTimer) {
      clearTimeout(offscreenCloseTimer);
      offscreenCloseTimer = null;
    }
    if (offscreenCaptureStored) {
      return;
    }
    closeOffscreenDocument().catch(() => {});
  });
}

async function sendOffscreenDownload(blob, filename) {
  if (!blob || typeof blob.size !== "number") {
    throw createError("EXPORT_FAILED", "Invalid export blob.");
  }
  if (blob.size > MAX_OFFSCREEN_MESSAGE_BYTES) {
    throw createError(
      "SIZE_LIMIT_EXCEEDED",
      "Capture too large to export. Try PDF or a smaller page."
    );
  }
  await ensureOffscreenDocument();
  try {
    const dataUrl = await blobToDataUrl(blob);
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: "OFFSCREEN_DOWNLOAD",
          target: "offscreen",
          payload: {
            dataUrl,
            mimeType: blob.type || "application/octet-stream",
            filename
          }
        },
        (result) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(result || { ok: false, error: "No response." });
        }
      );
    });
    if (!response.ok) {
      throw createError("DOWNLOAD_FAILED", response.error || "Download failed.");
    }
    return true;
  } finally {
    scheduleOffscreenClose();
  }
}

async function downloadBlob(blob, filename) {
  return sendOffscreenDownload(blob, filename);
}

// Clipboard payload is fetched from offscreen capture store.

async function storeCaptureInOffscreen(captureId, blob) {
  if (!blob || typeof blob.size !== "number") {
    throw createError("EXPORT_FAILED", "Invalid export blob.");
  }
  if (blob.size > MAX_OFFSCREEN_MESSAGE_BYTES) {
    throw createError(
      "SIZE_LIMIT_EXCEEDED",
      "Capture too large to export. Try PDF or a smaller page."
    );
  }
  const dataUrl = await blobToDataUrl(blob);
  return storeCaptureDataUrlInOffscreen(captureId, dataUrl, blob.type || "image/png");
}

async function storeCaptureDataUrlInOffscreen(captureId, dataUrl, mimeType) {
  if (!dataUrl || typeof dataUrl !== "string") {
    throw createError("EXPORT_FAILED", "Invalid capture data.");
  }
  if (dataUrl.length > MAX_OFFSCREEN_MESSAGE_BYTES) {
    throw createError(
      "SIZE_LIMIT_EXCEEDED",
      "Capture too large to export. Try PDF or a smaller page."
    );
  }
  await ensureOffscreenDocument();
  const response = await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "OFFSCREEN_STORE_CAPTURE",
        target: "offscreen",
        payload: {
          captureId,
          dataUrl,
          mimeType
        }
      },
      (result) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(result || { ok: false, error: "No response." });
      }
    );
  });
  if (!response.ok) {
    throw createError("EXPORT_FAILED", response.error || "Capture store failed.");
  }
  offscreenCaptureStored = true;
  scheduleOffscreenClose();
  return response;
}

async function fetchCaptureFromOffscreen(captureId) {
  await ensureOffscreenDocument();
  const response = await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "OFFSCREEN_FETCH_CAPTURE",
        target: "offscreen",
        payload: { captureId }
      },
      (result) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(result || { ok: false, error: "No response." });
      }
    );
  });
  if (!response.ok) {
    throw createError("EXPORT_FAILED", response.error || "Capture fetch failed.");
  }
  scheduleOffscreenClose();
  return response;
}

async function downloadCaptureFromOffscreen(captureId, filename) {
  await ensureOffscreenDocument();
  const response = await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "OFFSCREEN_DOWNLOAD_CAPTURE",
        target: "offscreen",
        payload: { captureId, filename }
      },
      (result) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(result || { ok: false, error: "No response." });
      }
    );
  });
  if (!response.ok) {
    throw createError("DOWNLOAD_FAILED", response.error || "Download failed.");
  }
  offscreenCaptureStored = false;
  scheduleOffscreenClose();
  return true;
}

async function releaseCaptureStore() {
  if (!offscreenCaptureStored || !lastCapture) {
    offscreenCaptureStored = false;
    return;
  }
  if (!chrome.offscreen || !chrome.offscreen.hasDocument) {
    offscreenCaptureStored = false;
    return;
  }
  const exists = await hasOffscreenDocument();
  if (!exists) {
    offscreenCaptureStored = false;
    return;
  }
  await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "OFFSCREEN_RELEASE_CAPTURE",
        target: "offscreen",
        payload: { captureId: lastCapture.jobId }
      },
      () => resolve(true)
    );
  });
  offscreenCaptureStored = false;
  scheduleOffscreenClose();
}

function setStorageValue(area, value) {
  return new Promise((resolve) => {
    area.set(value, () => resolve(true));
  });
}

function getStorageValue(area, key) {
  return new Promise((resolve) => {
    area.get([key], (data) => {
      resolve(data && data[key] ? data[key] : null);
    });
  });
}

async function saveLastCaptureMeta(meta) {
  if (!meta) {
    return;
  }
  if (chrome.storage && chrome.storage.session) {
    await setStorageValue(chrome.storage.session, { lastCaptureMeta: meta });
    return;
  }
  if (chrome.storage && chrome.storage.local) {
    await setStorageValue(chrome.storage.local, { lastCaptureMeta: meta });
  }
}

async function loadLastCaptureMeta(jobId) {
  if (lastCapture && (!jobId || lastCapture.jobId === jobId)) {
    return lastCapture;
  }
  if (chrome.storage && chrome.storage.session) {
    const result = await getStorageValue(chrome.storage.session, "lastCaptureMeta");
    if (result && (!jobId || result.jobId === jobId)) {
      lastCapture = result;
      return result;
    }
  }
  if (chrome.storage && chrome.storage.local) {
    const result = await getStorageValue(chrome.storage.local, "lastCaptureMeta");
    if (result && (!jobId || result.jobId === jobId)) {
      lastCapture = result;
      return result;
    }
  }
  return null;
}

async function convertToJpegBlob(blob, quality) {
  if (!globalThis.OffscreenCanvas) {
    throw createError("EXPORT_FAILED", "OffscreenCanvas not available.");
  }
  const bitmap = await loadBitmapFromBlob(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw createError("EXPORT_FAILED", "Canvas context unavailable.");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const jpegBlob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality
  });
  return jpegBlob;
}

function buildPdfBytes(pages, pageWidth, pageHeight) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let offset = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  const pushString = (value) => {
    pushBytes(encoder.encode(value));
  };

  const writeObject = (objectId, body) => {
    offsets[objectId] = offset;
    pushString(`${objectId} 0 obj\n${body}\nendobj\n`);
  };

  const writeStreamObject = (objectId, dict, streamBytes) => {
    offsets[objectId] = offset;
    pushString(`${objectId} 0 obj\n<< ${dict} /Length ${streamBytes.length} >>\n`);
    pushString("stream\n");
    pushBytes(streamBytes);
    pushString("\nendstream\nendobj\n");
  };

  const pageCount = pages.length;
  const catalogId = 1;
  const pagesId = 2;
  const pageIds = [];
  const imageIds = [];
  const contentIds = [];

  for (let i = 0; i < pageCount; i += 1) {
    pageIds.push(3 + i);
    imageIds.push(3 + pageCount + i);
    contentIds.push(3 + pageCount * 2 + i);
  }

  pushString("%PDF-1.4\n");
  writeObject(catalogId, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const kids = pageIds.map((id) => `${id} 0 R`).join(" ");
  writeObject(pagesId, `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);

  for (let i = 0; i < pageCount; i += 1) {
    const pageId = pageIds[i];
    const imageId = imageIds[i];
    const contentId = contentIds[i];
    const resources = `<< /XObject << /Im${i + 1} ${imageId} 0 R >> >>`;
    const mediaBox = `[0 0 ${formatPdfNumber(pageWidth)} ${formatPdfNumber(
      pageHeight
    )}]`;
    writeObject(
      pageId,
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${mediaBox} /Resources ${resources} /Contents ${contentId} 0 R >>`
    );
  }

  for (let i = 0; i < pageCount; i += 1) {
    const page = pages[i];
    const imageId = imageIds[i];
    const dict = `/Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`;
    writeStreamObject(imageId, dict, page.bytes);
  }

  for (let i = 0; i < pageCount; i += 1) {
    const page = pages[i];
    const contentId = contentIds[i];
    const drawHeight = Math.min(pageHeight, page.drawHeight);
    const yOffset = Math.max(0, pageHeight - drawHeight);
    const content = `q\n${formatPdfNumber(pageWidth)} 0 0 ${formatPdfNumber(
      drawHeight
    )} 0 ${formatPdfNumber(yOffset)} cm\n/Im${i + 1} Do\nQ\n`;
    const contentBytes = encoder.encode(content);
    writeStreamObject(contentId, "", contentBytes);
  }

  const objectCount = 2 + pageCount * 3;
  const xrefOffset = offset;
  pushString(`xref\n0 ${objectCount + 1}\n`);
  pushString("0000000000 65535 f \n");
  for (let i = 1; i <= objectCount; i += 1) {
    const entry = String(offsets[i] || 0).padStart(10, "0");
    pushString(`${entry} 00000 n \n`);
  }
  pushString(
    `trailer\n<< /Size ${objectCount + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  return output;
}

async function buildPdfBlob(blob, quality) {
  if (!globalThis.OffscreenCanvas) {
    throw createError("EXPORT_FAILED", "OffscreenCanvas not available.");
  }
  const bitmap = await loadBitmapFromBlob(blob);
  try {
    const plan = buildPdfPagePlan(
      bitmap.width,
      bitmap.height,
      PDF_PAGE_WIDTH_PT,
      PDF_PAGE_HEIGHT_PT
    );
    if (!plan.pages.length) {
      throw createError("EXPORT_FAILED", "Unable to build PDF pages.");
    }

    const pages = [];
    for (const page of plan.pages) {
      const canvas = new OffscreenCanvas(bitmap.width, page.heightPx);
      const context = canvas.getContext("2d");
      if (!context) {
        throw createError("EXPORT_FAILED", "Canvas context unavailable.");
      }
      context.drawImage(
        bitmap,
        0,
        page.startPx,
        bitmap.width,
        page.heightPx,
        0,
        0,
        bitmap.width,
        page.heightPx
      );
      const blob = await canvas.convertToBlob({
        type: "image/jpeg",
        quality
      });
      const buffer = await blob.arrayBuffer();
      pages.push({
        width: bitmap.width,
        height: page.heightPx,
        drawHeight: page.drawHeight,
        bytes: new Uint8Array(buffer)
      });
    }

    const pdfBytes = buildPdfBytes(pages, PDF_PAGE_WIDTH_PT, PDF_PAGE_HEIGHT_PT);
    return new Blob([pdfBytes], { type: "application/pdf" });
  } finally {
    bitmap.close();
  }
}

async function exportCapture(stitched, settings, tabInfo, jobId) {
  const format = settings && settings.format ? settings.format : "png";
  const fileName = buildFileName({
    title: tabInfo && tabInfo.title ? tabInfo.title : "",
    url: tabInfo && tabInfo.url ? tabInfo.url : "",
    template: settings && settings.fileNameTemplate ? settings.fileNameTemplate : "",
    extension: format
  });
  const quality = normalizeJpegQuality(settings && settings.jpegQuality);

  try {
    if (format === "pdf") {
      const capture = await fetchCaptureFromOffscreen(jobId);
      const baseBlob = dataUrlToBlob(capture.dataUrl);
      const pdfBlob = await buildPdfBlob(baseBlob, quality);
      await downloadBlob(pdfBlob, fileName);
    } else if (format === "jpeg") {
      const capture = await fetchCaptureFromOffscreen(jobId);
      const baseBlob = dataUrlToBlob(capture.dataUrl);
      const jpegBlob = await convertToJpegBlob(baseBlob, quality);
      await downloadBlob(jpegBlob, fileName);
    } else {
      await downloadCaptureFromOffscreen(jobId, fileName);
    }
  } catch (error) {
    const err = error && typeof error === "object" ? error : null;
    if (err && err.code) {
      throw err;
    }
    throw createError(
      "EXPORT_FAILED",
      err && err.message ? err.message : "Export failed."
    );
  }

  await releaseCaptureStore();

  return {
    jobId,
    format,
    fileName,
    status: "done"
  };
}

async function stitchImages(
  dataUrls,
  scrollYs,
  totalHeight,
  viewportHeight,
  devicePixelRatio,
  topCropsCss,
  bottomCropsCss
) {
  if (!globalThis.OffscreenCanvas) {
    throw createError("STITCH_FAILED", "OffscreenCanvas not available.");
  }
  if (!dataUrls.length) {
    throw createError("STITCH_FAILED", "No captures to stitch.");
  }

  const totalHeightPx = Math.max(1, Math.round(totalHeight * devicePixelRatio));
  const normalizedTopCrops = dataUrls.map((_, index) => {
    const raw =
      topCropsCss && Number.isFinite(topCropsCss[index]) ? topCropsCss[index] : 0;
    return Math.max(0, Math.min(raw, Math.max(0, viewportHeight - 1)));
  });
  const normalizedBottomCrops = dataUrls.map((_, index) => {
    const raw =
      bottomCropsCss && Number.isFinite(bottomCropsCss[index])
        ? bottomCropsCss[index]
        : 0;
    return Math.max(0, Math.min(raw, Math.max(0, viewportHeight - 1)));
  });

  const firstBitmap = await loadBitmap(dataUrls[0]);
  const canvas = new OffscreenCanvas(firstBitmap.width, totalHeightPx);
  const context = canvas.getContext("2d");
  if (!context) {
    firstBitmap.close();
    throw createError("STITCH_FAILED", "Canvas context unavailable.");
  }

  for (let i = 0; i < dataUrls.length; i += 1) {
    const bitmap = i === 0 ? firstBitmap : await loadBitmap(dataUrls[i]);
    const scrollY = scrollYs && Number.isFinite(scrollYs[i]) ? scrollYs[i] : 0;
    const topCropCss = normalizedTopCrops[i] || 0;
    const bottomCropCss = normalizedBottomCrops[i] || 0;
    const contentStartCss = scrollY + topCropCss;
    const contentEndCss = Math.min(
      scrollY + viewportHeight - bottomCropCss,
      totalHeight
    );
    const contentHeightCss = Math.max(0, contentEndCss - contentStartCss);
    if (contentHeightCss <= 0) {
      if (i === 0) {
        firstBitmap.close();
      } else {
        bitmap.close();
      }
      continue;
    }
    const sourceY = Math.max(0, Math.round(topCropCss * devicePixelRatio));
    let sourceHeight = Math.round(contentHeightCss * devicePixelRatio);
    sourceHeight = Math.min(sourceHeight, Math.max(0, bitmap.height - sourceY));
    const destY = Math.max(0, Math.round(contentStartCss * devicePixelRatio));
    const maxDestHeight = Math.max(0, canvas.height - destY);
    const drawHeight = Math.min(sourceHeight, maxDestHeight);
    if (drawHeight > 0) {
      context.drawImage(
        bitmap,
        0,
        sourceY,
        bitmap.width,
        drawHeight,
        0,
        destY,
        bitmap.width,
        drawHeight
      );
    }
    if (i === 0) {
      firstBitmap.close();
    } else {
      bitmap.close();
    }
  }

  const blob = await canvas.convertToBlob({ type: "image/png" });
  return { blob, width: canvas.width, height: canvas.height };
}

async function ensureContentScript(tabId) {
  await executeContentScript(tabId);
  const ping = await sendTabMessage(tabId, { type: "CAPTURE_PING" });
  if (!ping.ok) {
    throw createError("CAPTURE_PLAN_FAILED", "Unable to reach capture script.");
  }
}

async function runCapture(tabId, settings, jobId) {
  if (activeJob) {
    throw createError("VIEWPORT_CAPTURE_FAILED", "Capture already running.");
  }

  activeJob = { jobId, tabId };
  const normalizedSettings = normalizeSettings(settings);

  let metrics = null;
  const positions = [];
  const scrollYs = [];
  const captures = [];
  const topCropsCss = [];
  const bottomCropsCss = [];
  let totalHeight = 0;
  let viewportHeight = 0;
  let devicePixelRatio = 1;
  let stepCountEstimate = 0;

  try {
    await ensureContentScript(tabId);
    const init = await sendTabMessage(tabId, {
      type: "CAPTURE_INIT",
      jobId,
      hideFixedElements: Boolean(normalizedSettings.hideFixedElements)
    });
    if (!init.ok || !init.metrics) {
      throw createError("CAPTURE_PLAN_FAILED", "Failed to read page metrics.");
    }

    metrics = init.metrics;
    totalHeight = metrics.totalHeight;
    viewportHeight = metrics.viewportHeight;
    devicePixelRatio = metrics.devicePixelRatio || 1;

    stepCountEstimate = buildScrollPlan(totalHeight, viewportHeight).length;
    if (!stepCountEstimate) {
      throw createError("CAPTURE_PLAN_FAILED", "Unable to compute scroll plan.");
    }

    sendProgress(
      {
        jobId,
        stepIndex: 0,
        stepCount: stepCountEstimate,
        percent: 0,
        status: "capturing"
      },
      null
    );

    let position = 0;
    let index = 0;
    let safety = 0;
    let bottomStableChecks = 0;
    while (true) {
      const scrollResult = await sendTabMessage(tabId, {
        type: "CAPTURE_SCROLL",
        jobId,
        position,
        delayMs: clampDelay(normalizedSettings.scrollDelayMs),
        hideStickyDuringCapture: index > 0
      });
      if (!scrollResult.ok) {
        throw createError("VIEWPORT_CAPTURE_FAILED", "Capture interrupted by scroll.");
      }
      if (scrollResult.metrics && scrollResult.metrics.totalHeight) {
        totalHeight = Math.max(totalHeight, scrollResult.metrics.totalHeight);
        const updatedEstimate = buildScrollPlan(totalHeight, viewportHeight).length;
        stepCountEstimate = Math.max(stepCountEstimate, updatedEstimate);
      }
      const stickyTopCss =
        scrollResult.metrics && Number.isFinite(scrollResult.metrics.stickyTopHeight)
          ? scrollResult.metrics.stickyTopHeight
          : 0;
      const stickyBottomCss =
        scrollResult.metrics &&
        Number.isFinite(scrollResult.metrics.stickyBottomHeight)
          ? scrollResult.metrics.stickyBottomHeight
          : 0;
      const scrollY =
        scrollResult.metrics && Number.isFinite(scrollResult.metrics.scrollY)
          ? scrollResult.metrics.scrollY
          : position;

      const tab = await getTab(tabId);
      if (index > 0) {
        await sendTabMessage(tabId, {
          type: "CAPTURE_HIDE_STICKY",
          jobId
        });
      }
      const dataUrl = await captureVisibleTabWithRetry(tab.windowId);
      if (index > 0) {
        await sendTabMessage(tabId, {
          type: "CAPTURE_SHOW_STICKY",
          jobId
        });
      }
      if (!dataUrl) {
        throw createError("VIEWPORT_CAPTURE_FAILED", "Viewport capture failed.");
      }

      positions.push(scrollY);
      scrollYs.push(scrollY);
      captures.push(dataUrl);
      const maxScroll = Math.max(0, totalHeight - viewportHeight);
      const remaining = Math.max(0, totalHeight - scrollY);
      const reachedBottom = scrollY >= maxScroll - 1;
      const isLastFrame = remaining <= viewportHeight || reachedBottom;
      const stickyHidden = Boolean(normalizedSettings.hideFixedElements) || index > 0;
      let topCropCss = 0;
      let bottomCropCss = 0;
      if (!stickyHidden) {
        topCropCss = index === 0 ? 0 : stickyTopCss;
        bottomCropCss = isLastFrame ? 0 : stickyBottomCss;
      }
      const maxCrop = Math.max(0, viewportHeight - 1);
      topCropCss = Math.min(topCropCss, maxCrop);
      bottomCropCss = Math.min(bottomCropCss, maxCrop);
      if (topCropCss + bottomCropCss >= viewportHeight) {
        topCropCss = Math.max(0, viewportHeight - bottomCropCss - 1);
      }
      if (topCropCss + bottomCropCss >= viewportHeight) {
        topCropCss = Math.max(0, viewportHeight - bottomCropCss - 1);
      }
      topCropsCss.push(topCropCss);
      bottomCropsCss.push(bottomCropCss);
      const effectiveHeight = Math.max(
        1,
        viewportHeight - topCropCss - bottomCropCss
      );

      sendProgress(
        {
          jobId,
          stepIndex: index + 1,
          stepCount: stepCountEstimate,
          percent: computePercent(index, stepCountEstimate),
          status: "capturing"
        },
        null
      );
      if (isLastFrame) {
        const nextMaxScroll = Math.max(0, totalHeight - viewportHeight);
        if (scrollY < nextMaxScroll - 1 && bottomStableChecks < 2) {
          bottomStableChecks += 1;
          position = nextMaxScroll;
          index += 1;
          safety += 1;
          continue;
        }
        const metricsRefresh = await sendTabMessage(tabId, {
          type: "CAPTURE_METRICS",
          jobId
        });
        if (
          metricsRefresh.ok &&
          metricsRefresh.metrics &&
          Number.isFinite(metricsRefresh.metrics.totalHeight) &&
          metricsRefresh.metrics.totalHeight > totalHeight + 1
        ) {
          totalHeight = metricsRefresh.metrics.totalHeight;
          const refreshMaxScroll = Math.max(0, totalHeight - viewportHeight);
          position = Math.min(refreshMaxScroll, scrollY + viewportHeight);
          index += 1;
          safety += 1;
          continue;
        }
        break;
      }
      const stepHeight = effectiveHeight;
      let nextPosition = scrollY + Math.max(1, stepHeight);
      if (nextPosition > maxScroll) {
        nextPosition = maxScroll;
      }
      if (nextPosition <= scrollY + 1) {
        nextPosition = maxScroll;
      }
      position = nextPosition;
      index += 1;
      safety += 1;
      if (safety > 10000) {
        throw createError("CAPTURE_PLAN_FAILED", "Capture aborted.");
      }
    }

    sendProgress(
      {
        jobId,
        stepIndex: positions.length,
        stepCount: stepCountEstimate,
        percent: 96,
        status: "stitching"
      },
      null
    );

    const stitched = await stitchImages(
      captures,
      scrollYs,
      totalHeight,
      viewportHeight,
      devicePixelRatio,
      topCropsCss,
      bottomCropsCss
    );
    ensureExportSize(stitched.width, stitched.height);

    let tabInfo = null;
    try {
      tabInfo = await getTab(tabId);
    } catch (error) {
      tabInfo = { title: "", url: "" };
    }

    const storeResult = await storeCaptureInOffscreen(jobId, stitched.blob);
    lastCapture = {
      jobId,
      width: stitched.width,
      height: stitched.height,
      sizeBytes: storeResult.sizeBytes || stitched.blob.size,
      tabInfo
    };
    await saveLastCaptureMeta(lastCapture);

    sendProgress(
      {
        jobId,
        stepIndex: positions.length,
        stepCount: positions.length,
        percent: 100,
        status: "ready"
      },
      null
    );
    sendComplete(jobId, lastCapture);
    return { ok: true, jobId };
  } catch (error) {
    const err = error && typeof error === "object" ? error : null;
    const errorCode = err && err.code ? err.code : "VIEWPORT_CAPTURE_FAILED";
    const errorMessage = err && err.message ? err.message : "Capture failed.";
    sendProgress(
      {
        jobId,
        stepIndex: 0,
        stepCount: positions.length || 0,
        percent: 0,
        status: "error",
        errorCode
      },
      errorMessage
    );
    return { ok: false, error: errorMessage, errorCode };
  } finally {
    try {
      await sendTabMessage(tabId, { type: "CAPTURE_RESTORE", jobId });
    } catch (error) {
      // Ignore restore failures.
    }
    activeJob = null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) {
    sendResponse({ ok: false, error: "Unknown message type." });
    return false;
  }

  if (message.type === "CAPTURE_REQUEST") {
    if (!message.tabId) {
      sendResponse({ ok: false, error: "Missing tab id." });
      return false;
    }

    if (activeJob) {
      sendResponse({ ok: false, error: "Capture already running." });
      return false;
    }

    const jobId = `job_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    sendResponse({ ok: true, jobId });
    runCapture(message.tabId, message.settings || {}, jobId);
    return false;
  }

  if (message.type === "EXPORT_REQUEST") {
    const jobId = message.jobId;
    loadLastCaptureMeta(jobId)
      .then((capture) => {
    if (!capture) {
      sendResponse({ ok: false, error: "No capture available." });
      return;
    }
    const settings = normalizeSettings(message.settings || {});
    exportCapture(capture, settings, capture.tabInfo, capture.jobId)
      .then((result) => {
        lastCapture = null;
        sendResponse({ ok: true, result });
      })
      .catch((error) => {
        const err = error && typeof error === "object" ? error : null;
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : "Export failed.",
          errorCode: err && err.code ? err.code : "EXPORT_FAILED"
        });
      });
      })
      .catch(() => {
        sendResponse({ ok: false, error: "No capture available." });
      });
    return true;
  }

  if (message.type === "CLIPBOARD_REQUEST") {
    const jobId = message.jobId;
    loadLastCaptureMeta(jobId)
      .then((capture) => {
        if (!capture) {
          sendResponse({ ok: false, error: "No capture available." });
          return;
        }
        fetchCaptureFromOffscreen(capture.jobId)
          .then((payload) =>
            sendResponse({
              ok: true,
              dataUrl: payload.dataUrl,
              mimeType: payload.mimeType || "image/png",
              sizeBytes: payload.sizeBytes || capture.sizeBytes
            })
          )
          .catch((error) => {
            const err = error && typeof error === "object" ? error : null;
            sendResponse({
              ok: false,
              error: err && err.message ? err.message : "Clipboard export failed.",
              errorCode: err && err.code ? err.code : "EXPORT_FAILED"
            });
          });
      })
      .catch(() => {
        sendResponse({ ok: false, error: "No capture available." });
      });
    return true;
  }

  sendResponse({ ok: false, error: "Unknown message type." });
  return false;
});
