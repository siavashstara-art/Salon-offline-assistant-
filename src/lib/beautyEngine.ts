import {
  BeautyParams,
  DEFAULT_FACE_PINS,
  WarpPins,
} from "./beautyProfile";
import {
  OverlayState,
  applyFacePrivacyOverlay,
  drawAllAccessories,
} from "./accessoriesEngine";

/**
 * Pure client-side portrait & body editing engine:
 * 1. 2D radial mesh warp (nose, cheeks, lips, chin/double-chin, waist, bust, hips)
 * 2. Skin-aware beauty retouching & skin tone/undertone shift
 * 3. Smart background blur / pixelate / replacement + optional manual privacy mask
 */

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

/** Smooth skin likelihood score (0..1) based on YCbCr human skin gamut. */
function skinWeight(r: number, g: number, b: number): number {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

  const cbOk = 1 - Math.min(1, Math.abs(cb - 108) / 29);
  const crOk = 1 - Math.min(1, Math.abs(cr - 150) / 27);
  const lumaOk =
    y < 36 ? 0 : y > 246 ? (255 - y) / 9 : Math.min(1, (y - 36) / 36);
  const w = cbOk * crOk * lumaOk;
  return w > 0 ? w * w : 0;
}

/** Fast separable box blur. */
function blurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius));
  const out = new Uint8ClampedArray(src.length);
  const tmp = new Uint8ClampedArray(src.length);
  const windowSize = r * 2 + 1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let x = -r; x <= r; x++) {
      const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
      const idx = rowOffset + cx * 4;
      sr += src[idx];
      sg += src[idx + 1];
      sb += src[idx + 2];
    }
    for (let x = 0; x < width; x++) {
      const outIdx = rowOffset + x * 4;
      tmp[outIdx] = sr / windowSize;
      tmp[outIdx + 1] = sg / windowSize;
      tmp[outIdx + 2] = sb / windowSize;
      tmp[outIdx + 3] = 255;

      const cOut = x - r < 0 ? 0 : x - r;
      const cIn = x + r + 1 >= width ? width - 1 : x + r + 1;
      const idxOut = rowOffset + cOut * 4;
      const idxIn = rowOffset + cIn * 4;
      sr += src[idxIn] - src[idxOut];
      sg += src[idxIn + 1] - src[idxOut + 1];
      sb += src[idxIn + 2] - src[idxOut + 2];
    }
  }

  for (let x = 0; x < width; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let y = -r; y <= r; y++) {
      const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
      const idx = (cy * width + x) * 4;
      sr += tmp[idx];
      sg += tmp[idx + 1];
      sb += tmp[idx + 2];
    }
    for (let y = 0; y < height; y++) {
      const outIdx = (y * width + x) * 4;
      out[outIdx] = sr / windowSize;
      out[outIdx + 1] = sg / windowSize;
      out[outIdx + 2] = sb / windowSize;
      out[outIdx + 3] = 255;

      const cOut = y - r < 0 ? 0 : y - r;
      const cIn = y + r + 1 >= height ? height - 1 : y + r + 1;
      const idxOut = (cOut * width + x) * 4;
      const idxIn = (cIn * width + x) * 4;
      sr += tmp[idxIn] - tmp[idxOut];
      sg += tmp[idxIn + 1] - tmp[idxOut + 1];
      sb += tmp[idxIn + 2] - tmp[idxOut + 2];
    }
  }

  return out;
}

/** Fast mosaic pixelation for privacy or editorial background effect. */
function pixelateRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number
): Uint8ClampedArray {
  const step = Math.max(3, Math.round(blockSize));
  const out = new Uint8ClampedArray(src.length);

  for (let by = 0; by < height; by += step) {
    const ey = Math.min(height, by + step);
    for (let bx = 0; bx < width; bx += step) {
      const ex = Math.min(width, bx + step);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let count = 0;
      for (let y = by; y < ey; y++) {
        const row = y * width * 4;
        for (let x = bx; x < ex; x++) {
          const i = row + x * 4;
          sr += src[i];
          sg += src[i + 1];
          sb += src[i + 2];
          count += 1;
        }
      }
      const ar = sr / count;
      const ag = sg / count;
      const ab = sb / count;
      for (let y = by; y < ey; y++) {
        const row = y * width * 4;
        for (let x = bx; x < ex; x++) {
          const i = row + x * 4;
          out[i] = ar;
          out[i + 1] = ag;
          out[i + 2] = ab;
          out[i + 3] = 255;
        }
      }
    }
  }
  return out;
}

