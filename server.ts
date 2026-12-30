import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { App as FirebaseAdminApp, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Firestore, getFirestore } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_CHARS = 12_000_000; // ~9MB binary image

const INITIAL_CREDITS = 10;
const DAILY_CREDIT_CAP = 30;
const CREDITS_COLLECTION = "credits";

// Initialize Firebase Admin with projectId and explicit firestoreDatabaseId (no service account keys).
function resolveFirebaseConfig(): { projectId: string | null; databaseId: string | null } {
  let projectId = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || "").trim() || null;
  let databaseId = (process.env.FIREBASE_DATABASE_ID || "").trim() || null;
  if (projectId === "remixed-project-id") projectId = null;
  if (databaseId === "remixed-firestore-database-id") databaseId = null;

  const candidates = [
    path.resolve(process.cwd(), "firebase-applet-config.json"),
    path.resolve(__dirname, "firebase-applet-config.json"),
    path.resolve(__dirname, "..", "firebase-applet-config.json"),
  ];
  for (const cfgPath of candidates) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as {
        projectId?: unknown;
        firestoreDatabaseId?: unknown;
      };
      if (!projectId) {
        const pid = typeof parsed.projectId === "string" ? parsed.projectId.trim() : "";
        if (pid && pid !== "remixed-project-id") projectId = pid;
      }
      if (!databaseId) {
        const dbId = typeof parsed.firestoreDatabaseId === "string" ? parsed.firestoreDatabaseId.trim() : "";
        if (dbId && dbId !== "remixed-firestore-database-id") databaseId = dbId;
      }
    } catch {
      // Ignore malformed config candidate and try next
    }
  }
  return { projectId, databaseId };
}

const { projectId: FIREBASE_PROJECT_ID, databaseId: FIREBASE_DATABASE_ID } = resolveFirebaseConfig();
let adminApp: FirebaseAdminApp | null = null;
let adminDb: Firestore | null = null;
if (FIREBASE_PROJECT_ID) {
  adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: FIREBASE_PROJECT_ID });
  adminDb =
    FIREBASE_DATABASE_ID && FIREBASE_DATABASE_ID !== "(default)"
      ? getFirestore(adminApp, FIREBASE_DATABASE_ID)
      : getFirestore(adminApp);
}

interface CreditsSnapshot {
  balance: number;
  dailyUsed: number;
  dailyCap: number;
  initialCredits: number;
  dayKey: string;
}

class CreditError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  const num = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return num < 0 ? 0 : num;
}

function isFirestorePermissionError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 7 ||
    code === "permission-denied" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Missing or insufficient permissions")
  );
}

function formatCreditError(err: unknown): { status: number; message: string } {
  if (err instanceof CreditError) {
    return { status: err.status, message: err.message };
  }
  if (isFirestorePermissionError(err)) {
    return {
      status: 503,
      message:
        "سرور هنوز مجوز دسترسی به Firestore را ندارد. لطفاً نقش roles/datastore.user را به حساب سرویس پیش‌نمایش در IAM بدهید.",
    };
  }
  return {
    status: 503,
    message: "خطا در بررسی موجودی اعتبار سرور. لطفاً لحظاتی دیگر دوباره تلاش کنید.",
  };
}

async function readOrInitCredits(uid: string): Promise<CreditsSnapshot> {
  if (!adminDb) {
    throw new CreditError(503, "پیکربندی پایگاه‌داده اعتبار سرور کامل نیست.");
  }
  const db = adminDb;
  const ref = db.collection(CREDITS_COLLECTION).doc(uid);
  const dayKey = todayUtcKey();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.set(ref, {
        uid,
        balance: INITIAL_CREDITS,
        dailyUsed: 0,
        dayKey,
        totalSpent: 0,
        totalRefunded: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        balance: INITIAL_CREDITS,
        dailyUsed: 0,
        dailyCap: DAILY_CREDIT_CAP,
        initialCredits: INITIAL_CREDITS,
        dayKey,
      };
    }

    const data = snap.data() || {};
    const balance = toSafeNonNegInt(data.balance, 0);
    const storedDayKey = typeof data.dayKey === "string" ? data.dayKey : "";
    const dailyUsed = storedDayKey === dayKey ? toSafeNonNegInt(data.dailyUsed, 0) : 0;

    if (storedDayKey !== dayKey) {
      tx.update(ref, {
        dailyUsed: 0,
        dayKey,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      balance,
      dailyUsed,
      dailyCap: DAILY_CREDIT_CAP,
      initialCredits: INITIAL_CREDITS,
      dayKey,
    };
  });
}

