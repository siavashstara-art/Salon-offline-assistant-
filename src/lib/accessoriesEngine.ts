/**
 * Real client-side Canvas overlay engine for:
 * - Venetian masquerade mask (ماسک بالماسکه)
 * - Gulf gold-embroidered face veil (نقاب خلیجی)
 * - Royal bridal tiara/crown (تاج عروس)
 * - Gold pearl earrings & necklace (جواهرات و گوشواره)
 * - Fine-line tattoos (تاتو با ترکیب multiply واقعی روی پوست)
 * - Lip / eyebrow / cheek / tongue piercings (پیرسینگ)
 * - Natural eye color contact lenses (لنز چشم)
 */

export type AccessoryId =
  | "masquerade"
  | "gulf_mask"
  | "crown"
  | "headband"
  | "sunglasses"
  | "earrings"
  | "necklace"
  | "pierce_lip"
  | "pierce_brow"
  | "pierce_cheek"
  | "pierce_tongue"
  | "tattoo_rose"
  | "tattoo_moon";

export type LensColorId =
  | "none"
  | "ice_blue"
  | "emerald"
  | "honey_gold"
  | "pearl_grey"
  | "violet";

export interface AccessoryItemState {
  id: AccessoryId;
  enabled: boolean;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  scale: number; // 0.4 .. 2.0
  opacity: number; // 0.2 .. 1.0
}

export interface EyeLensState {
  colorId: LensColorId;
  x: number; // center between eyes
  y: number;
  spread: number; // half distance between pupils (normalized)
  size: number; // radius relative to width (0.01 .. 0.045)
  opacity: number; // 0.2 .. 0.9
}

export interface PrivacyOverlayState {
  facePixelate: boolean;
  faceBlur: boolean;
  faceRadius: number; // 0.08 .. 0.35 normalized
  blockSize: number; // 6 .. 36
}

export interface OverlayState {
  accessories: Record<AccessoryId, AccessoryItemState>;
  lens: EyeLensState;
  privacy: PrivacyOverlayState;
}

export const LENS_COLORS: Array<{
  id: LensColorId;
  labelFa: string;
  labelAr: string;
  labelEn: string;
  hex: string;
  ring: string;
}> = [
  { id: "none", labelFa: "بدون لنز", labelAr: "بدون عدسة", labelEn: "None", hex: "transparent", ring: "#544030" },
  { id: "ice_blue", labelFa: "آبی یخی", labelAr: "أزرق جليدي", labelEn: "Ice Blue", hex: "#5AA9E6", ring: "#1D4E78" },
  { id: "emerald", labelFa: "سبز زمردی", labelAr: "أخضر زمردي", labelEn: "Emerald", hex: "#2E8B63", ring: "#113A2A" },
  { id: "honey_gold", labelFa: "عسلی طلایی", labelAr: "عسلي ذهبي", labelEn: "Honey Gold", hex: "#C8963E", ring: "#5A3D12" },
  { id: "pearl_grey", labelFa: "طوسی یخی", labelAr: "رمادي لؤلؤي", labelEn: "Pearl Grey", hex: "#A8B0B8", ring: "#414850" },
  { id: "violet", labelFa: "یاسی ملایم", labelAr: "بنفسجي هادئ", labelEn: "Soft Violet", hex: "#8B6BB8", ring: "#3B2759" },
];