interface WarpOp {
  type: "hPinch" | "vShift" | "bulge" | "vPinch";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  strength: number;
}

function buildWarpOps(
  params: BeautyParams,
  width: number,
  height: number,
  pins: WarpPins,
  isBodyFraming: boolean
): WarpOp[] {
  const ops: WarpOp[] = [];
  const scale = isBodyFraming ? 0.42 : 1.0;

  // Nose slimming (horizontal pinch)
  if (params.noseSlim > 0) {
    ops.push({
      type: "hPinch",
      cx: pins.nose.x * width,
      cy: pins.nose.y * height,
      rx: width * 0.095 * scale,
      ry: height * 0.1 * scale,
      strength: (params.noseSlim / 100) * 0.34,
    });
  }

  // Nose tip lift (vertical push upward / downward)
  if (params.noseLift !== 0) {
    ops.push({
      type: "vShift",
      cx: pins.nose.x * width,
      cy: (pins.nose.y + (isBodyFraming ? 0.015 : 0.03)) * height,
      rx: width * 0.075 * scale,
      ry: height * 0.065 * scale,
      // Negative dy pulls pixels upward from lower source coords -> lifts tip
      strength: (params.noseLift / 50) * height * 0.018 * scale,
    });
  }

  // Cheek volume (paired radial bulge)
  if (params.cheekVolume > 0) {
    const spread = (pins.cheeks.spread ?? (isBodyFraming ? 0.035 : 0.12)) * width;
    const strength = (params.cheekVolume / 100) * 0.24;
    const rx = width * 0.11 * scale;
    const ry = height * 0.095 * scale;
    ops.push(
      {
        type: "bulge",
        cx: pins.cheeks.x * width - spread,
        cy: pins.cheeks.y * height,
        rx,
        ry,
        strength,
      },
      {
        type: "bulge",
        cx: pins.cheeks.x * width + spread,
        cy: pins.cheeks.y * height,
        rx,
        ry,
        strength,
      }
    );
  }

  // Lip volume (subtle radial bulge)
  if (params.lipVolume > 0) {
    ops.push({
      type: "bulge",
      cx: pins.lips.x * width,
      cy: pins.lips.y * height,
      rx: width * 0.085 * scale,
      ry: height * 0.055 * scale,
      strength: (params.lipVolume / 100) * 0.28,
    });
  }

  // Double-chin / jawline tuck
  if (params.chinTuck > 0) {
    ops.push({
      type: "vPinch",
      cx: pins.chin.x * width,
      cy: pins.chin.y * height,
      rx: width * 0.18 * scale,
      ry: height * 0.085 * scale,
      strength: (params.chinTuck / 100) * 0.36,
    });
  }

  // Waist slimming (hourglass pinch)
  if (params.waistSlim > 0) {
    ops.push({
      type: "hPinch",
      cx: pins.waist.x * width,
      cy: pins.waist.y * height,
      rx: width * (isBodyFraming ? 0.26 : 0.36),
      ry: height * (isBodyFraming ? 0.11 : 0.16),
      strength: (params.waistSlim / 100) * 0.32,
    });
  }

  // Bust volume (paired outward bulge)
  if (params.bustVolume > 0) {
    const spread = (pins.bust.spread ?? (isBodyFraming ? 0.075 : 0.16)) * width;
    const rx = width * (isBodyFraming ? 0.11 : 0.16);
    const ry = height * (isBodyFraming ? 0.085 : 0.12);
    const strength = (params.bustVolume / 100) * 0.28;
    ops.push(
      {
        type: "bulge",
        cx: pins.bust.x * width - spread,
        cy: pins.bust.y * height,
        rx,
        ry,
        strength,
      },
      {
        type: "bulge",
        cx: pins.bust.x * width + spread,
        cy: pins.bust.y * height,
        rx,
        ry,
        strength,
      }
    );
  }

  // Hip volume (paired outward bulge / hourglass)
  if (params.hipVolume > 0) {
    const spread = (pins.hips.spread ?? (isBodyFraming ? 0.095 : 0.18)) * width;
    const rx = width * (isBodyFraming ? 0.14 : 0.18);
    const ry = height * (isBodyFraming ? 0.11 : 0.14);
    const strength = (params.hipVolume / 100) * 0.3;
    ops.push(
      {
        type: "bulge",
        cx: pins.hips.x * width - spread,
        cy: pins.hips.y * height,
        rx,
        ry,
        strength,
      },
      {
        type: "bulge",
        cx: pins.hips.x * width + spread,
        cy: pins.hips.y * height,
        rx,
        ry,
        strength,
      }
    );
  }

  return ops;
}