async function reserveCredit(uid: string): Promise<CreditsSnapshot> {
  if (!adminDb) {
    throw new CreditError(503, "پیکربندی پایگاه‌داده اعتبار سرور کامل نیست.");
  }
  const db = adminDb;
  const ref = db.collection(CREDITS_COLLECTION).doc(uid);
  const dayKey = todayUtcKey();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const currentBalance = snap.exists
      ? toSafeNonNegInt(snap.data()?.balance, 0)
      : INITIAL_CREDITS;
    const storedDayKey = snap.exists && typeof snap.data()?.dayKey === "string"
      ? String(snap.data()?.dayKey)
      : "";
    const currentDailyUsed =
      snap.exists && storedDayKey === dayKey
        ? toSafeNonNegInt(snap.data()?.dailyUsed, 0)
        : 0;

    if (currentDailyUsed >= DAILY_CREDIT_CAP) {
      throw new CreditError(
        429,
        "سقف مصرف روزانه اعتبار (۳۰ مورد) برای امروز تکمیل شده است."
      );
    }
    if (currentBalance < 1) {
      throw new CreditError(
        402,
        "موجودی اعتبار هوش مصنوعی شما کافی نیست."
      );
    }

    const nextBalance = currentBalance - 1;
    const nextDailyUsed = currentDailyUsed + 1;

    if (!snap.exists) {
      tx.set(ref, {
        uid,
        balance: nextBalance,
        dailyUsed: nextDailyUsed,
        dayKey,
        totalSpent: 1,
        totalRefunded: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      tx.update(ref, {
        balance: nextBalance,
        dailyUsed: nextDailyUsed,
        dayKey,
        totalSpent: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      balance: nextBalance,
      dailyUsed: nextDailyUsed,
      dailyCap: DAILY_CREDIT_CAP,
      initialCredits: INITIAL_CREDITS,
      dayKey,
    };
  });
}

async function refundCredit(uid: string, reservedDayKey: string): Promise<void> {
  if (!adminDb) return;
  const db = adminDb;
  const ref = db.collection(CREDITS_COLLECTION).doc(uid);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const data = snap.data() || {};
      const nextBalance = toSafeNonNegInt(data.balance, 0) + 1;
      const sameDay = data.dayKey === reservedDayKey;
      const nextDailyUsed = sameDay
        ? Math.max(0, toSafeNonNegInt(data.dailyUsed, 0) - 1)
        : toSafeNonNegInt(data.dailyUsed, 0);
      tx.update(ref, {
        balance: nextBalance,
        ...(sameDay ? { dailyUsed: nextDailyUsed } : {}),
        totalRefunded: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (err) {
    console.error(
      "Credit refund failed:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

interface AuthedRequest extends Request {
  authUid?: string;
}

async function requireVerifiedUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!adminApp) {
    res.status(503).json({
      error: "پیکربندی احراز هویت سرور کامل نیست. لطفاً پروژه Firebase را بررسی کنید.",
    });
    return;
  }
  const authHeader = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match || !match[1].trim()) {
    res.status(401).json({
      error: "برای استفاده از قابلیت‌های هوش مصنوعی، ابتدا وارد حساب کاربری خود شوید.",
    });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1].trim());
    const signInProvider = decoded.firebase?.sign_in_provider;
    const isVerified = decoded.email_verified === true || signInProvider === "phone";
    if (!isVerified) {
      res.status(403).json({
        error: "حساب شما باید با ایمیل تأییدشده (گوگل) یا شماره موبایل احراز شده باشد.",
      });
      return;
    }
    req.authUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({
      error: "نشست کاربری معتبر نیست یا منقضی شده است. لطفاً دوباره وارد شوید.",
    });
  }
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

const SCENE_PROMPTS: Record<string, string> = {
  hall_entrance:
    "Grand luxury wedding banquet hall entrance, tall crystal chandeliers overhead, polished marble aisle lined with white floral arrangements and warm candles, soft golden spotlight shining on the bride and groom walking hand-in-hand toward the camera, elegantly dressed wedding guests lining both sides applauding and celebrating warmly in softly blurred bokeh background, delicate white rose petals gently drifting through the air, cinematic editorial wedding photography.",
  dance_stage:
    "Romantic circular elevated ballroom dance floor stage at the center of an opulent wedding hall, subtle glowing golden rim light encircling the round stage, dramatic soft warm overhead spotlight illuminating the bride and groom posing gracefully together on the circular dance floor, softly blurred applauding guests seated around the ballroom, crystal chandeliers and floral arches glowing in the background, luxury wedding magazine photography.",
  wedding_car:
    "Luxury white modern wedding sedan adorned with fresh white roses, baby's breath, and satin silk ribbons on the hood and door handles, parked beneath the grand illuminated portico of an upscale wedding hall at twilight, the groom politely holding the open rear door for the bride as they step toward the wedding car together smiling warmly, golden ambient architectural lights, crisp cinematic editorial photography.",
};

const GOWN_PROMPTS: Record<string, string> = {
  princess_lace:
    "an opulent white princess ballgown wedding dress with intricate lace bodice, flowing layered tulle skirt, delicate sheer sleeves, and a graceful cathedral veil",
  minimal_silk:
    "a refined minimalist European ivory silk satin wedding gown with structured tailoring, clean lines, graceful drape, and a sleek sheer veil",
  mermaid_beaded:
    "a couture champagne-white mermaid silhouette wedding gown with delicate crystal beadwork, sculpted waist, flowing lace train, and elegant veil",
  modest_hijab:
    "an elegant modest white bridal gown with refined long lace sleeves, high neckline, graceful pearl embroidery, flowing skirt, and a matching draped ivory bridal hijab and delicate veil",
};

const SUIT_PROMPTS: Record<string, string> = {
  classic_black:
    "a sharply tailored classic black tuxedo with satin peak lapels, crisp white dress shirt, black bow tie, and white pocket square",
  navy_velvet:
    "a tailored deep midnight navy formal wedding tuxedo with dark satin lapels, crisp white shirt, black bow tie, and subtle white boutonniere",
  ivory_tux:
    "a tailored ivory cream formal groom dinner jacket with black satin lapels, crisp white shirt, classic black bow tie, and tailored black trousers",
};

const HAIRCUT_PROMPTS: Record<string, string> = {
  keep: "",
  bob_classic: "a sleek chin-length classic French bob haircut with soft inward curves",
  long_layers: "long voluminous salon-styled layered hair with soft bouncy blowout movement",
  pixie_modern: "a chic modern textured pixie short haircut cleanly framing the cheekbones",
  curtain_bangs: "shoulder-length layered hair styled with soft face-framing curtain bangs",
  hollywood_waves: "glamorous glossy vintage Hollywood S-waves swept elegantly over the shoulders",
  sleek_ponytail: "a refined high sleek polished ponytail with smooth glossy crown",
  bridal_updo: "an elegant romantic low bridal chignon updo with soft loose face-framing tendrils",
};

const HAIR_COLOR_PROMPTS: Record<string, string> = {
  keep: "",
  honey_blonde: "warm dimensional honey blonde hair color with soft sunlit highlights",
  chocolate_brown: "rich glossy dark chocolate brown hair color",
  jet_black: "deep lustrous jet black hair color with healthy mirror shine",
  burgundy: "sophisticated deep burgundy wine-red salon hair color",
  caramel_ombre: "dark brunette roots smoothly blended into warm caramel balayage ombre ends",
  copper_natural: "vibrant yet natural warm copper auburn hair color",
  ash_blonde: "cool toned muted ash blonde balayage hair color",
};

const MAKEUP_PROMPTS: Record<string, string> = {
  keep: "",
  natural_daily: "soft luminous natural everyday makeup with sheer foundation, groomed brows, light peach blush, soft mascara, and neutral rose lip tint",
  glam_evening: "refined glamorous evening makeup with sculpted contour, soft shimmer eyeshadow, crisp winged eyeliner, fuller lashes, radiant highlighter, and warm mauve satin lipstick",
  smoky_eyes: "elegant smoky eye makeup blended in charcoal and bronze tones with defined lashes, soft bronzed cheeks, and nude satin lips",
  classic_red_lip: "timeless classic editorial makeup featuring luminous clean skin, subtle champagne lids, fine black eyeliner, and bold matte crimson red lipstick",
  golden_bronze: "warm sun-kissed golden bronze makeup with terracotta blush, glowing golden shimmer lids, lifted brows, and glossy caramel nude lips",
  bridal_european: "soft timeless European bridal makeup with porcelain satin skin, delicate champagne shimmer eyes, wispy lashes, soft pink blush, and velvety dusty-rose lips",
};

const AVATAR_SKIN_PROMPTS: Record<string, string> = {
  fair: "fair porcelain light skin tone",
  wheat: "warm light-medium wheat olive skin tone",
  bronze: "sun-kissed golden bronze tan skin tone",
  deep: "rich warm deep espresso brown skin tone",
};

const AVATAR_HAIR_STYLE_PROMPTS: Record<string, string> = {
  long_waves: "long voluminous glossy salon-styled wavy hair",
  bob: "sleek chin-length classic French bob haircut",
  updo: "refined luxury low chignon updo with soft face-framing strands",
  hijab_silk: "an elegantly draped luxury silk hijab headscarf neatly framing the face matching the outfit",
  braid: "a stylish polished editorial side braid hairstyle",
};

const AVATAR_EYE_PROMPTS: Record<string, string> = {
  dark_brown: "dark warm espresso brown eyes",
  honey_gold: "golden honey amber eyes",
  ice_blue: "striking natural ice blue eyes",
  emerald: "luminous emerald green eyes",
  pearl_grey: "soft pearl grey eyes",
};

const AVATAR_OUTFIT_PROMPTS: Record<string, string> = {
  gallery_garment:
    "wearing the exact clothing item/garment shown in the provided reference image, accurately reproducing its fabric texture, cut, colors, and design details",
  abaya_chador:
    "wearing an opulent flowing black or champagne-embroidered modest Arabic abaya and tailored chador ensemble with graceful luxury drape and matching silk headscarf",
  bridal_gown:
    "wearing a couture ivory white lace bridal wedding gown with refined modest tailoring, delicate beading, and flowing veil",
  evening_couture:
    "wearing an elegant floor-length luxury evening couture gown in rich satin and subtle metallic embroidery",
  casual_boutique:
    "wearing a chic tailored modern boutique fashion outfit with structured blazer, draped trousers, and minimalist luxury styling",
  modest_lounge:
    "wearing a tasteful full-coverage luxury satin loungewear pajama co-ord set (long-sleeve button-up shirt and relaxed matching trousers)",
  activewear:
    "wearing a sleek modest full-coverage athletic studio set (fitted long-sleeve top and high-waist matching trousers with clean architectural lines)",
  resort_dress:
    "wearing an airy floor-length luxury resort kaftan maxi dress styled tastefully with warm editorial drapery",
};

const AVATAR_SCENE_PROMPTS: Record<string, string> = {
  studio_luxury:
    "standing in a refined minimalist dark espresso and warm golden backlit luxury fashion photography studio",
  boutique_runway:
    "standing inside an upscale high-fashion boutique gallery with arched plaster walls, warm spotlights, and polished travertine floor",
  palace_hall:
    "standing in a grand crystal-chandelier luxury banquet hall with marble columns and soft warm ambient glow",
  cafe_paris:
    "posing gracefully outside an elegant European marble sidewalk cafe at soft golden hour sunlight",
  desert_dusk:
    "standing amid sculpted warm golden sand dunes at serene sunset twilight with soft rim lighting",
  garden_villa:
    "standing in a lush Mediterranean stone villa garden courtyard lined with olive trees and warm lantern light",
  city_street:
    "walking on a clean modern luxury metropolitan fashion district boulevard with soft architectural bokeh",
  beach_resort:
    "standing on a serene upscale seaside terrace overlooking calm twilight water with gentle coastal breeze",
};

interface UploadedImageInput {
  data: string;
  mimeType: string;
}

function matchesImageMagicBytes(data: string, mimeType: string): boolean {
  const header = Buffer.from(data.slice(0, 32), "base64");
  if (mimeType === "image/jpeg") {
    return header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      header.length >= 12 &&
      header.toString("ascii", 0, 4) === "RIFF" &&
      header.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}

function validateImage(raw: unknown, label: string): UploadedImageInput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const data = typeof obj.data === "string" ? obj.data.trim() : "";
  const mimeType = typeof obj.mimeType === "string" ? obj.mimeType.trim().toLowerCase() : "";
  if (!data || !ALLOWED_MIME.has(mimeType)) {
    throw new Error(`فرمت تصویر ${label} معتبر نیست (فقط JPG، PNG یا WebP).`);
  }
  if (data.length > MAX_IMAGE_CHARS) {
    throw new Error(`حجم تصویر ${label} بیش از حد مجاز است.`);
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) {
    throw new Error(`ساختار داده تصویر ${label} معتبر نیست.`);
  }
  if (!matchesImageMagicBytes(data, mimeType)) {
    throw new Error(`محتوای فایل تصویر ${label} با فرمت اعلام‌شده مطابقت ندارد.`);
  }
  return { data, mimeType };
}

function requireConsent(req: Request, res: Response): boolean {
  if (req.body?.consentConfirmed !== true) {
    res.status(400).json({
      error: "پیش از ارسال عکس، تأیید ۱۸ سال یا بیشتر و رضایت افراد حاضر در تصویر الزامی است.",
    });
    return false;
  }
  return true;
}

function sanitizeNote(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\r\n]+/g, " ").trim().slice(0, 180);
}

function formatUpstreamError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403") || lower.includes("api key")) {
    return {
      status: 403,
      message: "کلید Gemini API معتبر نیست یا دسترسی ندارد. لطفاً از بخش Settings > Secrets کلید دارای صورت‌حساب را بررسی کنید.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "سهمیه یا اعتبار مدل تصویرسازی پر شده است. لطفاً کلید دارای پلن پرداختی را در Settings > Secrets بررسی کنید.",
    };
  }
  if (lower.includes("safety") || lower.includes("prohibited") || lower.includes("blocked")) {
    return {
      status: 400,
      message: "تصویر با سیاست‌های ایمنی سازگار نبود. لطفاً با عکس واضح‌تر یا توضیحات ساده‌تر دوباره تلاش کنید.",
    };
  }
  return {
    status: 502,
    message: "تولید تصویر با خطا مواجه شد. لطفاً لحظاتی دیگر دوباره تلاش کنید.",
  };
}