export const ACCESSORY_META: Array<{
  id: AccessoryId;
  category: "masks" | "jewelry" | "piercing" | "tattoo";
  labelFa: string;
  labelAr: string;
  labelEn: string;
}> = [
  { id: "masquerade", category: "masks", labelFa: "ماسک بالماسکه", labelAr: "قناع حفلات", labelEn: "Masquerade Mask" },
  { id: "gulf_mask", category: "masks", labelFa: "نقاب خلیجی", labelAr: "برقع خليجي", labelEn: "Gulf Gold Veil" },
  { id: "crown", category: "jewelry", labelFa: "تاج عروس", labelAr: "تاج عروس", labelEn: "Bridal Tiara" },
  { id: "headband", category: "jewelry", labelFa: "تل مو مرواریدی", labelAr: "طوق شعر لؤلؤي", labelEn: "Pearl Headband" },
  { id: "sunglasses", category: "masks", labelFa: "عینک آفتابی", labelAr: "نظارة شمسية", labelEn: "Sunglasses" },
  { id: "earrings", category: "jewelry", labelFa: "گوشواره طلا و مروارید", labelAr: "أقراط لؤلؤ", labelEn: "Pearl Earrings" },
  { id: "necklace", category: "jewelry", labelFa: "گردنبند طلا", labelAr: "قلادة ذهبية", labelEn: "Gold Necklace" },
  { id: "pierce_lip", category: "piercing", labelFa: "پیرسینگ لب", labelAr: "بيرسنغ الشفة", labelEn: "Lip Piercing" },
  { id: "pierce_brow", category: "piercing", labelFa: "پیرسینگ ابرو", labelAr: "بيرسنغ الحاجب", labelEn: "Brow Piercing" },
  { id: "pierce_cheek", category: "piercing", labelFa: "پیرسینگ گونه", labelAr: "بيرسنغ الخد", labelEn: "Cheek Piercing" },
  { id: "pierce_tongue", category: "piercing", labelFa: "پیرسینگ زبان", labelAr: "بيرسنغ اللسان", labelEn: "Tongue Piercing" },
  { id: "tattoo_rose", category: "tattoo", labelFa: "تاتو رز ظریف", labelAr: "وشم وردة", labelEn: "Rose Tattoo" },
  { id: "tattoo_moon", category: "tattoo", labelFa: "تاتو ماه طلایی", labelAr: "وشم هلال", labelEn: "Moon Tattoo" },
];

export function createDefaultOverlayState(): OverlayState {
  return {
    accessories: {
      masquerade: { id: "masquerade", enabled: false, x: 0.5, y: 0.36, scale: 1.0, opacity: 0.95 },
      gulf_mask: { id: "gulf_mask", enabled: false, x: 0.5, y: 0.48, scale: 1.0, opacity: 0.96 },
      crown: { id: "crown", enabled: false, x: 0.5, y: 0.16, scale: 1.0, opacity: 0.96 },
      headband: { id: "headband", enabled: false, x: 0.5, y: 0.19, scale: 1.0, opacity: 0.96 },
      sunglasses: { id: "sunglasses", enabled: false, x: 0.5, y: 0.365, scale: 1.0, opacity: 0.96 },
      earrings: { id: "earrings", enabled: false, x: 0.5, y: 0.47, scale: 1.0, opacity: 0.95 },
      necklace: { id: "necklace", enabled: false, x: 0.5, y: 0.78, scale: 1.0, opacity: 0.92 },
      pierce_lip: { id: "pierce_lip", enabled: false, x: 0.535, y: 0.575, scale: 1.0, opacity: 1.0 },
      pierce_brow: { id: "pierce_brow", enabled: false, x: 0.39, y: 0.31, scale: 1.0, opacity: 1.0 },
      pierce_cheek: { id: "pierce_cheek", enabled: false, x: 0.61, y: 0.52, scale: 1.0, opacity: 1.0 },
      pierce_tongue: { id: "pierce_tongue", enabled: false, x: 0.5, y: 0.56, scale: 1.0, opacity: 0.96 },
      tattoo_rose: { id: "tattoo_rose", enabled: false, x: 0.36, y: 0.52, scale: 0.9, opacity: 0.62 },
      tattoo_moon: { id: "tattoo_moon", enabled: false, x: 0.63, y: 0.47, scale: 0.85, opacity: 0.65 },
    },
    lens: {
      colorId: "none",
      x: 0.5,
      y: 0.365,
      spread: 0.088,
      size: 0.022,
      opacity: 0.58,
    },
    privacy: {
      facePixelate: false,
      faceBlur: false,
      faceRadius: 0.18,
      blockSize: 16,
    },
  };
}

function clampOverlayNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeOverlayState(raw: unknown): OverlayState {
  const base = createDefaultOverlayState();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<OverlayState>;

  const nextAccessories = { ...base.accessories };
  if (obj.accessories && typeof obj.accessories === "object") {
    for (const key of Object.keys(base.accessories) as AccessoryId[]) {
      const incoming = obj.accessories[key];
      if (!incoming || typeof incoming !== "object") continue;
      nextAccessories[key] = {
        id: key,
        enabled: Boolean(incoming.enabled),
        x: clampOverlayNum(incoming.x, 0.02, 0.98, base.accessories[key].x),
        y: clampOverlayNum(incoming.y, 0.02, 0.98, base.accessories[key].y),
        scale: clampOverlayNum(incoming.scale, 0.4, 2.2, base.accessories[key].scale),
        opacity: clampOverlayNum(incoming.opacity, 0.2, 1, base.accessories[key].opacity),
      };
    }
  }

  const validLensColors = new Set<LensColorId>(LENS_COLORS.map((c) => c.id));
  const rawLens = obj.lens;
  const nextLens: EyeLensState = rawLens && typeof rawLens === "object"
    ? {
        colorId: validLensColors.has(rawLens.colorId) ? rawLens.colorId : "none",
        x: clampOverlayNum(rawLens.x, 0.05, 0.95, base.lens.x),
        y: clampOverlayNum(rawLens.y, 0.05, 0.95, base.lens.y),
        spread: clampOverlayNum(rawLens.spread, 0.02, 0.28, base.lens.spread),
        size: clampOverlayNum(rawLens.size, 0.008, 0.06, base.lens.size),
        opacity: clampOverlayNum(rawLens.opacity, 0.2, 0.9, base.lens.opacity),
      }
    : base.lens;

  const rawPriv = obj.privacy;
  const nextPrivacy: PrivacyOverlayState = rawPriv && typeof rawPriv === "object"
    ? {
        facePixelate: Boolean(rawPriv.facePixelate),
        faceBlur: Boolean(rawPriv.faceBlur),
        faceRadius: clampOverlayNum(rawPriv.faceRadius, 0.08, 0.35, base.privacy.faceRadius),
        blockSize: Math.round(clampOverlayNum(rawPriv.blockSize, 6, 36, base.privacy.blockSize)),
      }
    : base.privacy;

  return { accessories: nextAccessories, lens: nextLens, privacy: nextPrivacy };
}

let privacyTmpCanvas: HTMLCanvasElement | null = null;
let privacyTinyCanvas: HTMLCanvasElement | null = null;

/** Apply live privacy face mosaic or blur directly over a circular face zone. */
export function applyFacePrivacyOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  faceCenterX: number,
  faceCenterY: number,
  privacy: PrivacyOverlayState
): void {
  if (!privacy.facePixelate && !privacy.faceBlur) return;

  const cx = faceCenterX * width;
  const cy = faceCenterY * height;
  const rx = width * privacy.faceRadius;
  const ry = height * privacy.faceRadius * 1.1;

  if (!privacyTmpCanvas) {
    privacyTmpCanvas = document.createElement("canvas");
  }
  if (privacyTmpCanvas.width !== width || privacyTmpCanvas.height !== height) {
    privacyTmpCanvas.width = width;
    privacyTmpCanvas.height = height;
  }
  const tCtx = privacyTmpCanvas.getContext("2d");
  if (!tCtx) return;
  tCtx.clearRect(0, 0, width, height);

  if (privacy.facePixelate) {
    const step = Math.max(6, Math.round((privacy.blockSize / 16) * width * 0.025));
    const smallW = Math.max(4, Math.round(width / step));
    const smallH = Math.max(4, Math.round(height / step));
    if (!privacyTinyCanvas) {
      privacyTinyCanvas = document.createElement("canvas");
    }
    if (privacyTinyCanvas.width !== smallW || privacyTinyCanvas.height !== smallH) {
      privacyTinyCanvas.width = smallW;
      privacyTinyCanvas.height = smallH;
    }
    const tinyCtx = privacyTinyCanvas.getContext("2d");
    if (!tinyCtx) return;
    tinyCtx.clearRect(0, 0, smallW, smallH);
    tinyCtx.drawImage(ctx.canvas, 0, 0, smallW, smallH);
    tCtx.imageSmoothingEnabled = false;
    tCtx.drawImage(privacyTinyCanvas, 0, 0, width, height);
    tCtx.imageSmoothingEnabled = true;
  } else {
    tCtx.filter = `blur(${Math.max(10, Math.round(width * 0.028))}px)`;
    tCtx.drawImage(ctx.canvas, 0, 0);
    tCtx.filter = "none";
  }

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(privacyTmpCanvas, 0, 0);
  ctx.restore();
}

