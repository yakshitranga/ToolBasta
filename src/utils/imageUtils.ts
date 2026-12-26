/**
 * Pure pixel-processing & layout helpers for Image tools.
 */

export function computeAspectFitSize(
  origWidth: number,
  origHeight: number,
  factor: number,
  maxDim = 4096
): { width: number; height: number } {
  const rawW = Math.max(1, Math.round(origWidth * factor));
  const rawH = Math.max(1, Math.round(origHeight * factor));
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  return {
    width: Math.max(1, Math.round(rawW * scale)),
    height: Math.max(1, Math.round(rawH * scale)),
  };
}

/**
 * Perceptually weighted RGB distance (more accurate than plain Euclidean RGB
 * for separating skin tones / clothing from light backgrounds).
 */
function colorDist(
  r1: number, g1: number, b1: number,
  r2: number, g2: number, b2: number
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const wr = 2 + rMean / 256;
  const wg = 4;
  const wb = 2 + (255 - rMean) / 256;
  return Math.sqrt(wr * dr * dr + wg * dg * dg + wb * db * db) / 2.2;
}

/**
 * Edge-aware BFS flood-fill background removal from image borders.
 * - Samples corners + edge midpoints to model the background color.
 * - Uses a local neighbor-to-neighbor gradient barrier so sharp edges around
 *   hair, clothes, or light subjects STOP the fill from leaking onto the foreground.
 * - Optionally honors a `protectMask` (1 = never remove) painted by the user.
 * - Never touches interior regions disconnected from the image borders.
 */
export function removeBackgroundFloodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
  protectMask?: Uint8Array
): void {
  const total = width * height;
  if (total <= 0) return;

  // Tight, safe perceptual threshold + strict local edge barrier
  const thr = Math.max(6, tolerance * 1.45);
  const stepThr = Math.max(5, tolerance * 0.82);
  const feather = Math.max(6, thr * 0.35);

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total); // 1 = background removed
  const queue = new Int32Array(total);

  // Sample border perimeter seeds (corners + evenly spaced border points)
  const seedPositions: number[] = [
    0,
    width - 1,
    (height - 1) * width,
    total - 1,
  ];
  const stepX = Math.max(1, Math.floor(width / 6));
  const stepY = Math.max(1, Math.floor(height / 6));
  for (let x = stepX; x < width - 1; x += stepX) {
    seedPositions.push(x); // top edge
    seedPositions.push((height - 1) * width + x); // bottom edge
  }
  for (let y = stepY; y < height - 1; y += stepY) {
    seedPositions.push(y * width); // left edge
    seedPositions.push(y * width + (width - 1)); // right edge
  }

  for (const seedPos of seedPositions) {
    if (visited[seedPos] || protectMask?.[seedPos]) continue;
    const sp = seedPos * 4;
    if (data[sp + 3] === 0) continue;

    const sr = data[sp];
    const sg = data[sp + 1];
    const sb = data[sp + 2];

    let head = 0;
    let tail = 0;
    visited[seedPos] = 1;
    queue[tail++] = seedPos;

    while (head < tail) {
      const pos = queue[head++];
      if (protectMask?.[pos]) continue;

      const p = pos * 4;
      const cr = data[p];
      const cg = data[p + 1];
      const cb = data[p + 2];

      const dSeed = colorDist(cr, cg, cb, sr, sg, sb);
      if (dSeed <= thr) {
        bgMask[pos] = 1;
        data[p + 3] = 0;

        const x = pos % width;
        const y = (pos - x) / width;

        // Only step to neighbors whose local color jump is smooth (stops at subject edges!)
        const tryPush = (npos: number) => {
          if (visited[npos] || protectMask?.[npos]) return;
          const np = npos * 4;
          const dStep = colorDist(cr, cg, cb, data[np], data[np + 1], data[np + 2]);
          const dNSeed = colorDist(data[np], data[np + 1], data[np + 2], sr, sg, sb);
          if (dStep <= stepThr && dNSeed <= thr + feather) {
            visited[npos] = 1;
            queue[tail++] = npos;
          }
        };

        if (x > 0) tryPush(pos - 1);
        if (x < width - 1) tryPush(pos + 1);
        if (y > 0) tryPush(pos - width);
        if (y < height - 1) tryPush(pos + width);
      } else if (dSeed <= thr + feather) {
        // Gentle anti-aliased edge feathering ONLY if adjacent to removed background
        const alphaRatio = Math.max(0, Math.min(1, (dSeed - thr) / feather));
        data[p + 3] = Math.min(data[p + 3], Math.round(data[p + 3] * alphaRatio));
      }
    }
  }
}

/**
 * 3x3 gentle unsharp mask convolution that preserves border pixels cleanly
 * (no 1-pixel transparent/black frame).
 */
export function applyEdgeSharpen(src: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src);
  const k = [0, -0.35, 0, -0.35, 2.4, -0.35, 0, -0.35, 0];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const sum =
          src[((y - 1) * width + x) * 4 + ch] * k[1] +
          src[(y * width + (x - 1)) * 4 + ch] * k[3] +
          src[idx + ch] * k[4] +
          src[(y * width + (x + 1)) * 4 + ch] * k[5] +
          src[((y + 1) * width + x) * 4 + ch] * k[7];
        dst[idx + ch] = sum < 0 ? 0 : sum > 255 ? 255 : Math.round(sum);
      }
      dst[idx + 3] = src[idx + 3];
    }
  }

  return dst;
}

/**
 * Wrap text cleanly to fit within maxWidth pixels on a 2D canvas.
 */
export function wrapCanvasText(
  measure: (text: string) => number,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Hard-split single words wider than the canvas
      if (measure(word) > maxWidth) {
        let part = '';
        for (const ch of word) {
          if (part && measure(part + ch) > maxWidth) {
            lines.push(part);
            part = ch;
          } else {
            part += ch;
          }
        }
        current = part;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Clamp a meme caption's vertical anchor percentage cleanly within [0, 100].
 */
export function clampMemeYPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Compute the top Y pixel coordinate for a wrapped meme caption block given a
 * percentage position (0 = top margin, 100 = bottom margin) so the entire
 * multi-line block stays inside the canvas bounds.
 */
export function computeMemeTextBlockY(
  yPercent: number,
  canvasHeight: number,
  lineCount: number,
  lineHeight: number,
  paddingPx = 12
): number {
  const safeH = Math.max(1, canvasHeight);
  const blockH = Math.max(0, lineCount) * Math.max(0, lineHeight);
  const minY = Math.min(paddingPx, safeH);
  const maxY = Math.max(minY, safeH - paddingPx - blockH);
  const t = clampMemeYPercent(yPercent) / 100;
  return minY + t * (maxY - minY);
}