// Sliding-window rate limiter keyed by verified uid (or IP fallback) with automatic memory pruning
const requestBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 8;
let lastBucketPruneAt = Date.now();

function pruneExpiredBuckets(now: number): void {
  if (now - lastBucketPruneAt < RATE_WINDOW_MS) return;
  lastBucketPruneAt = now;
  for (const [key, timestamps] of requestBuckets.entries()) {
    const fresh = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length === 0) requestBuckets.delete(key);
    else requestBuckets.set(key, fresh);
  }
}

function checkRateLimit(req: AuthedRequest, res: Response): boolean {
  const key = req.authUid
    ? `uid:${req.authUid}`
    : `ip:${req.ip || req.socket.remoteAddress || "unknown"}`;
  const now = Date.now();
  pruneExpiredBuckets(now);
  const prev = (requestBuckets.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: "تعداد درخواست‌ها در دقیقه به سقف مجاز رسید. لطفاً چند لحظه صبر کنید.",
    });
    return false;
  }
  prev.push(now);
  requestBuckets.set(key, prev);
  return true;
}

const DEFAULT_ALLOWED_ORIGINS = ["https://localhost"];
const ENV_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const ALLOWED_ORIGIN_SET = new Set([...DEFAULT_ALLOWED_ORIGINS, ...ENV_ALLOWED_ORIGINS]);

