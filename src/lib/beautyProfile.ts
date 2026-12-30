// ============================================================
// src/lib/beautyProfile.ts
// پروفایل زیبایی محلی با IndexedDB — بدون سرور
// ============================================================
import { OverlayState, normalizeOverlayState } from "./accessoriesEngine";

export type BackgroundMode = "none" | "blur" | "pixelate" | "replace";

export type BackdropId =
  | "boutique"
  | "concrete"
  | "alabaster"
  | "obsidian"
  | "burgundy"
  | "custom";

export interface PinPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  spread?: number; // horizontal half-distance for paired features (0..0.35)
}

export interface WarpPins {
  nose: PinPoint;
  cheeks: PinPoint;
  lips: PinPoint;
  chin: PinPoint;
  bust: PinPoint;
  waist: PinPoint;
  hips: PinPoint;
}

export interface BeautyParams {
  // Retouch & Tone
  smoothing: number;       // 0 .. 100
  brightness: number;      // -50 .. 50
  contrast: number;        // -50 .. 50
  warmth: number;          // -50 .. 50
  saturation: number;      // -50 .. 50
  highlights: number;      // -50 .. 50
  blush: number;           // 0 .. 100
  sharpness: number;       // 0 .. 100
  glow: number;            // 0 .. 100
  vignette: number;        // 0 .. 100
  skinTone: number;        // -50 (روشن‌تر) .. +50 (تیره‌تر/برنزه)
  skinUndertone: number;   // -50 (سرد) .. +50 (گرم)

  // Background & Privacy
  bgMode: BackgroundMode;
  bgStrength: number;      // 0 .. 100 (blur radius / pixel block size)
  bgSensitivity: number;   // 0 .. 100 (segmentation threshold)
  bgBackdropId: BackdropId;

  // Facial Consultation Sculpting (Clinic)
  noseSlim: number;        // 0 .. 100
  noseLift: number;        // -50 .. 50
  cheekVolume: number;     // 0 .. 100
  lipVolume: number;       // 0 .. 100
  chinTuck: number;        // 0 .. 100

  // Body Contouring (Modeling / Clinic)
  waistSlim: number;       // 0 .. 100
  bustVolume: number;      // 0 .. 100
  hipVolume: number;       // 0 .. 100

  // Optional custom pin coordinates
  warpPins?: WarpPins;
}

export interface StoredBeautyProfile {
  name: string;
  params: BeautyParams;
  overlay?: OverlayState;
  updated: number;
}

export const DB_NAME = "tavana_profiles";
export const STORE = "profiles";

export const DEFAULT_FACE_PINS: WarpPins = {
  nose: { x: 0.5, y: 0.44 },
  cheeks: { x: 0.5, y: 0.46, spread: 0.12 },
  lips: { x: 0.5, y: 0.56 },
  chin: { x: 0.5, y: 0.67 },
  bust: { x: 0.5, y: 0.84, spread: 0.16 },
  waist: { x: 0.5, y: 0.94 },
  hips: { x: 0.5, y: 0.98, spread: 0.18 },
};

export const DEFAULT_BODY_PINS: WarpPins = {
  nose: { x: 0.51, y: 0.16 },
  cheeks: { x: 0.51, y: 0.16, spread: 0.035 },
  lips: { x: 0.51, y: 0.19 },
  chin: { x: 0.51, y: 0.22 },
  bust: { x: 0.5, y: 0.34, spread: 0.075 },
  waist: { x: 0.5, y: 0.43 },
  hips: { x: 0.5, y: 0.53, spread: 0.095 },
};

