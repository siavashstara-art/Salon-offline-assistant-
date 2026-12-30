import React, { useRef, useState } from "react";
import { ArrowLeft, Download, Loader2, Share2, Trash2, Upload } from "lucide-react";
import { Base64ImagePayload, downloadDataUrl, fileToPayload } from "../lib/imageData";
import { apiUrl } from "../lib/apiBase";
import { getVerifiedAuthHeaders, ServerCredits } from "../lib/firebase";
import { ConsentGate } from "./ConsentGate";

interface AvatarStudioProps {
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onSendToStudio: (dataUrl: string, label: string) => void;
  onSendToPoster: (dataUrl: string, label: string) => void;
  onNotify: (msg: string) => void;
  onCreditUsed?: (label: string, credits?: ServerCredits) => void;
}

interface GeneratedAvatar {
  id: string;
  label: string;
  dataUrl: string;
  createdAt: number;
}

const SKIN_TONES = [
  { id: "fair", label: "روشن", swatch: "#F1D4C0" },
  { id: "wheat", label: "گندمی", swatch: "#D9AC8B" },
  { id: "bronze", label: "برنزه", swatch: "#AE7A54" },
  { id: "deep", label: "شکلاتی گرم", swatch: "#70462D" },
] as const;

const HAIR_STYLES = [
  { id: "long_waves", label: "موج‌دار بلند" },
  { id: "bob", label: "باب کوتاه" },
  { id: "updo", label: "شینیون کلاسیک" },
  { id: "braid", label: "بافت شیک" },
  { id: "hijab_silk", label: "باحجاب و شال ابریشم" },
] as const;

const HAIR_COLORS = [
  { id: "chocolate_brown", label: "شکلاتی", swatch: "#4A2E20" },
  { id: "jet_black", label: "مشکی", swatch: "#17171B" },
  { id: "honey_blonde", label: "بلوند عسلی", swatch: "#C89B54" },
  { id: "ash_blonde", label: "بلوند یخی", swatch: "#C2B9A8" },
  { id: "copper_natural", label: "مسی", swatch: "#A9522B" },
  { id: "burgundy", label: "شرابی", swatch: "#6E2133" },
] as const;

const EYE_COLORS = [
  { id: "dark_brown", label: "قهوه‌ای تیره", swatch: "#4B3022" },
  { id: "honey_gold", label: "عسلی طلایی", swatch: "#C8963E" },
  { id: "ice_blue", label: "آبی یخی", swatch: "#5AA9E6" },
  { id: "emerald", label: "سبز زمردی", swatch: "#2E8B63" },
  { id: "pearl_grey", label: "طوسی یخی", swatch: "#9BA3AC" },
] as const;

const MAKEUP_OPTIONS = [
  { id: "natural_daily", label: "طبیعی روزانه" },
  { id: "glam_evening", label: "گلم شب" },
  { id: "golden_bronze", label: "برنزه طلایی" },
  { id: "bridal_european", label: "عروس لطیف" },
  { id: "classic_red_lip", label: "کلاسیک رژ قرمز" },
] as const;

const OUTFIT_CATEGORIES = [
  { id: "gallery_garment", label: "لباس آپلودشده از گالری" },
  { id: "abaya_chador", label: "عبا و چادر مجلسی" },
  { id: "bridal_gown", label: "لباس عروس" },
  { id: "evening_couture", label: "مجلسی و شب" },
  { id: "casual_boutique", label: "بوتیک و کت‌وشلوار" },
  { id: "modest_lounge", label: "راحتی / خواب پوشیده" },
  { id: "activewear", label: "اسپرت و بادی پوشیده" },
  { id: "resort_dress", label: "ساحلی / ریزورت پوشیده" },
] as const;

const SCENES = [
  { id: "studio_luxury", label: "استودیو لوکس طلایی" },
  { id: "boutique_runway", label: "گالری و بوتیک" },
  { id: "palace_hall", label: "تالار و کاخ" },
  { id: "cafe_paris", label: "کافه اروپایی" },
  { id: "city_street", label: "خیابان فشن" },
  { id: "garden_villa", label: "باغ ویلا" },
  { id: "desert_dusk", label: "کویر غروب" },
  { id: "beach_resort", label: "تراس ساحلی" },
] as const;

const RATIOS = [
  { id: "9:16", label: "۹:۱۶ استوری" },
  { id: "4:5", label: "۴:۵ پست" },
  { id: "3:4", label: "۳:۴ کاتالوگ" },
  { id: "1:1", label: "۱:۱ مربع" },
] as const;

