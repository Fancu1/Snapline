export function buildScrollPlan(totalHeight, viewportHeight) {
  if (!Number.isFinite(totalHeight) || !Number.isFinite(viewportHeight)) {
    return [];
  }
  if (totalHeight <= 0 || viewportHeight <= 0) {
    return [];
  }

  const maxScroll = Math.max(0, totalHeight - viewportHeight);
  const positions = [];
  let current = 0;
  while (current < maxScroll) {
    positions.push(current);
    current += viewportHeight;
  }
  positions.push(maxScroll);
  return positions;
}

export function calculateOffsets(positions, devicePixelRatio) {
  if (!Array.isArray(positions) || !Number.isFinite(devicePixelRatio)) {
    return [];
  }
  return positions.map((position) => Math.round(position * devicePixelRatio));
}

export function calculateCanvasHeight(
  totalHeight,
  viewportHeight,
  positions,
  devicePixelRatio
) {
  if (!Number.isFinite(totalHeight) || !Number.isFinite(viewportHeight)) {
    return 0;
  }
  if (totalHeight <= 0 || viewportHeight <= 0) {
    return 0;
  }
  const offsets = calculateOffsets(positions, devicePixelRatio);
  if (!offsets.length) {
    return Math.max(1, Math.round(totalHeight * devicePixelRatio));
  }
  const viewportPx = Math.round(viewportHeight * devicePixelRatio);
  const maxBottom = Math.max(...offsets.map((offset) => offset + viewportPx));
  const baseHeight = Math.round(totalHeight * devicePixelRatio);
  return Math.max(baseHeight, maxBottom);
}
