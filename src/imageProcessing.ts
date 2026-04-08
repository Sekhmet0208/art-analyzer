import type { AnalysisResult } from './types';

declare const cv: any;

function safeStep<T>(step: string, fn: () => T): T {
  try {
    return fn();
  } catch (e: any) {
    const msg = e instanceof Error ? e.message : typeof e === 'number' ? `OpenCV internal error (code: ${e})` : String(e);
    throw new Error(`Step "${step}" failed: ${msg}`);
  }
}

function imageToMat(img: HTMLImageElement): any {
  const canvas = document.createElement('canvas');
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Image has zero dimensions');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return cv.imread(canvas);
}

function matToDataURL(mat: any): string {
  const canvas = document.createElement('canvas');
  canvas.width = mat.cols;
  canvas.height = mat.rows;
  cv.imshow(canvas, mat);
  return canvas.toDataURL('image/png');
}

function checkBlur(mat: any): boolean {
  const gray = new cv.Mat();
  cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
  const laplacian = new cv.Mat();
  cv.Laplacian(gray, laplacian, cv.CV_64F);
  const mean = new cv.Mat();
  const stddev = new cv.Mat();
  cv.meanStdDev(laplacian, mean, stddev);
  const variance = stddev.data64F[0] ** 2;
  gray.delete(); laplacian.delete(); mean.delete(); stddev.delete();
  return variance < 100;
}

function isLowContrast(mat: any): boolean {
  const gray = new cv.Mat();
  cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
  const mean = new cv.Mat();
  const stddev = new cv.Mat();
  cv.meanStdDev(gray, mean, stddev);
  const std = stddev.data64F[0];
  gray.delete(); mean.delete(); stddev.delete();
  return std < 40;
}

function enhanceContrast(mat: any): any {
  const rgb = new cv.Mat();
  cv.cvtColor(mat, rgb, cv.COLOR_RGBA2RGB);
  const yuv = new cv.Mat();
  cv.cvtColor(rgb, yuv, cv.COLOR_RGB2YUV);
  rgb.delete();
  const channels = new cv.MatVector();
  cv.split(yuv, channels);
  const yOut = new cv.Mat();
  const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8));
  clahe.apply(channels.get(0), yOut);
  clahe.delete();
  channels.set(0, yOut);
  cv.merge(channels, yuv);
  yOut.delete(); channels.delete();
  const resultRgb = new cv.Mat();
  cv.cvtColor(yuv, resultRgb, cv.COLOR_YUV2RGB);
  yuv.delete();
  const result = new cv.Mat();
  cv.cvtColor(resultRgb, result, cv.COLOR_RGB2RGBA);
  resultRgb.delete();
  return result;
}

function createRedMask(mat: any): any {
  const rgb = new cv.Mat();
  cv.cvtColor(mat, rgb, cv.COLOR_RGBA2RGB);
  const hsv = new cv.Mat();
  cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
  rgb.delete();

  const mask = new cv.Mat.zeros(hsv.rows, hsv.cols, cv.CV_8UC1);
  for (let y = 0; y < hsv.rows; y++) {
    for (let x = 0; x < hsv.cols; x++) {
      const h = hsv.ucharPtr(y, x)[0];
      const s = hsv.ucharPtr(y, x)[1];
      const v = hsv.ucharPtr(y, x)[2];
      if ((h <= 20 || h >= 155) && s >= 35 && v >= 35) {
        mask.ucharPtr(y, x)[0] = 255;
      }
    }
  }
  hsv.delete();

  const kernH = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(7, 1));
  cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, kernH);
  kernH.delete();
  const kernV = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, 3));
  cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernV);
  kernV.delete();

  return mask;
}

interface LineBand {
  center: number;
  start: number;
  end: number;
  strength: number;
  widthRatio: number;
}

