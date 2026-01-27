const VALID_FORMATS = new Set(["png", "pdf", "jpeg"]);
const VALID_TEMPLATES = new Set(["title_timestamp", "url_timestamp"]);

export const DEFAULT_SETTINGS = Object.freeze({
  format: "png",
  jpegQuality: 92,
  scrollDelayMs: 200,
  fileNameTemplate: "title_timestamp",
  hideFixedElements: false
});

export function normalizeSettings(raw) {
  const base = {
    format: DEFAULT_SETTINGS.format,
    jpegQuality: DEFAULT_SETTINGS.jpegQuality,
    scrollDelayMs: DEFAULT_SETTINGS.scrollDelayMs,
    fileNameTemplate: DEFAULT_SETTINGS.fileNameTemplate,
    hideFixedElements: DEFAULT_SETTINGS.hideFixedElements
  };

  if (!raw || typeof raw !== "object") {
    return base;
  }

  if (typeof raw.format === "string" && VALID_FORMATS.has(raw.format)) {
    base.format = raw.format;
  }

  if (typeof raw.scrollDelayMs === "number" && Number.isFinite(raw.scrollDelayMs)) {
    base.scrollDelayMs = Math.max(0, Math.floor(raw.scrollDelayMs));
  }

  if (typeof raw.jpegQuality === "number" && Number.isFinite(raw.jpegQuality)) {
    const rounded = Math.round(raw.jpegQuality);
    if (rounded >= 0 && rounded <= 100) {
      base.jpegQuality = rounded;
    }
  }

  if (
    typeof raw.fileNameTemplate === "string" &&
    VALID_TEMPLATES.has(raw.fileNameTemplate)
  ) {
    base.fileNameTemplate = raw.fileNameTemplate;
  }

  if (typeof raw.hideFixedElements === "boolean") {
    base.hideFixedElements = raw.hideFixedElements;
  }

  return base;
}

export function serializeSettings(raw) {
  return JSON.stringify(normalizeSettings(raw));
}

export function deserializeSettings(serialized) {
  if (typeof serialized !== "string" || serialized.trim() === "") {
    return {
      format: DEFAULT_SETTINGS.format,
      jpegQuality: DEFAULT_SETTINGS.jpegQuality,
      scrollDelayMs: DEFAULT_SETTINGS.scrollDelayMs,
      fileNameTemplate: DEFAULT_SETTINGS.fileNameTemplate,
      hideFixedElements: DEFAULT_SETTINGS.hideFixedElements
    };
  }

  try {
    const parsed = JSON.parse(serialized);
    return normalizeSettings(parsed);
  } catch (error) {
    return {
      format: DEFAULT_SETTINGS.format,
      jpegQuality: DEFAULT_SETTINGS.jpegQuality,
      scrollDelayMs: DEFAULT_SETTINGS.scrollDelayMs,
      fileNameTemplate: DEFAULT_SETTINGS.fileNameTemplate,
      hideFixedElements: DEFAULT_SETTINGS.hideFixedElements
    };
  }
}
