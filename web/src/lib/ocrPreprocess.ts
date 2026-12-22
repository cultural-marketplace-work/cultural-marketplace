'use client';

/**
 * Client-side canvas preprocessing helpers for Tesseract.js ID OCR.
 * Sized conservatively (<= 1280px long edge) and explicitly released to prevent
 * mobile low-memory crashes when scanning both sides of an ID.
 */

export interface PreparedOcrImages {
  contrastCanvas: HTMLCanvasElement;
  binaryCanvas: HTMLCanvasElement;
}

export function releaseOcrCanvas(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

async function drawFileToScaledCanvas(
  file: File,
  minLongEdge = 1000,
  maxLongEdge = 1280,
): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const { width, height } = buildScaledDimensions(
        bitmap.width,
        bitmap.height,
        minLongEdge,
        maxLongEdge,
      );
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        releaseOcrCanvas(canvas);
        throw new Error('Could not initialize canvas for OCR.');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      bitmap = null;
      return canvas;
    } catch {
      bitmap?.close();
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = buildScaledDimensions(
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        minLongEdge,
        maxLongEdge,
      );
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        releaseOcrCanvas(canvas);
        reject(new Error('Could not initialize canvas for OCR.'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function buildScaledDimensions(width: number, height: number, minLongEdge = 1000, maxLongEdge = 1280) {
  const longEdge = Math.max(width, height);
  if (longEdge === 0) return { width: 1200, height: 800 };

  let scale = 1;
  if (longEdge < minLongEdge) {
    scale = minLongEdge / longEdge;
  } else if (longEdge > maxLongEdge) {
    scale = maxLongEdge / longEdge;
  }

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Produces:
 * 1) `contrastCanvas`: Grayscale + 2%..98% percentile contrast stretch.
 * 2) `binaryCanvas`: Adaptive contrast-thresholded canvas to cut through
 *    colored security watermarks and holograms.
 */
export async function prepareOcrCanvases(file: File): Promise<PreparedOcrImages> {
  const contrastCanvas = await drawFileToScaledCanvas(file);
  const { width, height } = contrastCanvas;
  const ctx = contrastCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    releaseOcrCanvas(contrastCanvas);
    throw new Error('Could not initialize canvas for OCR.');
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;
  const gray = new Uint8Array(totalPixels);
  const histogram = new Uint32Array(256);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    gray[p] = lum;
    histogram[lum]++;
  }

  // Find 2nd and 98th percentile luminance bounds to normalize contrast without clipping on specular glare
  const lowTarget = Math.floor(totalPixels * 0.02);
  const highTarget = Math.floor(totalPixels * 0.98);
  let low = 0;
  let high = 255;
  let cumulative = 0;

  for (let v = 0; v < 256; v++) {
    cumulative += histogram[v];
    if (cumulative >= lowTarget) {
      low = v;
      break;
    }
  }
  cumulative = 0;
  for (let v = 0; v < 256; v++) {
    cumulative += histogram[v];
    if (cumulative >= highTarget) {
      high = v;
      break;
    }
  }

  const range = Math.max(24, high - low);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const stretched = Math.max(0, Math.min(255, Math.round(((gray[p] - low) * 255) / range)));
    gray[p] = stretched;
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }
  ctx.putImageData(imageData, 0, 0);

  // Build Otsu-thresholded binary canvas from the contrast-stretched grayscale values
  const stretchHist = new Uint32Array(256);
  for (let p = 0; p < totalPixels; p++) {
    stretchHist[gray[p]]++;
  }

  let totalSum = 0;
  for (let t = 0; t < 256; t++) totalSum += t * stretchHist[t];

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += stretchHist[t];
    if (wB === 0) continue;
    const wF = totalPixels - wB;
    if (wF === 0) break;
    sumB += t * stretchHist[t];
    const mB = sumB / wB;
    const mF = (totalSum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVariance) {
      maxVariance = betweenVar;
      threshold = t;
    }
  }

  // Slightly bias threshold upward so thin dark text strokes don't break apart
  const tunedThreshold = Math.min(220, threshold + 12);

  const binaryCanvas = document.createElement('canvas');
  binaryCanvas.width = width;
  binaryCanvas.height = height;
  const binCtx = binaryCanvas.getContext('2d');
  if (binCtx) {
    const binData = binCtx.createImageData(width, height);
    const bd = binData.data;
    for (let i = 0, p = 0; i < bd.length; i += 4, p++) {
      const val = gray[p] <= tunedThreshold ? 0 : 255;
      bd[i] = val;
      bd[i + 1] = val;
      bd[i + 2] = val;
      bd[i + 3] = 255;
    }
    binCtx.putImageData(binData, 0, 0);
  }

  return { contrastCanvas, binaryCanvas };
}

/**
 * Returns a rotated copy of a canvas (90, 180, or 270 degrees) for orientation recovery.
 */
export function rotateCanvas(source: HTMLCanvasElement, degrees: 90 | 180 | 270): HTMLCanvasElement {
  const out = document.createElement('canvas');
  const swap = degrees === 90 || degrees === 270;
  out.width = swap ? source.height : source.width;
  out.height = swap ? source.width : source.height;

  const ctx = out.getContext('2d');
  if (!ctx) return source;

  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}