/** Apply smooth inverse-mapped radial mesh warps with bilinear sampling. */
function applySculptWarp(
  src: Uint8ClampedArray<ArrayBuffer>,
  width: number,
  height: number,
  ops: WarpOp[]
): Uint8ClampedArray<ArrayBuffer> {
  if (ops.length === 0) return src;
  const out = new Uint8ClampedArray(src.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sx = x;
      let sy = y;

      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        const dx = sx - op.cx;
        const dy = sy - op.cy;
        const nx = dx / op.rx;
        const ny = dy / op.ry;
        const d2 = nx * nx + ny * ny;
        if (d2 >= 1) continue;

        const falloff = (1 - d2) * (1 - d2);

        if (op.type === "hPinch") {
          // Sample slightly farther from center to pinch inward
          sx += dx * op.strength * falloff;
        } else if (op.type === "vShift") {
          // Pull pixels upward for nose tip lift
          sy += op.strength * falloff;
        } else if (op.type === "vPinch") {
          // Tuck double-chin inward & upward slightly
          sx += dx * op.strength * 0.65 * falloff;
          sy += Math.max(0, dy + op.ry * 0.35) * op.strength * 0.55 * falloff;
        } else if (op.type === "bulge") {
          // Sample closer to center to magnify / enlarge region smoothly
          sx -= dx * op.strength * falloff;
          sy -= dy * op.strength * falloff;
        }
      }

      // Clamp source coordinates and bilinearly interpolate
      const clampedX = sx < 0 ? 0 : sx >= width - 1 ? width - 1.001 : sx;
      const clampedY = sy < 0 ? 0 : sy >= height - 1 ? height - 1.001 : sy;
      const x0 = clampedX | 0;
      const y0 = clampedY | 0;
      const fx = clampedX - x0;
      const fy = clampedY - y0;

      const i00 = (y0 * width + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + width * 4;
      const i11 = i01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const dst = (y * width + x) * 4;
      out[dst] =
        src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
      out[dst + 1] =
        src[i00 + 1] * w00 +
        src[i10 + 1] * w10 +
        src[i01 + 1] * w01 +
        src[i11 + 1] * w11;
      out[dst + 2] =
        src[i00 + 2] * w00 +
        src[i10 + 2] * w10 +
        src[i01 + 2] * w01 +
        src[i11 + 2] * w11;
      out[dst + 3] = 255;
    }
  }

  return out;
}

/**
 * Compute a smooth background probability mask (0 = foreground subject, 1 = background)
 * by sampling edge border colors and combining color distance with a subtle spatial prior.
 */
