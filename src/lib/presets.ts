import {
  BackdropId,
  BeautyParams,
  DEFAULT_PARAMS,
  WarpPins,
} from "./beautyProfile";

export type NumericParamKey =
  | "smoothing"
  | "brightness"
  | "contrast"
  | "warmth"
  | "saturation"
  | "highlights"
  | "blush"
  | "sharpness"
  | "glow"
  | "vignette"
  | "skinTone"
  | "skinUndertone"
  | "noseSlim"
  | "noseLift"
  | "cheekVolume"
  | "lipVolume"
  | "chinTuck"
  | "waistSlim"
  | "bustVolume"
  | "hipVolume";

export interface ParamDefinition {
  key: NumericParamKey;
  label: string;
  section: "retouch" | "clinic";
  group: "skin" | "tone" | "finish" | "face" | "body";
  min: number;
  max: number;
}

export const PARAM_GROUPS: Array<{
  id: "skin" | "tone" | "finish" | "face" | "body";
  section: "retouch" | "clinic";
  label: string;
}> = [
  { id: "skin", section: "retouch", label: "پوست و رنگ چهره" },
  { id: "tone", section: "retouch", label: "نور و تعادل رنگ" },
  { id: "finish", section: "retouch", label: "پرداخت نهایی" },
  { id: "face", section: "clinic", label: "مشاوره چهره (کلینیک)" },
  { id: "body", section: "clinic", label: "تناسب اندام (مدلینگ و کلینیک)" },
];

export const PARAM_DEFINITIONS: ParamDefinition[] = [
  // Retouch & Skin Tone
  { key: "smoothing", label: "صاف‌کنندگی پوست", section: "retouch", group: "skin", min: 0, max: 100 },
  { key: "skinTone", label: "تغییر رنگ پوست (روشن / برنزه)", section: "retouch", group: "skin", min: -50, max: 50 },
  { key: "skinUndertone", label: "ته‌رنگ پوست (سرد / گرم)", section: "retouch", group: "skin", min: -50, max: 50 },
  { key: "blush", label: "گلگونی طبیعی", section: "retouch", group: "skin", min: 0, max: 100 },
  { key: "highlights", label: "روشن‌سازی سایه‌ها", section: "retouch", group: "skin", min: -50, max: 50 },

  { key: "brightness", label: "روشنایی", section: "retouch", group: "tone", min: -50, max: 50 },
  { key: "contrast", label: "کنتراست", section: "retouch", group: "tone", min: -50, max: 50 },
  { key: "warmth", label: "گرمی رنگ", section: "retouch", group: "tone", min: -50, max: 50 },
  { key: "saturation", label: "طراوت رنگ", section: "retouch", group: "tone", min: -50, max: 50 },

  { key: "sharpness", label: "وضوح چشم و ابرو", section: "retouch", group: "finish", min: 0, max: 100 },
  { key: "glow", label: "درخشش نرم", section: "retouch", group: "finish", min: 0, max: 100 },
  { key: "vignette", label: "وینیِت استودیو", section: "retouch", group: "finish", min: 0, max: 100 },

  // Facial Consultation
  { key: "noseSlim", label: "کوچک و ظریف کردن بینی", section: "clinic", group: "face", min: 0, max: 100 },
  { key: "noseLift", label: "سربالا کردن نوک بینی", section: "clinic", group: "face", min: -50, max: 50 },
  { key: "cheekVolume", label: "برجسته‌سازی گونه‌ها", section: "clinic", group: "face", min: 0, max: 100 },
  { key: "lipVolume", label: "حجم‌دهی لب‌ها", section: "clinic", group: "face", min: 0, max: 100 },
  { key: "chinTuck", label: "کاهش غبغب و زاویه فک", section: "clinic", group: "face", min: 0, max: 100 },

  // Body Contouring
  { key: "waistSlim", label: "باریک کردن کمر (ساعت‌شنی)", section: "clinic", group: "body", min: 0, max: 100 },
  { key: "bustVolume", label: "حجم‌دهی ناحیه سینه", section: "clinic", group: "body", min: 0, max: 100 },
  { key: "hipVolume", label: "برجسته‌سازی باسن و ران", section: "clinic", group: "body", min: 0, max: 100 },
];