function findBands(mask: any, direction: 'horizontal' | 'vertical'): LineBand[] {
  const rows = direction === 'horizontal' ? mask.rows : mask.cols;
  const cols = direction === 'horizontal' ? mask.cols : mask.rows;

  const projection = new Float64Array(rows);
  for (let i = 0; i < rows; i++) {
    let sum = 0;
    for (let j = 0; j < cols; j++) {
      const y = direction === 'horizontal' ? i : j;
      const x = direction === 'horizontal' ? j : i;
      sum += mask.ucharPtr(y, x)[0];
    }
    projection[i] = sum;
  }

  const minStrength = cols * 0.08;
  const peaks: LineBand[] = [];
  let inPeak = false;
  let peakStart = 0;

  for (let i = 0; i < rows; i++) {
    if (projection[i] > minStrength) {
      if (!inPeak) { peakStart = i; inPeak = true; }
    } else {
      if (inPeak) {
        const peakEnd = i;
        let strength = 0;
        for (let j = peakStart; j < peakEnd; j++) strength += projection[j];
        const thickness = peakEnd - peakStart;
        const widthRatio = strength / (thickness * cols);
        peaks.push({
          center: Math.round((peakStart + peakEnd) / 2),
          start: peakStart,
          end: peakEnd,
          strength,
          widthRatio,
        });
        inPeak = false;
      }
    }
  }
  if (inPeak) {
    let strength = 0;
    for (let j = peakStart; j < rows; j++) strength += projection[j];
    const thickness = rows - peakStart;
    const widthRatio = strength / (thickness * cols);
    peaks.push({ center: Math.round((peakStart + rows) / 2), start: peakStart, end: rows, strength, widthRatio });
  }

  peaks.sort((a, b) => a.center - b.center);

  const merged: LineBand[] = [];
  for (const peak of peaks) {
    if (merged.length > 0) {
      const last = merged[merged.length - 1];
      if (peak.start - last.end < Math.max(cols * 0.01, 3)) {
        last.end = peak.end;
        last.center = Math.round((last.start + last.end) / 2);
        last.strength += peak.strength;
        last.widthRatio = Math.max(last.widthRatio, peak.widthRatio);
        continue;
      }
    }
    merged.push({ ...peak });
  }

  return merged.filter(p => p.widthRatio > 0.08 && p.strength > cols * 0.15);
}

interface TLineResult {
  tLineRegion: any;
  annotatedMat: any;
  detected: boolean;
}

function detectLines(mat: any): TLineResult {
  const mask = createRedMask(mat);

  const hBands = findBands(mask, 'horizontal');
  const vBands = findBands(mask, 'vertical');

  const useHorizontal = hBands.length >= vBands.length;

  const lines = useHorizontal ? hBands : vBands;
  const totalSpan = useHorizontal ? mat.rows : mat.cols;
  const lineThicknessLimit = totalSpan * 0.25;

  const validLines = lines.filter(l => (l.end - l.start) < lineThicknessLimit);

  const annotated = mat.clone();
  const cyan = new cv.Scalar(0, 255, 255, 255);
  const green = new cv.Scalar(0, 255, 0, 255);
  const redColor = new cv.Scalar(255, 80, 80, 255);
  const fontScale = Math.max(0.4, Math.min(mat.cols, mat.rows) / 500);
  const pad = Math.max(Math.round(totalSpan * 0.01), 2);

  let tLine: LineBand | null = null;
  let cLine: LineBand | null = null;

  if (validLines.length >= 1) {
    validLines.sort((a, b) => b.strength - a.strength);
    cLine = validLines[0];

    const minGap = totalSpan * 0.05;
    const maxGap = totalSpan * 0.45;

    let bestT: LineBand | null = null;
    let bestStrength = 0;
    for (let i = 1; i < validLines.length; i++) {
      const gap = Math.abs(validLines[i].center - cLine.center);
      if (gap >= minGap && gap <= maxGap && validLines[i].strength > bestStrength) {
        bestStrength = validLines[i].strength;
        bestT = validLines[i];
      }
    }
    tLine = bestT;
  }

  const detected = tLine !== null;

  const drawRect = (line: LineBand, color: any, label: string) => {
    let rx: number, ry: number, rw: number, rh: number;
    if (useHorizontal) {
      rx = 0;
      ry = Math.max(0, line.start - pad);
      rw = mat.cols;
      rh = Math.min(mat.rows - ry, (line.end - line.start) + pad * 2);
    } else {
      rx = Math.max(0, line.start - pad);
      ry = 0;
      rw = Math.min(mat.cols - rx, (line.end - line.start) + pad * 2);
      rh = mat.rows;
    }
    cv.rectangle(annotated, new cv.Point(rx, ry), new cv.Point(rx + rw, ry + rh), color, 3);
    const labelPos = Math.max(ry - 8, 15);
    cv.putText(annotated, label, new cv.Point(rx + 5, labelPos), cv.FONT_HERSHEY_SIMPLEX, fontScale, color, 2);
  };

  if (cLine) drawRect(cLine, green, 'C');
  if (tLine) {
    drawRect(tLine, cyan, 'T');
  }

  let tLineRegion: any;
  if (tLine) {
    let rx: number, ry: number, rw: number, rh: number;
    if (useHorizontal) {
      rx = 0;
      ry = Math.max(0, tLine.start - pad);
      rw = mat.cols;
      rh = Math.min(mat.rows - ry, (tLine.end - tLine.start) + pad * 2);
    } else {
      rx = Math.max(0, tLine.start - pad);
      ry = 0;
      rw = Math.min(mat.cols - rx, (tLine.end - tLine.start) + pad * 2);
      rh = mat.rows;
    }
    tLineRegion = mat.roi({ x: rx, y: ry, width: rw, height: rh }).clone();
  } else {
    const bandH = Math.max(Math.round(totalSpan * 0.04), 6);
    let rx: number, ry: number, rw: number, rh: number;
    if (cLine) {
      const tExpected = cLine.center + Math.round(totalSpan * 0.2);
      if (useHorizontal) {
        ry = Math.max(0, Math.min(mat.rows - bandH, tExpected - bandH / 2));
        rx = 0; rw = mat.cols; rh = bandH;
      } else {
        rx = Math.max(0, Math.min(mat.cols - bandH, tExpected - bandH / 2));
        ry = 0; rw = bandH; rh = mat.rows;
      }
    } else {
      if (useHorizontal) {
        ry = Math.round(mat.rows * 0.6); rx = 0; rw = mat.cols; rh = bandH;
      } else {
        rx = Math.round(mat.cols * 0.6); ry = 0; rw = bandH; rh = mat.rows;
      }
    }

    cv.rectangle(annotated, new cv.Point(rx, ry), new cv.Point(rx + rw, ry + rh), redColor, 2);
    cv.putText(annotated, 'T (not found)', new cv.Point(rx + 5, Math.max(ry - 8, 15)),
      cv.FONT_HERSHEY_SIMPLEX, fontScale, redColor, 2);

    tLineRegion = mat.roi({ x: rx, y: ry, width: rw, height: rh }).clone();
  }

  mask.delete();

  return { tLineRegion, annotatedMat: annotated, detected };
}