export const DEFAULT_PARAMS: BeautyParams = {
  smoothing: 0,
  brightness: 0,
  contrast: 0,
  warmth: 0,
  saturation: 0,
  highlights: 0,
  blush: 0,
  sharpness: 0,
  glow: 0,
  vignette: 0,
  skinTone: 0,
  skinUndertone: 0,
  bgMode: "none",
  bgStrength: 45,
  bgSensitivity: 45,
  bgBackdropId: "boutique",
  noseSlim: 0,
  noseLift: 0,
  cheekVolume: 0,
  lipVolume: 0,
  chinTuck: 0,
  waistSlim: 0,
  bustVolume: 0,
  hipVolume: 0,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "name" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampPin(
  raw: Partial<PinPoint> | undefined,
  fallback: PinPoint
): PinPoint {
  const x = Number.isFinite(Number(raw?.x))
    ? Math.min(0.95, Math.max(0.05, Number(raw?.x)))
    : fallback.x;
  const y = Number.isFinite(Number(raw?.y))
    ? Math.min(0.98, Math.max(0.04, Number(raw?.y)))
    : fallback.y;
  if (typeof fallback.spread === "number") {
    const spread = Number.isFinite(Number(raw?.spread))
      ? Math.min(0.35, Math.max(0.02, Number(raw?.spread)))
      : fallback.spread;
    return { x, y, spread };
  }
  return { x, y };
}

function normalizeBgMode(val: unknown): BackgroundMode {
  if (val === "blur" || val === "pixelate" || val === "replace") return val;
  return "none";
}

function normalizeBackdropId(val: unknown): BackdropId {
  if (
    val === "boutique" ||
    val === "concrete" ||
    val === "alabaster" ||
    val === "obsidian" ||
    val === "burgundy" ||
    val === "custom"
  ) {
    return val;
  }
  return "boutique";
}

export function normalizeParams(
  raw: Partial<BeautyParams> | undefined | null
): BeautyParams {
  const warpPins: WarpPins | undefined = raw?.warpPins
    ? {
        nose: clampPin(raw.warpPins.nose, DEFAULT_FACE_PINS.nose),
        cheeks: clampPin(raw.warpPins.cheeks, DEFAULT_FACE_PINS.cheeks),
        lips: clampPin(raw.warpPins.lips, DEFAULT_FACE_PINS.lips),
        chin: clampPin(raw.warpPins.chin, DEFAULT_FACE_PINS.chin),
        bust: clampPin(raw.warpPins.bust, DEFAULT_FACE_PINS.bust),
        waist: clampPin(raw.warpPins.waist, DEFAULT_FACE_PINS.waist),
        hips: clampPin(raw.warpPins.hips, DEFAULT_FACE_PINS.hips),
      }
    : undefined;

  return {
    smoothing: clampNum(raw?.smoothing, 0, 100, 0),
    brightness: clampNum(raw?.brightness, -50, 50, 0),
    contrast: clampNum(raw?.contrast, -50, 50, 0),
    warmth: clampNum(raw?.warmth, -50, 50, 0),
    saturation: clampNum(raw?.saturation, -50, 50, 0),
    highlights: clampNum(raw?.highlights, -50, 50, 0),
    blush: clampNum(raw?.blush, 0, 100, 0),
    sharpness: clampNum(raw?.sharpness, 0, 100, 0),
    glow: clampNum(raw?.glow, 0, 100, 0),
    vignette: clampNum(raw?.vignette, 0, 100, 0),
    skinTone: clampNum(raw?.skinTone, -50, 50, 0),
    skinUndertone: clampNum(raw?.skinUndertone, -50, 50, 0),
    bgMode: normalizeBgMode(raw?.bgMode),
    bgStrength: clampNum(raw?.bgStrength, 0, 100, 45),
    bgSensitivity: clampNum(raw?.bgSensitivity, 0, 100, 45),
    bgBackdropId: normalizeBackdropId(raw?.bgBackdropId),
    noseSlim: clampNum(raw?.noseSlim, 0, 100, 0),
    noseLift: clampNum(raw?.noseLift, -50, 50, 0),
    cheekVolume: clampNum(raw?.cheekVolume, 0, 100, 0),
    lipVolume: clampNum(raw?.lipVolume, 0, 100, 0),
    chinTuck: clampNum(raw?.chinTuck, 0, 100, 0),
    waistSlim: clampNum(raw?.waistSlim, 0, 100, 0),
    bustVolume: clampNum(raw?.bustVolume, 0, 100, 0),
    hipVolume: clampNum(raw?.hipVolume, 0, 100, 0),
    ...(warpPins ? { warpPins } : {}),
  };
}

export const BeautyProfile = {
  async save(
    name: string,
    params: BeautyParams,
    overlay?: OverlayState
  ): Promise<boolean> {
    const cleanName = name.trim();
    if (!cleanName) throw new Error("نام پروفایل نمی‌تواند خالی باشد.");
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const record: StoredBeautyProfile = {
        name: cleanName,
        params: normalizeParams(params),
        ...(overlay ? { overlay: normalizeOverlayState(overlay) } : {}),
        updated: Date.now(),
      };
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },

  async load(name: string): Promise<StoredBeautyProfile | null> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(name);
      req.onsuccess = () => {
        if (!req.result) return resolve(null);
        resolve({
          name: req.result.name,
          params: normalizeParams(req.result.params),
          ...(req.result.overlay
            ? { overlay: normalizeOverlayState(req.result.overlay) }
            : {}),
          updated:
            typeof req.result.updated === "number"
              ? req.result.updated
              : Date.now(),
        });
      };
      req.onerror = () => reject(req.error);
    });
  },

  async list(): Promise<StoredBeautyProfile[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).map((item: StoredBeautyProfile) => ({
          name: String(item.name),
          params: normalizeParams(item.params),
          ...(item.overlay ? { overlay: normalizeOverlayState(item.overlay) } : {}),
          updated:
            typeof item.updated === "number" ? item.updated : Date.now(),
        }));
        items.sort((a, b) => b.updated - a.updated);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async remove(name: string): Promise<boolean> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(name);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },

  async importMany(
    entries: Array<{
      name: string;
      params: Partial<BeautyParams>;
      overlay?: OverlayState;
      updated?: number;
    }>
  ): Promise<number> {
    const db = await openDB();
    let count = 0;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      for (const entry of entries) {
        const name = typeof entry?.name === "string" ? entry.name.trim() : "";
        if (!name) continue;
        store.put({
          name,
          params: normalizeParams(entry.params),
          ...(entry.overlay ? { overlay: normalizeOverlayState(entry.overlay) } : {}),
          updated: typeof entry.updated === "number" ? entry.updated : Date.now(),
        });
        count += 1;
      }
      tx.oncomplete = () => resolve(count);
      tx.onerror = () => reject(tx.error);
    });
  },
};
