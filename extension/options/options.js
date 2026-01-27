import {
  deserializeSettings,
  normalizeSettings,
  serializeSettings
} from "../shared/settings.js";

const form = document.getElementById("settingsForm");
const formatEl = document.getElementById("format");
const scrollDelayEl = document.getElementById("scrollDelayMs");
const jpegQualityEl = document.getElementById("jpegQuality");
const fileNameTemplateEl = document.getElementById("fileNameTemplate");
const hideFixedEl = document.getElementById("hideFixedElements");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");

function setStatus(message) {
  statusEl.textContent = message;
}

function setError(message) {
  errorEl.textContent = message;
}

function clearMessages() {
  statusEl.textContent = "";
  errorEl.textContent = "";
}

function applySettings(settings) {
  formatEl.value = settings.format;
  scrollDelayEl.value = String(settings.scrollDelayMs);
  jpegQualityEl.value = String(settings.jpegQuality);
  fileNameTemplateEl.value = settings.fileNameTemplate;
  hideFixedEl.checked = Boolean(settings.hideFixedElements);
}

function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["settings"], (result) => {
      if (chrome.runtime.lastError) {
        setError("Unable to load settings. Check storage permission.");
        resolve(deserializeSettings());
        return;
      }
      resolve(deserializeSettings(result.settings));
    });
  });
}

function saveSettings(settings) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ settings: serializeSettings(settings) }, () => {
      if (chrome.runtime.lastError) {
        setError("Unable to save settings. Please try again.");
        resolve(false);
        return;
      }
      setStatus("Settings saved.");
      resolve(true);
    });
  });
}

async function handleSubmit(event) {
  event.preventDefault();
  clearMessages();

  const raw = {
    format: formatEl.value,
    scrollDelayMs: Number(scrollDelayEl.value),
    jpegQuality: Number(jpegQualityEl.value),
    fileNameTemplate: fileNameTemplateEl.value,
    hideFixedElements: hideFixedEl.checked
  };

  const normalized = normalizeSettings(raw);
  applySettings(normalized);
  await saveSettings(normalized);
}

document.addEventListener("DOMContentLoaded", async () => {
  const settings = await loadSettings();
  applySettings(settings);
  form.addEventListener("submit", handleSubmit);
});
