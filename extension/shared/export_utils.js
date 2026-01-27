export const DEFAULT_PDF_PAGE_WIDTH_PT = 612;
export const DEFAULT_PDF_PAGE_HEIGHT_PT = 792;
export const MAX_EXPORT_DIMENSION_PX = 20000;
export const DEFAULT_JPEG_QUALITY = 0.92;

const TEMPLATE_TITLE = "title_timestamp";
const TEMPLATE_URL = "url_timestamp";

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function formatTimestamp(date) {
  const safeDate = date instanceof Date ? date : new Date();
  return `${safeDate.getFullYear()}${pad2(safeDate.getMonth() + 1)}${pad2(
    safeDate.getDate()
  )}_${pad2(safeDate.getHours())}${pad2(safeDate.getMinutes())}${pad2(
    safeDate.getSeconds()
  )}`;
}

export function sanitizeFileNameSegment(value) {
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  let cleaned = trimmed.replace(/[\\/:*?"<>|]+/g, "_");
  cleaned = cleaned.replace(/\s+/g, "_");
  cleaned = cleaned.replace(/[^a-zA-Z0-9_.-]+/g, "_");
  cleaned = cleaned.replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned;
}

export function extractUrlHost(url) {
  if (typeof url !== "string" || !url.trim()) {
    return "";
  }
  try {
    return new URL(url).hostname;
  } catch (error) {
    return "";
  }
}

export function buildFileName({ title, url, template, extension, timestamp }) {
  const useTemplate = template === TEMPLATE_URL ? TEMPLATE_URL : TEMPLATE_TITLE;
  const safeExtension = typeof extension === "string" && extension.trim()
    ? extension.trim().toLowerCase()
    : "png";
  const safeTimestamp = typeof timestamp === "string" && timestamp.trim()
    ? timestamp.trim()
    : formatTimestamp(new Date());

  let base = "";
  if (useTemplate === TEMPLATE_URL) {
    base = sanitizeFileNameSegment(extractUrlHost(url));
  } else {
    base = sanitizeFileNameSegment(title);
  }
  if (!base && useTemplate !== TEMPLATE_URL) {
    base = sanitizeFileNameSegment(extractUrlHost(url));
  }
  if (!base) {
    base = "capture";
  }

  return `${base}_${safeTimestamp}.${safeExtension}`;
}

export function buildPdfPagePlan(
  imageWidth,
  imageHeight,
  pageWidth,
  pageHeight
) {
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight)) {
    return { scale: 0, pages: [] };
  }
  if (!Number.isFinite(pageWidth) || !Number.isFinite(pageHeight)) {
    return { scale: 0, pages: [] };
  }
  if (imageWidth <= 0 || imageHeight <= 0 || pageWidth <= 0 || pageHeight <= 0) {
    return { scale: 0, pages: [] };
  }

  const scale = pageWidth / imageWidth;
  if (!Number.isFinite(scale) || scale <= 0) {
    return { scale: 0, pages: [] };
  }

  const pageHeightPx = pageHeight / scale;
  if (!Number.isFinite(pageHeightPx) || pageHeightPx <= 0) {
    return { scale, pages: [] };
  }

  const pageCount = Math.max(1, Math.ceil(imageHeight / pageHeightPx));
  const pages = [];
  for (let index = 0; index < pageCount; index += 1) {
    const startPx = Math.floor(index * pageHeightPx);
    const endPx =
      index + 1 === pageCount
        ? Math.floor(imageHeight)
        : Math.floor((index + 1) * pageHeightPx);
    const heightPx = Math.max(1, endPx - startPx);
    pages.push({
      startPx,
      heightPx,
      drawHeight: heightPx * scale
    });
  }

  return { scale, pages };
}
