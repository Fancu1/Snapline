import { deserializeSettings } from "../shared/settings.js";

const formatEl = document.getElementById("format");
const captureSizeEl = document.getElementById("captureSize");
const statusEl = document.getElementById("status");
const captureBtn = document.getElementById("captureBtn");
const downloadBtn = document.getElementById("downloadBtn");
const copyBtn = document.getElementById("copyBtn");
const progressEl = document.getElementById("progress");
const previewWrap = document.getElementById("previewWrap");
const previewImage = document.getElementById("previewImage");

let currentSettings = null;
let activeJobId = null;
let captureReady = false;
let lastCaptureInfo = null;
let previewRevokeTimer = null;
let previewObjectUrl = null;

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.classList.toggle("ok", !isError);
}

function clearStatus() {
  statusEl.textContent = "";
  statusEl.classList.remove("ok");
}

function setProgress(value) {
  progressEl.value = Math.max(0, Math.min(100, value));
}

function resetProgress() {
  setProgress(0);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "-";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}

function setCaptureInfo(info) {
  lastCaptureInfo = info;
  if (!info || !info.width || !info.height) {
    captureSizeEl.textContent = "-";
    return;
  }
  const sizeText = info.sizeBytes ? `, ${formatBytes(info.sizeBytes)} PNG` : "";
  captureSizeEl.textContent = `${info.width} x ${info.height} px${sizeText}`;
}

function setActionButtons(enabled) {
  downloadBtn.disabled = !enabled;
  copyBtn.disabled = !enabled;
}

function setCaptureReady(ready) {
  captureReady = ready;
  setActionButtons(ready);
}

function clearPreview() {
  if (previewRevokeTimer) {
    clearTimeout(previewRevokeTimer);
    previewRevokeTimer = null;
  }
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
  previewImage.removeAttribute("src");
  previewWrap.classList.add("hidden");
}

function showPreview(objectUrl) {
  previewObjectUrl = objectUrl;
  previewImage.src = objectUrl;
  previewWrap.classList.remove("hidden");
}

function schedulePreviewRevoke(objectUrl) {
  if (previewRevokeTimer) {
    clearTimeout(previewRevokeTimer);
  }
  previewRevokeTimer = setTimeout(() => {
    previewRevokeTimer = null;
    URL.revokeObjectURL(objectUrl);
    if (previewObjectUrl === objectUrl) {
      previewObjectUrl = null;
      clearPreview();
    }
  }, 10000);
}

function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(tabs && tabs.length ? tabs[0] : null);
    });
  });
}

function isRestrictedUrl(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  const normalized = url.toLowerCase();
  return (
    normalized.startsWith("chrome://") ||
    normalized.startsWith("chrome-extension://") ||
    normalized.startsWith("edge://") ||
    normalized.startsWith("about:") ||
    normalized.startsWith("view-source:")
  );
}

function canAccessTab(tabId) {
  return new Promise((resolve) => {
    chrome.scripting.executeScript(
      {
        target: { tabId },
        func: () => window.location.href
      },
      (results) => {
        if (chrome.runtime.lastError || !results || !results[0]) {
          resolve(false);
          return;
        }
        resolve(true);
      }
    );
  });
}

function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["settings"], (result) => {
      if (chrome.runtime.lastError) {
        setStatus("Unable to load settings. Check storage permission.", true);
        resolve(deserializeSettings());
        return;
      }
      resolve(deserializeSettings(result.settings));
    });
  });
}

function sendCaptureRequest(tabId, settings) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: "CAPTURE_REQUEST", tabId, settings },
      (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: "No response." });
      }
    );
  });
}

function sendExportRequest(jobId, settings) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: "EXPORT_REQUEST", jobId, settings },
      (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: "No response." });
      }
    );
  });
}

function sendClipboardRequest(jobId) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: "CLIPBOARD_REQUEST", jobId },
      (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: "No response." });
      }
    );
  });
}