function computeBackgroundMask(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity: number
): Float32Array {
  const mask = new Float32Array(width * height);

  // Sample average edge colors from left, right, and top strips
  const sampleStrip = (
    xStart: number,
    xEnd: number,
    yStart: number,
    yEnd: number
  ): [number, number, number] => {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let c = 0;
    const step = 2;
    for (let y = yStart; y < yEnd; y += step) {
      const row = y * width * 4;
      for (let x = xStart; x < xEnd; x += step) {
        const i = row + x * 4;
        sr += src[i];
        sg += src[i + 1];
        sb += src[i + 2];
        c += 1;
      }
    }
    return c > 0 ? [sr / c, sg / c, sb / c] : [200, 200, 200];
  };

  const marginX = Math.max(4, Math.round(width * 0.08));
  const marginY = Math.max(4, Math.round(height * 0.08));
  const leftBg = sampleStrip(0, marginX, 0, Math.round(height * 0.72));
  const rightBg = sampleStrip(
    width - marginX,
    width,
    0,
    Math.round(height * 0.72)
  );
  const topBg = sampleStrip(marginX, width - marginX, 0, marginY);

  const thresh = 14 + (sensitivity / 100) * 68;
  const feather = 16 + (sensitivity / 100) * 18;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    // Vertical interpolation toward top/side studio wall
    const topMix = Math.max(0, 1 - ny * 1.8);
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const sideR = leftBg[0] * (1 - nx) + rightBg[0] * nx;
      const sideG = leftBg[1] * (1 - nx) + rightBg[1] * nx;
      const sideB = leftBg[2] * (1 - nx) + rightBg[2] * nx;

      const bgR = sideR * (1 - topMix * 0.45) + topBg[0] * (topMix * 0.45);
      const bgG = sideG * (1 - topMix * 0.45) + topBg[1] * (topMix * 0.45);
      const bgB = sideB * (1 - topMix * 0.45) + topBg[2] * (topMix * 0.45);

      const i = (y * width + x) * 4;
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];

      // Perceptual weighted color distance
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);

      // Center subject prior (keeps eyes/skin/torso protected inside center column)
      const dx = (nx - 0.5) / 0.27;
      const dy = (ny - 0.52) / 0.46;
      const ellipseDist = Math.sqrt(dx * dx + dy * dy);
      const spatialBoost = ellipseDist < 0.72 ? -14 * (1 - ellipseDist / 0.72) : (ellipseDist - 0.72) * 16;

      // Skin protection: never erase detected skin tones as background
      const sw = skinWeight(r, g, b);
      const skinProtect = sw > 0.2 ? sw * 26 : 0;

      const adjusted = dist + skinProtect - spatialBoost;
      let bgProb = 1 - (adjusted - thresh) / feather;
      if (bgProb < 0) bgProb = 0;
      else if (bgProb > 1) bgProb = 1;
      // Smoothstep edge
      mask[y * width + x] = bgProb * bgProb * (3 - 2 * bgProb);
    }
  }

  return mask;
}

export interface RenderOptions {
  maxDimension?: number;
  isBodyFraming?: boolean;
  pins?: WarpPins;
  backdropImage?: HTMLImageElement | null;
  backdropColor?: string | null;
  manualMaskCanvas?: HTMLCanvasElement | null;
  manualMaskMode?: "blur" | "pixelate";
  overlay?: OverlayState;
}

let manualMaskTmpCanvas: HTMLCanvasElement | null = null;