function isSameOriginHost(origin: string, req: Request): boolean {
  try {
    const parsed = new URL(origin);
    const forwardedHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
    const requestHost = (forwardedHost || req.headers.host || "").trim();
    return Boolean(requestHost) && parsed.host.toLowerCase() === requestHost.toLowerCase();
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  // Strict CORS on API routes: allow https://localhost, ALLOWED_ORIGINS, and exact same-origin host
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const normalized = origin.replace(/\/+$/, "");
      if (ALLOWED_ORIGIN_SET.has(normalized) || isSameOriginHost(normalized, req)) {
        res.setHeader("Access-Control-Allow-Origin", normalized);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
      } else {
        if (req.method === "OPTIONS") {
          res.status(403).end();
          return;
        }
        res.status(403).json({ error: "Origin مجاز نیست." });
        return;
      }
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "25mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasKey: Boolean(process.env.GEMINI_API_KEY),
      authConfigured: Boolean(adminApp),
      firestoreConfigured: Boolean(adminDb),
    });
  });

  // Authoritative server-side credit balance (initial 10, daily cap 30)
  app.get("/api/credits", requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    try {
      const credits = await readOrInitCredits(req.authUid!);
      res.json(credits);
    } catch (err) {
      const { status, message } = formatCreditError(err);
      res.status(status).json({ error: message });
    }
  });

  // 1. Bridal & Groom Wedding Scene Composer
  app.post("/api/bridal-scene", requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!requireConsent(req, res)) return;
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: "کلید Gemini API روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets آن را اضافه کنید.",
        });
        return;
      }

      const brideImage = validateImage(req.body?.brideImage, "عروس");
      if (!brideImage) {
        res.status(400).json({ error: "لطفاً تصویر عروس را بارگذاری کنید." });
        return;
      }
      const groomImage = validateImage(req.body?.groomImage, "داماد");

      const sceneId = String(req.body?.sceneId || "hall_entrance");
      const gownStyle = String(req.body?.gownStyle || "princess_lace");
      const suitStyle = String(req.body?.suitStyle || "classic_black");
      const aspectRatioRaw = String(req.body?.aspectRatio || "4:5");
      const allowedRatios = new Set(["1:1", "4:5", "9:16", "16:9", "3:4"]);
      const aspectRatio = allowedRatios.has(aspectRatioRaw) ? aspectRatioRaw : "4:5";
      const customNote = sanitizeNote(req.body?.customNote);

      const sceneDesc = SCENE_PROMPTS[sceneId] || SCENE_PROMPTS.hall_entrance;
      const gownDesc = GOWN_PROMPTS[gownStyle] || GOWN_PROMPTS.princess_lace;
      const suitDesc = SUIT_PROMPTS[suitStyle] || SUIT_PROMPTS.classic_black;

      const inputBlocks: Array<
        | { type: "image"; data: string; mime_type: string }
        | { type: "text"; text: string }
      > = [
        { type: "image", data: brideImage.data, mime_type: brideImage.mimeType },
      ];

      let prompt: string;
      if (groomImage) {
        inputBlocks.push({
          type: "image",
          data: groomImage.data,
          mime_type: groomImage.mimeType,
        });
        prompt = `Create a photorealistic luxury wedding photograph combining the two people from the provided reference images as the bride and groom. Keep the exact facial identity, eyes, smile, skin tone, and likeness of the woman from image 1 (the bride) and the man from image 2 (the groom). Dress the bride in ${gownDesc} with soft bridal hair and subtle timeless bridal makeup, holding a small white floral bouquet. Dress the groom in ${suitDesc}. Place them standing naturally together in the following setting: ${sceneDesc} ${customNote ? `Additional styling request: ${customNote}.` : ""} Natural realistic lighting, seamless integration of faces and bodies, authentic hands and proportions, shot on 85mm full-frame lens, no text, no watermarks.`;
      } else {
        prompt = `Create a photorealistic luxury bridal photograph featuring the woman from the provided reference image as the bride. Keep her exact facial identity, eyes, smile, skin tone, and likeness. Dress her in ${gownDesc} with refined bridal makeup and a delicate white floral bouquet. Place her alongside a smartly dressed groom wearing ${suitDesc} seen naturally from a gentle three-quarter angle so the bride remains the primary focal portrait, in the following setting: ${sceneDesc} ${customNote ? `Additional styling request: ${customNote}.` : ""} Natural realistic lighting, authentic proportions, shot on 85mm full-frame lens, no text, no watermarks.`;
      }

      inputBlocks.push({ type: "text", text: prompt });

      let reservedCredits: CreditsSnapshot;
      try {
        reservedCredits = await reserveCredit(req.authUid!);
      } catch (creditErr) {
        const { status, message } = formatCreditError(creditErr);
        res.status(status).json({ error: message });
        return;
      }

      let outImg: { data?: string; mime_type?: string } | undefined;
      try {
        const interaction = await ai.interactions.create({
          model: "gemini-3.1-flash-lite-image",
          input: inputBlocks,
          response_format: {
            type: "image",
            aspect_ratio: aspectRatio,
          },
          store: false,
        });
        outImg = interaction.output_image;
        if (!outImg?.data) {
          await refundCredit(req.authUid!, reservedCredits.dayKey);
          res.status(502).json({ error: "مدل تصویری برنگرداند. اعتبار شما برگشت داده شد." });
          return;
        }
      } catch (genErr) {
        await refundCredit(req.authUid!, reservedCredits.dayKey);
        const { status, message } = formatUpstreamError(genErr);
        res.status(status).json({ error: `${message} اعتبار شما برگشت داده شد.` });
        return;
      }

      const mimeType = outImg.mime_type || "image/png";
      res.json({
        imageDataUrl: `data:${mimeType};base64,${outImg.data}`,
        mimeType,
        credits: reservedCredits,
      });
    } catch (err) {
      const { status, message } = formatUpstreamError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Salon Haircut, Hair Color & Makeup Virtual Try-On
  app.post("/api/hair-makeup", requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!requireConsent(req, res)) return;
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: "کلید Gemini API روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets آن را اضافه کنید.",
        });
        return;
      }

      const image = validateImage(req.body?.image, "مشتری");
      if (!image) {
        res.status(400).json({ error: "لطفاً عکس مشتری را بارگذاری کنید." });
        return;
      }

      const haircutId = String(req.body?.haircutId || "keep");
      const hairColorId = String(req.body?.hairColorId || "keep");
      const makeupId = String(req.body?.makeupId || "keep");
      const customNote = sanitizeNote(req.body?.customNote);

      const cutDesc = HAIRCUT_PROMPTS[haircutId] || "";
      const colorDesc = HAIR_COLOR_PROMPTS[hairColorId] || "";
      const makeupDesc = MAKEUP_PROMPTS[makeupId] || "";

      if (!cutDesc && !colorDesc && !makeupDesc && !customNote) {
        res.status(400).json({ error: "لطفاً حداقل یک مدل مو، رنگ مو یا سبک آرایش را انتخاب کنید." });
        return;
      }

      const edits: string[] = [];
      if (cutDesc) edits.push(`Change the hairstyle/haircut to ${cutDesc}`);
      if (colorDesc) edits.push(`Change the hair color to ${colorDesc}`);
      if (makeupDesc) edits.push(`Apply ${makeupDesc}`);
      if (customNote) edits.push(`Additional request: ${customNote}`);

      const prompt = `Photorealistic professional salon beauty edit on the provided portrait. Strictly preserve the exact same person's facial identity, eye shape, nose, jawline, ears, expression, head pose, neck, shoulders, clothing, and studio background unchanged. Apply ONLY the following realistic beauty changes: ${edits.join(". ")}. Keep realistic natural hair strands, skin pores, and original studio lighting direction seamlessly blended. No text, no borders, no watermarks.`;

      let reservedCredits: CreditsSnapshot;
      try {
        reservedCredits = await reserveCredit(req.authUid!);
      } catch (creditErr) {
        const { status, message } = formatCreditError(creditErr);
        res.status(status).json({ error: message });
        return;
      }

      let outImg: { data?: string; mime_type?: string } | undefined;
      try {
        const interaction = await ai.interactions.create({
          model: "gemini-3.1-flash-lite-image",
          input: [
            { type: "image", data: image.data, mime_type: image.mimeType },
            { type: "text", text: prompt },
          ],
          response_format: {
            type: "image",
          },
          store: false,
        });
        outImg = interaction.output_image;
        if (!outImg?.data) {
          await refundCredit(req.authUid!, reservedCredits.dayKey);
          res.status(502).json({ error: "مدل تصویری برنگرداند. اعتبار شما برگشت داده شد." });
          return;
        }
      } catch (genErr) {
        await refundCredit(req.authUid!, reservedCredits.dayKey);
        const { status, message } = formatUpstreamError(genErr);
        res.status(status).json({ error: `${message} اعتبار شما برگشت داده شد.` });
        return;
      }

      const mimeType = outImg.mime_type || "image/png";
      res.json({
        imageDataUrl: `data:${mimeType};base64,${outImg.data}`,
        mimeType,
        credits: reservedCredits,
      });
    } catch (err) {
      const { status, message } = formatUpstreamError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. AI Fashion Avatar Virtual Try-On (Gallery Garment & Modest Editorial Categories)
  app.post("/api/avatar-tryon", requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!requireConsent(req, res)) return;
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: "کلید Gemini API روی سرور تنظیم نشده است. لطفاً در بخش Settings > Secrets آن را اضافه کنید.",
        });
        return;
      }

      const garmentImage = validateImage(req.body?.garmentImage, "لباس");
      const skinId = String(req.body?.skinId || "wheat");
      const hairStyleId = String(req.body?.hairStyleId || "long_waves");
      const hairColorId = String(req.body?.hairColorId || "chocolate_brown");
      const eyeId = String(req.body?.eyeId || "dark_brown");
      const makeupId = String(req.body?.makeupId || "natural_daily");
      const outfitCategory = String(req.body?.outfitCategory || (garmentImage ? "gallery_garment" : "casual_boutique"));
      const sceneId = String(req.body?.sceneId || "studio_luxury");
      const aspectRatioRaw = String(req.body?.aspectRatio || "4:5");
      const allowedRatios = new Set(["1:1", "4:5", "9:16", "3:4"]);
      const aspectRatio = allowedRatios.has(aspectRatioRaw) ? aspectRatioRaw : "4:5";
      const customNote = sanitizeNote(req.body?.customNote);

      const skinDesc = AVATAR_SKIN_PROMPTS[skinId] || AVATAR_SKIN_PROMPTS.wheat;
      const hairStyleDesc = AVATAR_HAIR_STYLE_PROMPTS[hairStyleId] || AVATAR_HAIR_STYLE_PROMPTS.long_waves;
      const hairColorDesc = HAIR_COLOR_PROMPTS[hairColorId] || "rich natural dark brown hair color";
      const eyeDesc = AVATAR_EYE_PROMPTS[eyeId] || AVATAR_EYE_PROMPTS.dark_brown;
      const makeupDesc = MAKEUP_PROMPTS[makeupId] || MAKEUP_PROMPTS.natural_daily;
      const outfitDesc = AVATAR_OUTFIT_PROMPTS[outfitCategory] || AVATAR_OUTFIT_PROMPTS.casual_boutique;
      const sceneDesc = AVATAR_SCENE_PROMPTS[sceneId] || AVATAR_SCENE_PROMPTS.studio_luxury;

      const inputBlocks: Array<
        | { type: "image"; data: string; mime_type: string }
        | { type: "text"; text: string }
      > = [];

      if (garmentImage) {
        inputBlocks.push({
          type: "image",
          data: garmentImage.data,
          mime_type: garmentImage.mimeType,
        });
      }

      const garmentClause = garmentImage
        ? `Dress the fashion model accurately in the exact garment shown in the provided reference photo, preserving its cut, fabric texture, seams, and colors faithfully.`
        : outfitDesc;

      const hairClause =
        hairStyleId === "hijab_silk"
          ? hairStyleDesc
          : `${hairStyleDesc} in ${hairColorDesc}`;

      const prompt = `Create a photorealistic luxury commercial fashion catalog photograph of an adult fictional female fashion model (AI avatar) posing tastefully full-length or three-quarter length. Model appearance: ${skinDesc}, ${hairClause}, ${eyeDesc}, and ${makeupDesc}. Outfit: ${garmentClause} Setting: ${sceneDesc}. ${customNote ? `Additional styling note: ${customNote}.` : ""} Keep tasteful, modest, family-friendly editorial fashion styling suitable for a high-end boutique catalog and Instagram story ad. Crisp 85mm fashion magazine lighting, natural skin texture, accurate hands and proportions, no text, no watermarks, no logos.`;

      inputBlocks.push({ type: "text", text: prompt });

      let reservedCredits: CreditsSnapshot;
      try {
        reservedCredits = await reserveCredit(req.authUid!);
      } catch (creditErr) {
        const { status, message } = formatCreditError(creditErr);
        res.status(status).json({ error: message });
        return;
      }

      let outImg: { data?: string; mime_type?: string } | undefined;
      try {
        const interaction = await ai.interactions.create({
          model: "gemini-3.1-flash-lite-image",
          input: inputBlocks,
          response_format: {
            type: "image",
            aspect_ratio: aspectRatio,
          },
          store: false,
        });
        outImg = interaction.output_image;
        if (!outImg?.data) {
          await refundCredit(req.authUid!, reservedCredits.dayKey);
          res.status(502).json({ error: "مدل تصویری برنگرداند. اعتبار شما برگشت داده شد." });
          return;
        }
      } catch (genErr) {
        await refundCredit(req.authUid!, reservedCredits.dayKey);
        const { status, message } = formatUpstreamError(genErr);
        res.status(status).json({ error: `${message} اعتبار شما برگشت داده شد.` });
        return;
      }

      const mimeType = outImg.mime_type || "image/png";
      res.json({
        imageDataUrl: `data:${mimeType};base64,${outImg.data}`,
        mimeType,
        credits: reservedCredits,
      });
    } catch (err) {
      const { status, message } = formatUpstreamError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Tavana Studio server listening on http://localhost:${PORT}`);
  });
}

void startServer();