export const PIN_LABELS: Array<{ key: keyof WarpPins; label: string; isPair?: boolean }> = [
  { key: "nose", label: "بینی" },
  { key: "cheeks", label: "گونه", isPair: true },
  { key: "lips", label: "لب" },
  { key: "chin", label: "غبغب" },
  { key: "bust", label: "سینه", isPair: true },
  { key: "waist", label: "کمر" },
  { key: "hips", label: "باسن", isPair: true },
];

export interface SamplePortrait {
  id: string;
  label: string;
  note: string;
  framing: "face" | "body";
  src: string;
}

export const SAMPLE_PORTRAITS: SamplePortrait[] = [
  {
    id: "natural",
    label: "نور پنجره",
    note: "پرتره روزانه طبیعی",
    framing: "face",
    src: "/src/assets/images/portrait_studio_natural_1798209245174.jpg",
  },
  {
    id: "warm",
    label: "نور گرم",
    note: "پوست گندمگون استودیو",
    framing: "face",
    src: "/src/assets/images/portrait_editorial_warm_1798209246879.jpg",
  },
  {
    id: "classic",
    label: "مینیمال",
    note: "نورپردازی متقارن",
    framing: "face",
    src: "/src/assets/images/portrait_studio_classic_1798209245796.jpg",
  },
  {
    id: "lookbook",
    label: "مدل تمام‌قد",
    note: "مناسب پوستر و تناسب اندام",
    framing: "body",
    src: "/src/assets/images/model_lookbook_modest_1798210181722.jpg",
  },
];

export interface BackdropOption {
  id: BackdropId;
  label: string;
  src?: string;
  color?: string;
}

export const BACKDROP_OPTIONS: BackdropOption[] = [
  {
    id: "boutique",
    label: "بوتیک لوکس",
    src: "/src/assets/images/backdrop_boutique_arch_1798210181303.jpg",
  },
  {
    id: "concrete",
    label: "استودیو بتن",
    src: "/src/assets/images/backdrop_concrete_studio_1798210179040.jpg",
  },
  {
    id: "alabaster",
    label: "سفید استودیو",
    color: "#EFECE7",
  },
  {
    id: "obsidian",
    label: "مشکی مات",
    color: "#141417",
  },
  {
    id: "burgundy",
    label: "زرشکی مزون",
    color: "#4F1A29",
  },
];

export interface StarterPreset {
  name: string;
  summary: string;
  params: BeautyParams;
}

export const STARTER_PRESETS: StarterPreset[] = [
  {
    name: "طبیعی روزانه",
    summary: "صاف‌کنندگی ملایم با حفظ بافت اصلی پوست",
    params: {
      ...DEFAULT_PARAMS,
      smoothing: 28,
      brightness: 6,
      contrast: 4,
      warmth: 4,
      saturation: 2,
      highlights: 10,
      blush: 16,
      sharpness: 18,
      glow: 12,
      vignette: 8,
    },
  },
  {
    name: "نور طلایی",
    summary: "گرمی ملایم عصرگاهی و درخشش ابریشمی",
    params: {
      ...DEFAULT_PARAMS,
      smoothing: 42,
      brightness: 10,
      contrast: 8,
      warmth: 18,
      saturation: 8,
      highlights: 14,
      blush: 24,
      skinTone: 8,
      skinUndertone: 14,
      sharpness: 16,
      glow: 26,
      vignette: 16,
    },
  },
  {
    name: "استودیو مات",
    summary: "کنتراست کنترل‌شده و پس‌زمینه محو برای پرتره",
    params: {
      ...DEFAULT_PARAMS,
      smoothing: 34,
      brightness: 2,
      contrast: 12,
      warmth: -4,
      saturation: -6,
      highlights: 8,
      blush: 8,
      sharpness: 32,
      glow: 4,
      vignette: 22,
      bgMode: "blur",
      bgStrength: 45,
      bgSensitivity: 48,
    },
  },
];

export function formatRelativeTimeFa(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return "لحظاتی پیش";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toPersianDigits(diffMin)} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${toPersianDigits(diffHour)} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${toPersianDigits(diffDay)} روز پیش`;
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(timestamp));
  } catch {
    return "تاریخ نامشخص";
  }
}

export function toPersianDigits(value: number | string): string {
  const map = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(value).replace(/\d/g, (d) => map[Number(d)]);
}

export function formatSignedValue(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value)}`;
}

export function countActiveParams(params: BeautyParams): number {
  let count = PARAM_DEFINITIONS.filter((def) => params[def.key] !== 0).length;
  if (params.bgMode !== "none") count += 1;
  return count;
}