export function renderBeautyToCanvas(
  source: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  target: HTMLCanvasElement,
  params: BeautyParams,
  maxDimensionOrOptions: number | RenderOptions = 1200
): void {
  const options: RenderOptions =
    typeof maxDimensionOrOptions === "number"
      ? { maxDimension: maxDimensionOrOptions }
      : maxDimensionOrOptions;

  const maxDimension = options.maxDimension ?? 1200;
  const rawWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const rawHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!rawWidth || !rawHeight) return;

  const scale = Math.min(1, maxDimension / Math.max(rawWidth, rawHeight));
  const width = Math.max(1, Math.round(rawWidth * scale));
  const height = Math.max(1, Math.round(rawHeight * scale));

  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }

  const ctx = target.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.drawImage(source, 0, 0, width, height);

  const hasManualMask = Boolean(options.manualMaskCanvas);
  const hasWarp =
    params.noseSlim > 0 ||
    params.noseLift !== 0 ||
    params.cheekVolume > 0 ||
    params.lipVolume > 0 ||
    params.chinTuck > 0 ||
    params.waistSlim > 0 ||
    params.bustVolume > 0 ||
    params.hipVolume > 0;
  const hasRetouch =
    params.smoothing !== 0 ||
    params.brightness !== 0 ||
    params.contrast !== 0 ||
    params.warmth !== 0 ||
    params.saturation !== 0 ||
    params.highlights !== 0 ||
    params.blush !== 0 ||
    params.sharpness !== 0 ||
    params.glow !== 0 ||
    params.vignette !== 0 ||
    params.skinTone !== 0 ||
    params.skinUndertone !== 0;
  const hasBg = params.bgMode !== "none";
  const hasOverlay = Boolean(
    options.overlay &&
      (options.overlay.privacy.facePixelate ||
        options.overlay.privacy.faceBlur ||
        options.overlay.lens.colorId !== "none" ||
        Object.values(options.overlay.accessories).some((a) => a.enabled))
  );
  const needsPixelPass = hasWarp || hasRetouch || hasBg || hasManualMask;

  if (!needsPixelPass && !hasOverlay) return;

  const activePins = params.warpPins || options.pins || DEFAULT_FACE_PINS;

  if (needsPixelPass) {
    const imageData = ctx.getImageData(0, 0, width, height);
    let src = imageData.data;

  // 1. Clinic / Modeling 2D Mesh Warp
  if (hasWarp) {
    const ops = buildWarpOps(
      params,
      width,
      height,
      activePins,
      Boolean(options.isBodyFraming)
    );
    src = applySculptWarp(src, width, height, ops);
  }

  // 2. Retouching & Skin Tone Adjustment
  if (hasRetouch) {
    const needsSoft =
      params.smoothing > 0 || params.sharpness > 0 || params.glow > 0;
    const radius = Math.max(2, Math.round(Math.min(width, height) * 0.011));
    const soft = needsSoft ? blurRGBA(src, width, height, radius) : null;

    const smoothStrength = params.smoothing / 100;
    const sharpStrength = params.sharpness / 100;
    const glowStrength = (params.glow / 100) * 0.36;
    const blushStrength = (params.blush / 100) * 0.28;
    const brightOffset = params.brightness * 1.15;
    const contrastFactor = Math.pow((params.contrast + 100) / 100, 1.45);
    const warmthShift = params.warmth * 0.55;
    const satFactor = 1 + params.saturation / 75;
    const liftStrength = params.highlights / 100;
    const vignetteStrength = (params.vignette / 100) * 0.55;
    const toneShift = params.skinTone; // -50 lighter .. +50 deeper tan
    const undertoneShift = params.skinUndertone; // -50 cool .. +50 warm

    const cx = width / 2;
    const cy = height * 0.46;
    const maxDist = Math.sqrt(cx * cx + Math.max(cy, height - cy) ** 2);

    for (let y = 0; y < height; y++) {
      const dy = y - cy;
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        let r = src[idx];
        let g = src[idx + 1];
        let b = src[idx + 2];

        const sw =
          smoothStrength > 0 ||
          blushStrength > 0 ||
          liftStrength !== 0 ||
          toneShift !== 0 ||
          undertoneShift !== 0
            ? skinWeight(r, g, b)
            : 0;

        if (soft) {
          const br = soft[idx];
          const bg = soft[idx + 1];
          const bb = soft[idx + 2];

          if (smoothStrength > 0 && sw > 0.01) {
            const diff =
              (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
            const edgeKeep = diff > 30 ? 0 : 1 - diff / 30;
            const mix = smoothStrength * sw * edgeKeep * 0.78;
            r = r + (br - r) * mix;
            g = g + (bg - g) * mix;
            b = b + (bb - b) * mix;
          }

          if (sharpStrength > 0) {
            const detailMask = 1 - Math.min(0.65, sw * 0.65);
            const amt = sharpStrength * 0.9 * detailMask;
            r = r + (r - br) * amt;
            g = g + (g - bg) * amt;
            b = b + (b - bb) * amt;
          }

          if (glowStrength > 0) {
            const bLuma = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;
            const gMix = glowStrength * Math.max(0, bLuma - 0.15);
            r = r + (255 - ((255 - r) * (255 - br)) / 255 - r) * gMix;
            g = g + (255 - ((255 - g) * (255 - bg)) / 255 - g) * gMix;
            b = b + (255 - ((255 - b) * (255 - bb)) / 255 - b) * gMix;
          }
        }

        // Skin Tone (Fair <-> Bronze/Tan) strictly on skin gamut
        if (toneShift !== 0 && sw > 0.02) {
          const t = (toneShift / 50) * sw;
          if (t < 0) {
            // Fair / brighten skin smoothly without blowing highlights
            const f = -t * 0.34;
            r = r + (255 - r) * f;
            g = g + (255 - g) * f * 0.96;
            b = b + (255 - b) * f * 0.92;
          } else {
            // Rich tan / bronze skin tone curve
            r = r * (1 - t * 0.14) + t * 8;
            g = g * (1 - t * 0.24);
            b = b * (1 - t * 0.34);
          }
        }

        // Skin Undertone (Cool Rose <-> Golden Olive)
        if (undertoneShift !== 0 && sw > 0.02) {
          const u = (undertoneShift / 50) * sw;
          r += u * 16;
          g += u * 5;
          b -= u * 18;
        }

        if (liftStrength !== 0) {
          const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const shadowMask = 1 - luma * luma;
          const boost = liftStrength * (0.25 + 0.55 * sw) * shadowMask * 52;
          r += boost;
          g += boost * 0.98;
          b += boost * 0.95;
        }

        if (blushStrength > 0 && sw > 0.08) {
          const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const midMask = Math.max(0, 1 - Math.abs(luma - 0.58) / 0.36);
          const bm = blushStrength * sw * midMask;
          r += bm * 38;
          g -= bm * 6;
          b += bm * 10;
        }

        if (brightOffset !== 0) {
          r += brightOffset;
          g += brightOffset;
          b += brightOffset;
        }

        if (params.contrast !== 0) {
          r = (r - 128) * contrastFactor + 128;
          g = (g - 128) * contrastFactor + 128;
          b = (b - 128) * contrastFactor + 128;
        }

        if (warmthShift !== 0) {
          r += warmthShift;
          g += warmthShift * 0.18;
          b -= warmthShift * 0.85;
        }

        if (params.saturation !== 0) {
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          r = luma + (r - luma) * satFactor;
          g = luma + (g - luma) * satFactor;
          b = luma + (b - luma) * satFactor;
        }

        if (vignetteStrength > 0) {
          const dx = x - cx;
          const normDist = Math.sqrt(dx * dx + dy * dy) / maxDist;
          const vFactor =
            1 -
            Math.pow(Math.max(0, normDist - 0.32) / 0.68, 1.8) *
              vignetteStrength;
          r *= vFactor;
          g *= vFactor;
          b *= vFactor;
        }

        src[idx] = clampByte(r);
        src[idx + 1] = clampByte(g);
        src[idx + 2] = clampByte(b);
      }
    }
  }

  // 3. Background Blur / Pixelate / Replace
  if (hasBg && params.bgStrength > 0) {
    const bgMask = computeBackgroundMask(
      src,
      width,
      height,
      params.bgSensitivity
    );
    let bgPixels: Uint8ClampedArray | null = null;

    if (params.bgMode === "blur") {
      const blurRad = Math.max(
        3,
        Math.round((params.bgStrength / 100) * Math.min(width, height) * 0.045)
      );
      bgPixels = blurRGBA(src, width, height, blurRad);
    } else if (params.bgMode === "pixelate") {
      const block = Math.max(
        4,
        Math.round((params.bgStrength / 100) * Math.min(width, height) * 0.06)
      );
      bgPixels = pixelateRGBA(src, width, height, block);
    } else if (params.bgMode === "replace") {
      const bgCanvas = document.createElement("canvas");
      bgCanvas.width = width;
      bgCanvas.height = height;
      const bCtx = bgCanvas.getContext("2d");
      if (bCtx) {
        if (options.backdropImage && options.backdropImage.width > 0) {
          // Cover crop backdrop to match portrait aspect ratio
          const iw = options.backdropImage.width;
          const ih = options.backdropImage.height;
          const coverScale = Math.max(width / iw, height / ih);
          const sw = width / coverScale;
          const sh = height / coverScale;
          const sx = (iw - sw) / 2;
          const sy = (ih - sh) / 2;
          bCtx.drawImage(options.backdropImage, sx, sy, sw, sh, 0, 0, width, height);
        } else {
          bCtx.fillStyle = options.backdropColor || "#EFECE7";
          bCtx.fillRect(0, 0, width, height);
        }
        bgPixels = bCtx.getImageData(0, 0, width, height).data;
      }
    }

    if (bgPixels) {
      const mixStrength =
        params.bgMode === "replace" ? params.bgStrength / 100 : 1;
      for (let i = 0; i < width * height; i++) {
        const m = bgMask[i] * mixStrength;
        if (m <= 0.005) continue;
        const idx = i * 4;
        src[idx] = src[idx] + (bgPixels[idx] - src[idx]) * m;
        src[idx + 1] = src[idx + 1] + (bgPixels[idx + 1] - src[idx + 1]) * m;
        src[idx + 2] = src[idx + 2] + (bgPixels[idx + 2] - src[idx + 2]) * m;
      }
    }
  }

  // 4. Manual Freehand Privacy Brush Overlay (Pixelate or Blur painted regions)
  if (hasManualMask && options.manualMaskCanvas) {
    if (!manualMaskTmpCanvas) {
      manualMaskTmpCanvas = document.createElement("canvas");
    }
    if (manualMaskTmpCanvas.width !== width || manualMaskTmpCanvas.height !== height) {
      manualMaskTmpCanvas.width = width;
      manualMaskTmpCanvas.height = height;
    }
    const mCtx = manualMaskTmpCanvas.getContext("2d");
    if (mCtx) {
      mCtx.clearRect(0, 0, width, height);
      mCtx.drawImage(options.manualMaskCanvas, 0, 0, width, height);
      const mData = mCtx.getImageData(0, 0, width, height).data;
      let hasAnyStroke = false;
      for (let idx = 3; idx < mData.length; idx += 4) {
        if (mData[idx] > 10) {
          hasAnyStroke = true;
          break;
        }
      }
      if (hasAnyStroke) {
        const brushEffect =
          options.manualMaskMode === "blur"
            ? blurRGBA(src, width, height, Math.max(8, Math.round(Math.min(width, height) * 0.032)))
            : pixelateRGBA(src, width, height, Math.max(10, Math.round(Math.min(width, height) * 0.042)));
        for (let i = 0; i < width * height; i++) {
          const alpha = mData[i * 4 + 3] / 255;
          if (alpha <= 0.02) continue;
          const idx = i * 4;
          src[idx] = src[idx] + (brushEffect[idx] - src[idx]) * alpha;
          src[idx + 1] = src[idx + 1] + (brushEffect[idx + 1] - src[idx + 1]) * alpha;
          src[idx + 2] = src[idx + 2] + (brushEffect[idx + 2] - src[idx + 2]) * alpha;
        }
      }
    }
  }

    imageData.data.set(src);
    ctx.putImageData(imageData, 0, 0);
  }

  // 5. Accessories, Masks, Jewelry, Eye Lenses, Tattoos & Piercings
  if (options.overlay) {
    drawAllAccessories(ctx, width, height, options.overlay);
    // 6. Live Face Privacy Mask (Pixelate / Blur) always sits on top when enabled
    applyFacePrivacyOverlay(
      ctx,
      width,
      height,
      activePins.nose.x,
      activePins.nose.y,
      options.overlay.privacy
    );
  }
}

/** Load an image URL into an HTMLImageElement ready for canvas operations. */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("بارگذاری تصویر ناموفق بود."));
    img.src = src;
  });
}