function extractLineOnly(mat: any): any {
  const rgb = new cv.Mat();
  cv.cvtColor(mat, rgb, cv.COLOR_RGBA2RGB);

  const mask = new cv.Mat.zeros(rgb.rows, rgb.cols, cv.CV_8UC1);
  for (let y = 0; y < rgb.rows; y++) {
    for (let x = 0; x < rgb.cols; x++) {
      const r = rgb.ucharPtr(y, x)[0];
      const g = rgb.ucharPtr(y, x)[1];
      const b = rgb.ucharPtr(y, x)[2];
      if (r > g * 1.3 && r > b * 1.3 && r > 80) {
        mask.ucharPtr(y, x)[0] = 255;
      }
    }
  }
  rgb.delete();

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  hierarchy.delete();

  if (contours.size() === 0) {
    mask.delete(); contours.delete();
    return mat;
  }

  let bestIdx = 0, bestArea = 0;
  for (let i = 0; i < contours.size(); i++) {
    const a = cv.contourArea(contours.get(i));
    if (a > bestArea) { bestArea = a; bestIdx = i; }
  }
  const br = cv.boundingRect(contours.get(bestIdx));
  contours.delete(); mask.delete();

  const pad = 3;
  const rx = Math.max(0, br.x - pad);
  const ry = Math.max(0, br.y - pad);
  const rw = Math.min(mat.cols - rx, br.width + pad * 2);
  const rh = Math.min(mat.rows - ry, br.height + pad * 2);
  return mat.roi({ x: rx, y: ry, width: rw, height: rh }).clone();
}

function isRed(r: number, g: number, b: number): boolean {
  return r > g * 1.2 && r > b * 1.2 && r > 60;
}

function computeHistograms(mat: any): { rgb: { r: number[]; g: number[]; b: number[] }; hue: number[] } {
  const rgbMat = new cv.Mat();
  cv.cvtColor(mat, rgbMat, cv.COLOR_RGBA2RGB);

  const rgb = { r: new Array(256).fill(0), g: new Array(256).fill(0), b: new Array(256).fill(0) };
  const hue = new Array(180).fill(0);

  for (let y = 0; y < rgbMat.rows; y++) {
    for (let x = 0; x < rgbMat.cols; x++) {
      const r = rgbMat.ucharPtr(y, x)[0];
      const g = rgbMat.ucharPtr(y, x)[1];
      const b = rgbMat.ucharPtr(y, x)[2];
      if (isRed(r, g, b)) {
        rgb.r[r]++; rgb.g[g]++; rgb.b[b]++;
      }
    }
  }

  const hsv = new cv.Mat();
  cv.cvtColor(rgbMat, hsv, cv.COLOR_RGB2HSV);
  for (let y = 0; y < hsv.rows; y++) {
    for (let x = 0; x < hsv.cols; x++) {
      const r = rgbMat.ucharPtr(y, x)[0];
      const g = rgbMat.ucharPtr(y, x)[1];
      const b = rgbMat.ucharPtr(y, x)[2];
      if (isRed(r, g, b)) {
        const h = hsv.ucharPtr(y, x)[0];
        if (h < 180) hue[h]++;
      }
    }
  }

  rgbMat.delete(); hsv.delete();
  return { rgb, hue };
}