async function copyImageToClipboard(blob) {
  if (!navigator.clipboard || !window.ClipboardItem) {
    throw new Error("Clipboard API not available.");
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}

async function handleCaptureClick() {
  clearStatus();
  resetProgress();
  captureBtn.disabled = true;
  setCaptureReady(false);
  clearPreview();
  setCaptureInfo(null);

  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    setStatus("No active tab available.", true);
    captureBtn.disabled = false;
    return;
  }

  if (tab.url && isRestrictedUrl(tab.url)) {
    setStatus("Cannot capture this page. Open a regular tab and try again.", true);
    captureBtn.disabled = false;
    return;
  }

  if (!tab.url) {
    const accessOk = await canAccessTab(tab.id);
    if (!accessOk) {
      setStatus("Cannot capture this page. Open a regular tab and try again.", true);
      captureBtn.disabled = false;
      return;
    }
  }

  const response = await sendCaptureRequest(tab.id, currentSettings);
  if (!response || !response.ok) {
    setStatus(response && response.error ? response.error : "Capture request failed.", true);
    captureBtn.disabled = false;
    return;
  }

  activeJobId = response.jobId || null;
  resetProgress();
  setStatus("Capture started.", false);
  captureBtn.disabled = true;
  setCaptureReady(false);
}

function handleProgressMessage(message) {
  if (!message || !message.payload) {
    return;
  }
  const payload = message.payload;
  if (activeJobId && payload.jobId !== activeJobId) {
    return;
  }
  if (!activeJobId) {
    activeJobId = payload.jobId;
  }

  setProgress(payload.percent);
  if (payload.status === "capturing") {
    setStatus(`Capturing... ${payload.percent}%`, false);
    setCaptureReady(false);
    setCaptureInfo(null);
  } else if (payload.status === "stitching") {
    setStatus("Stitching capture...", false);
    setCaptureReady(false);
    setCaptureInfo(null);
  } else if (payload.status === "ready") {
    setStatus("Capture ready. Choose Download or Copy.", false);
    captureBtn.disabled = false;
    setCaptureReady(true);
  } else if (payload.status === "error") {
    const reason = message.errorMessage || "Capture failed.";
    setStatus(reason, true);
    captureBtn.disabled = false;
    activeJobId = null;
    setCaptureReady(false);
  }
}

async function handleDownloadClick() {
  if (!captureReady || !activeJobId) {
    return;
  }
  setStatus("Starting download...", false);
  captureBtn.disabled = true;
  setActionButtons(false);
  currentSettings = await loadSettings();
  formatEl.textContent = currentSettings.format.toUpperCase();
  const response = await sendExportRequest(activeJobId, currentSettings);
  if (!response || !response.ok) {
    setStatus(response && response.error ? response.error : "Download failed.", true);
    captureBtn.disabled = false;
    setCaptureReady(true);
    return;
  }
  setStatus("Download started.", false);
  captureBtn.disabled = false;
  setCaptureReady(true);
}

async function handleCopyClick() {
  if (!captureReady || !activeJobId) {
    return;
  }
  setStatus("Copying to clipboard...", false);
  captureBtn.disabled = true;
  setActionButtons(false);
  const response = await sendClipboardRequest(activeJobId);
  if (!response || !response.ok || !response.dataUrl) {
    setStatus(
      response && response.error ? response.error : "Clipboard export failed.",
      true
    );
    captureBtn.disabled = false;
    setCaptureReady(true);
    return;
  }
  try {
    const blob = await dataUrlToBlob(response.dataUrl);
    await copyImageToClipboard(blob);
    const objectUrl = URL.createObjectURL(blob);
    setStatus("Copied to clipboard.", false);
    showPreview(objectUrl);
    schedulePreviewRevoke(objectUrl);
  } catch (error) {
    setStatus(
      error && error.message ? error.message : "Clipboard copy failed.",
      true
    );
  } finally {
    captureBtn.disabled = false;
    setCaptureReady(true);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  currentSettings = await loadSettings();
  formatEl.textContent = currentSettings.format.toUpperCase();
  captureBtn.addEventListener("click", handleCaptureClick);
  downloadBtn.addEventListener("click", handleDownloadClick);
  copyBtn.addEventListener("click", handleCopyClick);
  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "CAPTURE_PROGRESS") {
      handleProgressMessage(message);
    }
    if (message && message.type === "CAPTURE_COMPLETE") {
      if (!activeJobId || message.jobId === activeJobId) {
        setProgress(100);
        setStatus("Capture ready. Choose Download or Copy.", false);
        captureBtn.disabled = false;
        setCaptureReady(true);
        setCaptureInfo({
          width: message.width,
          height: message.height,
          sizeBytes: message.sizeBytes
        });
      }
    }
  });
});