export const AvatarStudio: React.FC<AvatarStudioProps> = ({
  isSignedIn,
  onRequireAuth,
  onSendToStudio,
  onSendToPoster,
  onNotify,
  onCreditUsed,
}) => {
  const [garment, setGarment] = useState<Base64ImagePayload | null>(null);
  const [skinId, setSkinId] = useState<string>("wheat");
  const [hairStyleId, setHairStyleId] = useState<string>("long_waves");
  const [hairColorId, setHairColorId] = useState<string>("chocolate_brown");
  const [eyeId, setEyeId] = useState<string>("honey_gold");
  const [makeupId, setMakeupId] = useState<string>("natural_daily");
  const [outfitCategory, setOutfitCategory] = useState<string>("abaya_chador");
  const [sceneId, setSceneId] = useState<string>("studio_luxury");
  const [aspectRatio, setAspectRatio] = useState<string>("9:16");
  const [customNote, setCustomNote] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<GeneratedAvatar[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeResult = results.find((r) => r.id === selectedId) || results[0] || null;

  const handleUploadGarment = async (file: File) => {
    setError(null);
    try {
      const payload = await fileToPayload(file, 1024);
      setGarment(payload);
      setOutfitCategory("gallery_garment");
      onNotify("تصویر لباس از گالری بارگذاری شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن فایل لباس ناموفق بود.");
    }
  };

  const handleGenerate = async () => {
    if (outfitCategory === "gallery_garment" && !garment) {
      setError("لطفاً ابتدا عکس لباس را از گالری آپلود کنید یا یک دسته آماده انتخاب نمایید.");
      return;
    }
    if (!consentConfirmed) {
      setError("لطفاً ابتدا تأیید کنید همه افراد حاضر در عکس ۱۸ سال یا بیشتر دارند و موافق‌اند.");
      return;
    }
    setIsGenerating(true);
    setError(null);
    try {
      const headers = await getVerifiedAuthHeaders();
      const res = await fetch(apiUrl("/api/avatar-tryon"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...(garment
            ? { garmentImage: { data: garment.data, mimeType: garment.mimeType } }
            : {}),
          skinId,
          hairStyleId,
          hairColorId,
          eyeId,
          makeupId,
          outfitCategory,
          sceneId,
          aspectRatio,
          customNote,
          consentConfirmed: true,
        }),
      });
      const json = (await res.json()) as {
        imageDataUrl?: string;
        credits?: ServerCredits;
        error?: string;
      };
      if (!res.ok || !json.imageDataUrl) {
        if (res.status === 401) onRequireAuth();
        throw new Error(json.error || "ساخت تصویر آواتار انجام نشد.");
      }

      const outfitLabel =
        OUTFIT_CATEGORIES.find((o) => o.id === outfitCategory)?.label || "آواتار فشن";
      const created: GeneratedAvatar = {
        id: `${Date.now()}`,
        label: outfitLabel,
        dataUrl: json.imageDataUrl,
        createdAt: Date.now(),
      };
      setResults((prev) => [created, ...prev]);
      setSelectedId(created.id);
      onCreditUsed?.(`آواتار AI: ${outfitLabel}`, json.credits);
      onNotify("تصویر آواتار آماده ویرایش، افزودن اکسسوری و ساخت پوستر است.");
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_REQUIRED") {
        onRequireAuth();
        setError("برای ساخت آواتار با هوش مصنوعی، ابتدا وارد حساب کاربری خود شوید.");
      } else if (err instanceof Error && err.message === "AUTH_UNVERIFIED") {
        setError("حساب شما باید با ایمیل تأییدشده (گوگل) یا شماره موبایل احراز شده باشد.");
      } else {
        setError(err instanceof Error ? err.message : "خطا در ارتباط با سرور.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleShare = async () => {
    if (!activeResult) return;
    try {
      const resp = await fetch(activeResult.dataUrl);
      const blob = await resp.blob();
      const file = new File([blob], `tavana-avatar-${Date.now()}.png`, {
        type: blob.type || "image/png",
      });
      if (
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: activeResult.label,
        });
        return;
      }
    } catch {
      // Fallback to direct download below
    }
    downloadDataUrl(activeResult.dataUrl, "tavana-avatar.png");
    onNotify("برای ارسال در اینستاگرام یا تلگرام، فایل دانلود شد.");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Stage */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#EAD9B7]">
              آواتار فشن هوش مصنوعی
            </h1>
            <p className="mt-0.5 text-xs text-[#C9BBA6]">
              لباس گالری خود را تن آواتار اختصاصی کنید، سپس در استودیو رنگ پوست، اندام، عینک، تاج، تل، لنز، پیکسل صورت یا پوستر اینستاگرام و تلگرام بسازید.
            </p>
          </div>

          {activeResult && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSendToStudio(activeResult.dataUrl, activeResult.label)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#382B20] bg-[#16120F] px-3 py-1.5 text-xs font-medium text-[#EAD9B7] hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ادامه در استودیو</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSendToPoster(activeResult.dataUrl, activeResult.label)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3 py-1.5 text-xs font-medium text-[#EAD9B7] hover:bg-[#D4AF37] hover:text-[#0B0A09] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ساخت پوستر</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#382B20] bg-[#16120F] px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>اشتراک</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(activeResult.dataUrl, "tavana-avatar.png")
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#0B0A09] hover:bg-[#E5C55C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#382B20] bg-[#16120F] p-4">
          {isGenerating ? (
            <div className="flex aspect-[4/5] max-h-[620px] w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#0F0C0A] px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#D4AF37]" />
              <p className="text-sm font-medium text-[#EAD9B7]">
                در حال طراحی آواتار و پوشش لباس در لوکیشن انتخابی...
              </p>
              <p className="text-xs text-[#9C8E79]">
                ممکن است چند ثانیه زمان ببرد.
              </p>
            </div>
          ) : activeResult ? (
            <div className="flex flex-col items-center">
              <img
                src={activeResult.dataUrl}
                alt={activeResult.label}
                className="max-h-[640px] w-auto max-w-full rounded-lg object-contain"
              />
              <p className="mt-3 text-xs text-[#C9BBA6]">{activeResult.label}</p>
            </div>
          ) : (
            <div className="flex aspect-[4/5] max-h-[580px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#382B20] bg-[#0F0C0A] px-8 text-center">
              <p className="text-base font-semibold text-[#EAD9B7]">
                استودیو آواتار و پرو مجازی لباس
              </p>
              <p className="mt-2 max-w-md text-xs text-[#C9BBA6] leading-relaxed">
                عکس لباس خود را از گالری آپلود کنید یا یک دسته (عبا و چادر مجلسی، عروس، مجلسی، بوتیک، راحتی و اسپرت) انتخاب نمایید، سپس چهره، رنگ پوست، مو، لنز و پس‌زمینه را تنظیم کنید.
              </p>
              <p className="mt-3 max-w-md text-[11px] text-[#9C8E79] leading-relaxed">
                پس از ساخت، می‌توانید با یک کلیک آن را به استودیو بفرستید و پیکسل صورت، فرم‌دهی اندام گلدونی/باسن/سینه، عینک آفتابی، تل مو، تاج، ماسک بالماسکه، نقاب خلیجی، پیرسینگ و تاتو را اضافه کنید.
              </p>
            </div>
          )}

          {results.length > 0 && (
            <div className="mt-4 border-t border-[#2B2119] pt-4">
              <p className="mb-2 text-xs font-medium text-[#C9BBA6]">
                خروجی‌های این نشست
              </p>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {results.map((item) => {
                  const selected = activeResult?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`shrink-0 overflow-hidden rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? "border-[#D4AF37] ring-1 ring-[#D4AF37]"
                          : "border-[#382B20] hover:border-[#8C7A63]"
                      }`}
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label}
                        className="h-20 w-16 object-cover block"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Controls Sidebar */}
      <aside className="lg:col-span-5 rounded-xl border border-[#382B20] bg-[#16120F] p-5 sm:p-6 space-y-5 text-[#F5EFE6]">
        {error && (
          <div className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#EAD9B7] leading-relaxed">
            {error}
          </div>
        )}

        {/* Garment Upload */}
        <div>
          <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
            عکس لباس از گالری (اختیاری)
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadGarment(f);
              e.target.value = "";
            }}
            className="hidden"
          />
          {garment ? (
            <div className="relative overflow-hidden rounded-lg border border-[#382B20] bg-[#0F0C0A]">
              <img
                src={garment.previewUrl}
                alt="لباس گالری"
                className="h-36 w-full object-contain"
              />
              <button
                type="button"
                onClick={() => {
                  setGarment(null);
                  if (outfitCategory === "gallery_garment") {
                    setOutfitCategory("abaya_chador");
                  }
                }}
                aria-label="حذف لباس"
                className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-[#F5EFE6] hover:bg-[#D4AF37] hover:text-[#0B0A09] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <span className="block border-t border-[#2B2119] px-3 py-1.5 text-[11px] text-[#EAD9B7]">
                عکس لباس آماده پرو روی آواتار است
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#544030] bg-[#0F0C0A] text-xs text-[#C9BBA6] hover:border-[#D4AF37] hover:text-[#EAD9B7] transition-colors cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>آپلود عکس لباس از گالری</span>
            </button>
          )}
        </div>

        {/* Outfit Category */}
        <div className="border-t border-[#2B2119] pt-4">
          <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
            سبک پوشش / دسته‌بندی لباس
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {OUTFIT_CATEGORIES.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOutfitCategory(o.id)}
                className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  outfitCategory === o.id
                    ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                    : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6] hover:text-[#F5EFE6]"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-[#9C8E79]">
            به‌دلیل محدودیت‌های ایمنی مدل هوش مصنوعی، لباس‌های باز و لباس زیر/مایو دوتکه تولید نمی‌شوند؛ اما عکس‌های کاتالوگ فروشگاه خود را می‌توانید به‌صورت محلی در تب استودیو و پوستر ویرایش و پیکسلی کنید.
          </p>
        </div>

        {/* Skin Tone */}
        <div className="border-t border-[#2B2119] pt-4">
          <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
            رنگ پوست آواتار
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {SKIN_TONES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSkinId(st.id)}
                className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-[10px] font-medium cursor-pointer ${
                  skinId === st.id
                    ? "border-[#D4AF37] bg-[#2A2018] text-[#EAD9B7]"
                    : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                }`}
              >
                <span
                  className="h-4 w-4 rounded-full border border-white/15"
                  style={{ backgroundColor: st.swatch }}
                />
                <span>{st.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Hair Style & Color */}
        <div className="border-t border-[#2B2119] pt-4 space-y-3">
          <div>
            <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
              مدل مو یا حجاب
            </span>
            <div className="flex flex-wrap gap-1.5">
              {HAIR_STYLES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHairStyleId(h.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                    hairStyleId === h.id
                      ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                      : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          {hairStyleId !== "hijab_silk" && (
            <div>
              <span className="block text-[11px] text-[#C9BBA6] mb-1.5">رنگ مو</span>
              <div className="grid grid-cols-3 gap-1.5">
                {HAIR_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setHairColorId(c.id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-medium cursor-pointer ${
                      hairColorId === c.id
                        ? "border-[#D4AF37] bg-[#2A2018] text-[#EAD9B7]"
                        : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                    }`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/15"
                      style={{ backgroundColor: c.swatch }}
                    />
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Eye Color & Makeup */}
        <div className="border-t border-[#2B2119] pt-4 space-y-3">
          <div>
            <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
              رنگ چشم / لنز
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EYE_COLORS.map((eye) => (
                <button
                  key={eye.id}
                  type="button"
                  onClick={() => setEyeId(eye.id)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                    eyeId === eye.id
                      ? "border-[#D4AF37] bg-[#2A2018] text-[#EAD9B7]"
                      : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/20"
                    style={{ backgroundColor: eye.swatch }}
                  />
                  <span>{eye.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11px] text-[#C9BBA6] mb-1.5">سبک آرایش</span>
            <div className="flex flex-wrap gap-1.5">
              {MAKEUP_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMakeupId(m.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                    makeupId === m.id
                      ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                      : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Location & Aspect Ratio */}
        <div className="border-t border-[#2B2119] pt-4 space-y-3">
          <div>
            <span className="block text-xs font-semibold text-[#EAD9B7] mb-2">
              پس‌زمینه و لوکیشن عکاسی
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {SCENES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSceneId(s.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                    sceneId === s.id
                      ? "border-[#D4AF37] bg-[#2A2018] text-[#EAD9B7]"
                      : "border-[#382B20] bg-[#1D1611] text-[#C9BBA6]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#C9BBA6]">کادر تصویر</span>
            <div className="inline-flex rounded-lg border border-[#382B20] bg-[#0F0C0A] p-0.5">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setAspectRatio(r.id)}
                  className={`rounded-md px-2 py-1 text-[10px] font-medium cursor-pointer ${
                    aspectRatio === r.id
                      ? "bg-[#D4AF37] text-[#0B0A09]"
                      : "text-[#C9BBA6]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="جزئیات اضافه (مثلاً: عینک آفتابی مشکی، تاج طلایی، نور غروب)"
            className="w-full rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-2 text-xs text-[#F5EFE6] placeholder:text-[#7E705D] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>

        <ConsentGate
          confirmed={consentConfirmed}
          onChange={setConsentConfirmed}
          isSignedIn={isSignedIn}
          onRequireAuth={onRequireAuth}
        />

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={isGenerating}
          className="w-full rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#0B0A09] hover:bg-[#E5C55C] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isGenerating ? "در حال ساخت آواتار..." : "ساخت تصویر آواتار"}
        </button>
      </aside>
    </div>
  );
};