/** Draw natural colored contact lenses over both iris centers. */
export function drawEyeLenses(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lens: EyeLensState
): void {
  if (lens.colorId === "none") return;
  const meta = LENS_COLORS.find((l) => l.id === lens.colorId);
  if (!meta) return;

  const r = Math.max(4, width * lens.size);
  const centers = [
    { x: (lens.x - lens.spread) * width, y: lens.y * height },
    { x: (lens.x + lens.spread) * width, y: lens.y * height },
  ];

  for (const pt of centers) {
    ctx.save();
    ctx.globalAlpha = lens.opacity;
    ctx.globalCompositeOperation = "soft-light";

    const grad = ctx.createRadialGradient(pt.x, pt.y, r * 0.25, pt.x, pt.y, r);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.28, meta.hex);
    grad.addColorStop(0.84, meta.hex);
    grad.addColorStop(1, meta.ring);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle limbal ring + specular highlight
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = lens.opacity * 0.55;
    ctx.strokeStyle = meta.ring;
    ctx.lineWidth = Math.max(0.8, r * 0.12);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();

    // Natural eye catchlight dot
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(pt.x - r * 0.28, pt.y - r * 0.28, r * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

/** Draw all enabled masks, crowns, jewelry, piercings, and tattoos onto the canvas. */
export function drawAllAccessories(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlay: OverlayState
): void {
  // Eye lenses underneath masks/glasses
  drawEyeLenses(ctx, width, height, overlay.lens);

  for (const meta of ACCESSORY_META) {
    const item = overlay.accessories[meta.id];
    if (!item?.enabled) continue;
    const cx = item.x * width;
    const cy = item.y * height;
    const s = item.scale * (width / 600);

    ctx.save();
    ctx.globalAlpha = item.opacity;

    switch (item.id) {
      case "masquerade": {
        // Ornate Gold & Obsidian Venetian Eye Mask
        const mw = 230 * s;
        const mh = 86 * s;
        ctx.translate(cx, cy);
        const grad = ctx.createLinearGradient(-mw / 2, -mh / 2, mw / 2, mh / 2);
        grad.addColorStop(0, "#1C1611");
        grad.addColorStop(0.5, "#36271C");
        grad.addColorStop(1, "#120D0A");

        ctx.beginPath();
        ctx.moveTo(0, -mh * 0.34);
        ctx.bezierCurveTo(mw * 0.22, -mh * 0.68, mw * 0.48, -mh * 0.62, mw * 0.56, -mh * 0.18);
        ctx.bezierCurveTo(mw * 0.52, mh * 0.34, mw * 0.28, mh * 0.56, 0, mh * 0.3);
        ctx.bezierCurveTo(-mw * 0.28, mh * 0.56, -mw * 0.52, mh * 0.34, -mw * 0.56, -mh * 0.18);
        ctx.bezierCurveTo(-mw * 0.48, -mh * 0.62, -mw * 0.22, -mh * 0.68, 0, -mh * 0.34);
        ctx.closePath();

        // Eye cutouts using evenodd fill
        const drawEyeCut = (ex: number) => {
          ctx.moveTo(ex - 28 * s, 0);
          ctx.bezierCurveTo(ex - 16 * s, -22 * s, ex + 16 * s, -22 * s, ex + 28 * s, 0);
          ctx.bezierCurveTo(ex + 16 * s, 16 * s, ex - 16 * s, 16 * s, ex - 28 * s, 0);
        };
        drawEyeCut(-54 * s);
        drawEyeCut(54 * s);

        ctx.fillStyle = grad;
        ctx.fill("evenodd");
        ctx.lineWidth = Math.max(1.5, 3 * s);
        ctx.strokeStyle = "#D4AF37";
        ctx.stroke();

        // Center filigree diamond
        ctx.fillStyle = "#EAD9B7";
        ctx.beginPath();
        ctx.moveTo(0, -24 * s);
        ctx.lineTo(10 * s, -8 * s);
        ctx.lineTo(0, 8 * s);
        ctx.lineTo(-10 * s, -8 * s);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case "gulf_mask": {
        // Luxury Gold-Embroidered Khaleeji Veil / Niqab Band
        const vw = 250 * s;
        const vh = 190 * s;
        ctx.translate(cx, cy);
        const grad = ctx.createLinearGradient(0, -vh * 0.15, 0, vh * 0.85);
        grad.addColorStop(0, "rgba(18,14,11,0.92)");
        grad.addColorStop(1, "rgba(8,7,6,0.98)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-vw * 0.5, -vh * 0.12);
        ctx.quadraticCurveTo(0, -vh * 0.28, vw * 0.5, -vh * 0.12);
        ctx.lineTo(vw * 0.44, vh * 0.72);
        ctx.quadraticCurveTo(0, vh * 0.94, -vw * 0.44, vh * 0.72);
        ctx.closePath();
        ctx.fill();

        // Golden embroidered border line
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = Math.max(1.5, 3.2 * s);
        ctx.beginPath();
        ctx.moveTo(-vw * 0.48, -vh * 0.1);
        ctx.quadraticCurveTo(0, -vh * 0.25, vw * 0.48, -vh * 0.1);
        ctx.stroke();

        // Fine dashed gold trim + center jewel
        ctx.setLineDash([5 * s, 5 * s]);
        ctx.lineWidth = Math.max(1, 1.8 * s);
        ctx.strokeStyle = "#EAD9B7";
        ctx.beginPath();
        ctx.moveTo(-vw * 0.45, -vh * 0.03);
        ctx.quadraticCurveTo(0, -vh * 0.18, vw * 0.45, -vh * 0.03);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#D4AF37";
        ctx.beginPath();
        ctx.arc(0, -vh * 0.17, 6 * s, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "crown": {
        // Champagne Gold Royal Bridal Tiara
        const cw = 210 * s;
        ctx.translate(cx, cy);
        const grad = ctx.createLinearGradient(0, -68 * s, 0, 12 * s);
        grad.addColorStop(0, "#FFF4D2");
        grad.addColorStop(0.55, "#D4AF37");
        grad.addColorStop(1, "#8A6B1C");

        ctx.strokeStyle = grad;
        ctx.fillStyle = grad;
        ctx.lineWidth = Math.max(1.8, 3.2 * s);
        ctx.lineJoin = "round";

        ctx.beginPath();
        ctx.moveTo(-cw * 0.48, 8 * s);
        ctx.quadraticCurveTo(0, 22 * s, cw * 0.48, 8 * s);
        ctx.lineTo(cw * 0.4, -22 * s);
        ctx.lineTo(cw * 0.24, -4 * s);
        ctx.lineTo(cw * 0.16, -42 * s);
        ctx.lineTo(cw * 0.08, -12 * s);
        ctx.lineTo(0, -64 * s);
        ctx.lineTo(-cw * 0.08, -12 * s);
        ctx.lineTo(-cw * 0.16, -42 * s);
        ctx.lineTo(-cw * 0.24, -4 * s);
        ctx.lineTo(-cw * 0.4, -22 * s);
        ctx.closePath();
        ctx.stroke();

        // Sparkle crystals at peaks
        const peaks = [
          [0, -64, 5.5],
          [-cw * 0.16, -42, 4],
          [cw * 0.16, -42, 4],
          [-cw * 0.4, -22, 3.2],
          [cw * 0.4, -22, 3.2],
        ];
        for (const [px, py, pr] of peaks) {
          ctx.fillStyle = "#FFF9E8";
          ctx.beginPath();
          ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
          ctx.fill();
        }
        // Center teardrop jewel
        ctx.fillStyle = "#FFFDF6";
        ctx.beginPath();
        ctx.ellipse(0, -24 * s, 5.5 * s, 8.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "headband": {
        // Luxury Velvet & Pearl Bridal Headband (تل مو مرواریدی)
        const hw = 220 * s;
        ctx.translate(cx, cy);
        ctx.strokeStyle = "#1E1713";
        ctx.lineWidth = Math.max(6, 16 * s);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-hw * 0.52, 46 * s);
        ctx.quadraticCurveTo(0, -34 * s, hw * 0.52, 46 * s);
        ctx.stroke();

        // Gold inner trim
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.beginPath();
        ctx.moveTo(-hw * 0.5, 42 * s);
        ctx.quadraticCurveTo(0, -34 * s, hw * 0.5, 42 * s);
        ctx.stroke();

        // Evenly spaced lustrous pearls along the arc
        const count = 11;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          const x = (1 - t) * (1 - t) * (-hw * 0.48) + 2 * (1 - t) * t * 0 + t * t * (hw * 0.48);
          const y = (1 - t) * (1 - t) * (40 * s) + 2 * (1 - t) * t * (-36 * s) + t * t * (40 * s);
          const distFromCenter = Math.abs(t - 0.5) * 2;
          const pr = (7.2 - distFromCenter * 2.5) * s;
          const pGrad = ctx.createRadialGradient(x - pr * 0.3, y - pr * 0.3, pr * 0.1, x, y, pr);
          pGrad.addColorStop(0, "#FFFFFF");
          pGrad.addColorStop(0.65, "#EFE2CA");
          pGrad.addColorStop(1, "#9B8669");
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(x, y, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "sunglasses": {
        // Editorial Gold-Framed Cat-Eye Dark Sunglasses (عینک آفتابی)
        ctx.translate(cx, cy);
        const drawLens = (side: -1 | 1) => {
          const ox = side * 52 * s;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ox - side * 38 * s, -12 * s);
          ctx.quadraticCurveTo(ox + side * 6 * s, -28 * s, ox + side * 48 * s, -20 * s);
          ctx.quadraticCurveTo(ox + side * 46 * s, 18 * s, ox + side * 6 * s, 26 * s);
          ctx.quadraticCurveTo(ox - side * 36 * s, 22 * s, ox - side * 38 * s, -12 * s);
          ctx.closePath();

          const lGrad = ctx.createLinearGradient(0, -24 * s, 0, 26 * s);
          lGrad.addColorStop(0, "#121011");
          lGrad.addColorStop(0.55, "#231D1A");
          lGrad.addColorStop(1, "#3A2F25");
          ctx.fillStyle = lGrad;
          ctx.fill();

          ctx.lineWidth = Math.max(1.5, 3 * s);
          ctx.strokeStyle = "#D4AF37";
          ctx.stroke();

          // Diagonal champagne specular reflection
          ctx.clip();
          ctx.fillStyle = "rgba(255, 245, 220, 0.2)";
          ctx.beginPath();
          ctx.moveTo(ox - 28 * s, -30 * s);
          ctx.lineTo(ox - 4 * s, -30 * s);
          ctx.lineTo(ox - 22 * s, 32 * s);
          ctx.lineTo(ox - 46 * s, 32 * s);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };

        drawLens(-1);
        drawLens(1);

        // Gold bridge & outer temple studs
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = Math.max(1.6, 3.2 * s);
        ctx.beginPath();
        ctx.moveTo(-14 * s, -6 * s);
        ctx.quadraticCurveTo(0, -14 * s, 14 * s, -6 * s);
        ctx.stroke();
        ctx.fillStyle = "#EAD9B7";
        ctx.beginPath();
        ctx.arc(-96 * s, -16 * s, 3 * s, 0, Math.PI * 2);
        ctx.arc(96 * s, -16 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "earrings": {
        const earX = 112 * s;
        for (const side of [-1, 1]) {
          const ex = cx + side * earX;
          const ey = cy;
          ctx.strokeStyle = "#D4AF37";
          ctx.lineWidth = Math.max(1.2, 2.2 * s);
          ctx.beginPath();
          ctx.arc(ex, ey, 6 * s, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(ex, ey + 6 * s);
          ctx.lineTo(ex, ey + 34 * s);
          ctx.stroke();
          // Pearl drop
          const pGrad = ctx.createRadialGradient(
            ex - 2.5 * s,
            ey + 40 * s,
            1 * s,
            ex,
            ey + 42 * s,
            9 * s
          );
          pGrad.addColorStop(0, "#FFFFFF");
          pGrad.addColorStop(0.7, "#EADCC4");
          pGrad.addColorStop(1, "#A69072");
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.ellipse(ex, ey + 42 * s, 7.5 * s, 10 * s, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "necklace": {
        ctx.translate(cx, cy);
        const nw = 190 * s;
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = Math.max(1.8, 3.2 * s);
        ctx.beginPath();
        ctx.moveTo(-nw * 0.5, -28 * s);
        ctx.quadraticCurveTo(0, 42 * s, nw * 0.5, -28 * s);
        ctx.stroke();
        // Delicate pendant drop
        ctx.fillStyle = "#FFF8E7";
        ctx.beginPath();
        ctx.moveTo(0, 12 * s);
        ctx.lineTo(8 * s, 26 * s);
        ctx.lineTo(0, 40 * s);
        ctx.lineTo(-8 * s, 26 * s);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = Math.max(1, 1.8 * s);
        ctx.strokeStyle = "#D4AF37";
        ctx.stroke();
        break;
      }

      case "pierce_lip": {
        // Metallic gold lip hoop ring
        ctx.translate(cx, cy);
        ctx.strokeStyle = "#E5C55C";
        ctx.lineWidth = Math.max(1.5, 2.8 * s);
        ctx.beginPath();
        ctx.arc(0, 0, 7.5 * s, -Math.PI * 0.15, Math.PI * 1.15);
        ctx.stroke();
        ctx.fillStyle = "#FFF5D1";
        ctx.beginPath();
        ctx.arc(-6 * s, 4 * s, 2.5 * s, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "pierce_brow": {
        ctx.translate(cx, cy);
        ctx.rotate(-0.22);
        ctx.strokeStyle = "#E5C55C";
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.beginPath();
        ctx.moveTo(0, -8 * s);
        ctx.lineTo(0, 8 * s);
        ctx.stroke();
        ctx.fillStyle = "#FFF5D1";
        ctx.beginPath();
        ctx.arc(0, -8 * s, 2.8 * s, 0, Math.PI * 2);
        ctx.arc(0, 8 * s, 2.8 * s, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "pierce_cheek":
      case "pierce_tongue": {
        const r = (item.id === "pierce_tongue" ? 5.2 : 3.8) * s;
        const grad = ctx.createRadialGradient(
          cx - r * 0.3,
          cy - r * 0.3,
          r * 0.1,
          cx,
          cy,
          r
        );
        grad.addColorStop(0, "#FFFFFF");
        grad.addColorStop(0.55, "#EAD9B7");
        grad.addColorStop(1, "#A88424");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "tattoo_rose": {
        // Fine-line ink rose blended via multiply
        ctx.globalCompositeOperation = "multiply";
        ctx.translate(cx, cy);
        ctx.strokeStyle = "#2A1F1B";
        ctx.lineWidth = Math.max(1.1, 1.8 * s);
        // Rose petals spiral
        ctx.beginPath();
        ctx.arc(0, -14 * s, 14 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-4 * s, -15 * s, 8 * s, 0.2, Math.PI * 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(4 * s, -13 * s, 5 * s, 0, Math.PI * 1.6);
        ctx.stroke();
        // Stem + leaves
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(6 * s, 18 * s, -2 * s, 34 * s);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-9 * s, 16 * s, 8 * s, 3.5 * s, -0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(9 * s, 21 * s, 7 * s, 3 * s, 0.55, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case "tattoo_moon": {
        ctx.globalCompositeOperation = "multiply";
        ctx.translate(cx, cy);
        ctx.fillStyle = "#2A1F1B";
        ctx.beginPath();
        ctx.arc(0, 0, 18 * s, 0.2, Math.PI * 1.8);
        ctx.quadraticCurveTo(-8 * s, 0, 17 * s, -10 * s);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(14 * s, -10 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.arc(18 * s, 2 * s, 1.6 * s, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }
}