function computeStats(mat: any): { dominantColor: string; meanR: number; meanG: number; meanB: number; redPinkPercentage: number } {
  const rgbMat = new cv.Mat();
  cv.cvtColor(mat, rgbMat, cv.COLOR_RGBA2RGB);

  let totalR = 0, totalG = 0, totalB = 0;
  const colorCounts: Record<string, number> = {};
  let linePixels = 0;
  const totalPixels = mat.rows * mat.cols;

  for (let y = 0; y < rgbMat.rows; y++) {
    for (let x = 0; x < rgbMat.cols; x++) {
      const r = rgbMat.ucharPtr(y, x)[0];
      const g = rgbMat.ucharPtr(y, x)[1];
      const b = rgbMat.ucharPtr(y, x)[2];
      if (isRed(r, g, b)) {
        totalR += r; totalG += g; totalB += b;
        const hex = '#' + r.toString(16).padStart(2, '0') + g.toString(16).padStart(2, '0') + b.toString(16).padStart(2, '0');
        colorCounts[hex] = (colorCounts[hex] || 0) + 1;
        linePixels++;
      }
    }
  }
  rgbMat.delete();

  if (linePixels === 0) {
    return { dominantColor: '#ffffff', meanR: 255, meanG: 255, meanB: 255, redPinkPercentage: 0 };
  }

  let dominantColor = '#ff0000', maxCount = 0;
  for (const [hex, cnt] of Object.entries(colorCounts)) {
    if (cnt > maxCount) { maxCount = cnt; dominantColor = hex; }
  }

  return {
    dominantColor,
    meanR: Math.round(totalR / linePixels),
    meanG: Math.round(totalG / linePixels),
    meanB: Math.round(totalB / linePixels),
    redPinkPercentage: Math.round((linePixels / totalPixels) * 10000) / 100,
  };
}

export async function processImage(imageElement: HTMLImageElement): Promise<AnalysisResult> {
  const warnings: string[] = [];

  let mat = safeStep('load image', () => imageToMat(imageElement));

  const maxDim = 1500;
  if (mat.rows > maxDim || mat.cols > maxDim) {
    const scale = maxDim / Math.max(mat.rows, mat.cols);
    const newW = Math.round(mat.cols * scale);
    const newH = Math.round(mat.rows * scale);
    const resized = new cv.Mat();
    cv.resize(mat, resized, new cv.Size(newW, newH));
    mat.delete();
    mat = resized;
    warnings.push(`Image resized to ${newW}x${newH} for faster processing.`);
  }

  const isBlurry = safeStep('blur check', () => checkBlur(mat));
  if (isBlurry) warnings.push('Image appears blurry. Consider retaking for better results.');

  const lowContrast = safeStep('contrast check', () => isLowContrast(mat));
  if (lowContrast) {
    warnings.push('Low contrast detected. Applied CLAHE enhancement.');
    try {
      const enhanced = safeStep('enhance contrast', () => enhanceContrast(mat));
      mat.delete();
      mat = enhanced;
    } catch { warnings.push('CLAHE failed, using original.'); }
  }

  const tLineResult = safeStep('detect lines', () => detectLines(mat));

  if (!tLineResult.detected) {
    warnings.push('T-line not detected / likely NEGATIVE result.');
  } else {
    warnings.push('T-line detected — possible POSITIVE result. Please verify visually.');
  }

  const lineOnly = safeStep('extract line', () => extractLineOnly(tLineResult.tLineRegion));
  const histograms = safeStep('histograms', () => computeHistograms(lineOnly));
  const stats = safeStep('stats', () => computeStats(lineOnly));
  const annotatedURL = safeStep('render annotated', () => matToDataURL(tLineResult.annotatedMat));
  const cropURL = safeStep('render crop', () => matToDataURL(lineOnly));

  mat.delete();
  tLineResult.tLineRegion.delete();
  tLineResult.annotatedMat.delete();
  if (lineOnly !== tLineResult.tLineRegion) lineOnly.delete();

  return {
    correctedImage: annotatedURL,
    annotatedImage: annotatedURL,
    croppedTLine: cropURL,
    rgbHistogram: histograms.rgb,
    hueHistogram: { bins: histograms.hue },
    stats,
    tLineDetected: tLineResult.detected,
    blurWarning: isBlurry,
    lowContrastWarning: lowContrast,
    multipleKitsWarning: false,
    warnings,
  };
}
