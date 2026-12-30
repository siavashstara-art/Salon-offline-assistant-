import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, Loader2, Upload } from "lucide-react";
import { BeforeAfterSlider } from "../lib/beforeAfterSlider";
import { loadImageElement } from "../lib/beautyEngine";
import {
  downloadDataUrl,
  fileToPayload,
  imageElementToPayload,
} from "../lib/imageData";
import { SAMPLE_PORTRAITS } from "../lib/presets";
import { apiUrl } from "../lib/apiBase";
import { getVerifiedAuthHeaders, ServerCredits } from "../lib/firebase";
import { ConsentGate } from "./ConsentGate";

interface HairMakeupStudioProps {
  sourceImage: HTMLImageElement | null;
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onUploadFile: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  onSendToStudio: (dataUrl: string, label: string) => void;
  onNotify: (msg: string) => void;
  onCreditUsed?: (label: string, credits?: ServerCredits) => void;
}

interface LookVariant {
  id: string;
  label: string;
  dataUrl: string;
  imageEl: HTMLImageElement;
}

const HAIRCUTS = [
  { id: "keep", label: "بدون تغییر" },
  { id: "bob_classic", label: "باب کلاسیک" },
  { id: "long_layers", label: "لیر بلند" },
  { id: "pixie_modern", label: "پیکسی مدرن" },
  { id: "curtain_bangs", label: "چتری پرده‌ای" },
  { id: "hollywood_waves", label: "ویو هالیوودی" },
  { id: "sleek_ponytail", label: "دم‌اسبی شیک" },
  { id: "bridal_updo", label: "شینیون عروس" },
] as const;

const HAIR_COLORS = [
  { id: "keep", label: "اصلی", swatch: "#E4E4E7" },
  { id: "honey_blonde", label: "بلوند عسلی", swatch: "#C89B54" },
  { id: "chocolate_brown", label: "شکلاتی", swatch: "#4A2E20" },
  { id: "jet_black", label: "مشکی", swatch: "#17171B" },
  { id: "burgundy", label: "شرابی", swatch: "#6E2133" },
  { id: "caramel_ombre", label: "آمبره کاراملی", swatch: "#9E6A3D" },
  { id: "copper_natural", label: "مسی طبیعی", swatch: "#A9522B" },
  { id: "ash_blonde", label: "بلوند یخی", swatch: "#C2B9A8" },
] as const;

const MAKEUP_LOOKS = [
  { id: "keep", label: "بدون تغییر" },
  { id: "natural_daily", label: "طبیعی روزانه" },
  { id: "glam_evening", label: "گلم شب" },
  { id: "smoky_eyes", label: "اسموکی چشم" },
  { id: "classic_red_lip", label: "رژ قرمز کلاسیک" },
  { id: "golden_bronze", label: "برنزه طلایی" },
  { id: "bridal_european", label: "عروس اروپایی" },
] as const;

export const HairMakeupStudio: React.FC<HairMakeupStudioProps> = ({
  sourceImage,
  isSignedIn,
  onRequireAuth,
  onUploadFile,
  onSelectSample,
  onSendToStudio,
  onNotify,
  onCreditUsed,
}) => {
  const [haircutId, setHaircutId] = useState<string>("bob_classic");
  const [hairColorId, setHairColorId] = useState<string>("honey_blonde");
  const [makeupId, setMakeupId] = useState<string>("natural_daily");
  const [customNote, setCustomNote] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [consultPackages, setConsultPackages] = useState([
    {
      id: "natural",
      title: "پکیج طبیعی",
      price: "۱٬۲۰۰٬۰۰۰ تومان",
      haircutId: "curtain_bangs",
      hairColorId: "chocolate_brown",
      makeupId: "natural_daily",
    },
    {
      id: "trend",
      title: "پکیج ترند",
      price: "۲٬۴۰۰٬۰۰۰ تومان",
      haircutId: "bob_classic",
      hairColorId: "caramel_ombre",
      makeupId: "golden_bronze",
    },
    {
      id: "glam",
      title: "پکیج مجلسی",
      price: "۳٬۵۰۰٬۰۰۰ تومان",
      haircutId: "hollywood_waves",
      hairColorId: "honey_blonde",
      makeupId: "glam_evening",
    },
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variants, setVariants] = useState<LookVariant[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);

  const sliderContainerRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<BeforeAfterSlider | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeVariant =
    variants.find((v) => v.id === activeVariantId) || variants[0] || null;

  // Clear variants if the source portrait changes drastically (only keep when comparing same customer)
  useEffect(() => {
    setVariants([]);
    setActiveVariantId(null);
    if (sliderRef.current) {
      sliderRef.current.destroy();
      sliderRef.current = null;
    }
  }, [sourceImage]);

  // Mount / update the golden BeforeAfterSlider whenever a generated look is active
  useEffect(() => {
    const container = sliderContainerRef.current;
    if (!container || !sourceImage || !activeVariant) {
      if (sliderRef.current) {
        sliderRef.current.destroy();
        sliderRef.current = null;
      }
      return;
    }

    if (sliderRef.current) {
      sliderRef.current.update(sourceImage, activeVariant.imageEl, false);
    } else {
      sliderRef.current = new BeforeAfterSlider(
        container,
        sourceImage,
        activeVariant.imageEl,
        { initialPos: 0.5 }
      );
    }

    return () => {
      if (sliderRef.current) {
        sliderRef.current.destroy();
        sliderRef.current = null;
      }
    };
  }, [sourceImage, activeVariant]);

  const handleGenerate = async () => {
    if (!sourceImage) {
      setError("ابتدا عکس خام مشتری را بارگذاری کنید.");
      return;
    }
    if (
      haircutId === "keep" &&
      hairColorId === "keep" &&
      makeupId === "keep" &&
      !customNote.trim()
    ) {
      setError("حداقل یک مدل مو، رنگ مو یا آرایش را انتخاب کنید.");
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
      const payload = imageElementToPayload(sourceImage, 1024);
      const response = await fetch(apiUrl("/api/hair-makeup"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          image: { data: payload.data, mimeType: payload.mimeType },
          haircutId,
          hairColorId,
          makeupId,
          customNote,
          consentConfirmed: true,
        }),
      });
      const json = (await response.json()) as {
        imageDataUrl?: string;
        credits?: ServerCredits;
        error?: string;
      };
      if (!response.ok || !json.imageDataUrl) {
        if (response.status === 401) onRequireAuth();
        throw new Error(json.error || "اعمال تغییر مو و آرایش انجام نشد.");
      }

      const imageEl = await loadImageElement(json.imageDataUrl);
      const parts = [
        haircutId !== "keep"
          ? HAIRCUTS.find((h) => h.id === haircutId)?.label
          : null,
        hairColorId !== "keep"
          ? HAIR_COLORS.find((c) => c.id === hairColorId)?.label
          : null,
        makeupId !== "keep"
          ? MAKEUP_LOOKS.find((m) => m.id === makeupId)?.label
          : null,
      ].filter(Boolean);
      const label = parts.join(" · ") || "تغییر سفارشی";

      const created: LookVariant = {
        id: `${Date.now()}`,
        label,
        dataUrl: json.imageDataUrl,
        imageEl,
      };
      setVariants((prev) => [created, ...prev]);
      setActiveVariantId(created.id);
      onCreditUsed?.(`پرو مو و آرایش: ${label}`, json.credits);
      onNotify("مدل جدید آماده مقایسه قبل و بعد است.");
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_REQUIRED") {
        onRequireAuth();
        setError("برای استفاده از پرو هوش مصنوعی، ابتدا وارد حساب کاربری خود شوید.");
      } else if (err instanceof Error && err.message === "AUTH_UNVERIFIED") {
        setError("حساب شما باید با ایمیل تأییدشده (گوگل) یا شماره موبایل احراز شده باشد.");
      } else {
        setError(err instanceof Error ? err.message : "خطا در ارتباط با سرور.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUploadCustomer = async (file: File) => {
    try {
      await fileToPayload(file, 1024);
      onUploadFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن فایل ناموفق بود.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Before/After Salon Preview */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#111113]">
              اتاق پرو هیرکات، رنگ مو و آرایش
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              چندین مدل مو و آرایش را روی عکس خام مشتری امتحان کنید و با اسلایدر طلایی مقایسه نمایید.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadCustomer(f);
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>عکس مشتری</span>
            </button>
            {activeVariant && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onSendToStudio(activeVariant.dataUrl, activeVariant.label)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ارسال به استودیو</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(activeVariant.dataUrl, "tavana-salon-look.png")
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
          {isGenerating ? (
            <div className="flex aspect-[3/4] max-h-[600px] w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#F4F4F5] px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#B83254]" />
              <p className="text-sm font-medium text-[#111113]">
                در حال اجرای هیرکات، رنگ مو و آرایش روی چهره مشتری...
              </p>
            </div>
          ) : activeVariant ? (
            <div dir="ltr" className="relative flex flex-col items-center rounded-lg bg-[#F4F4F5] p-2 sm:p-3">
              <div ref={sliderContainerRef} className="w-full" />
              <span className="pointer-events-none absolute bottom-11 left-5 rounded bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                خام
              </span>
              <span className="pointer-events-none absolute bottom-11 right-5 rounded bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                {activeVariant.label}
              </span>
              <p className="mt-2 text-xs text-[#52525B]" dir="rtl">
                {activeVariant.label}
              </p>
            </div>
          ) : sourceImage ? (
            <div className="flex flex-col items-center rounded-lg bg-[#F4F4F5] p-3">
              <img
                src={sourceImage.src}
                alt="عکس خام مشتری"
                className="max-h-[580px] w-auto max-w-full rounded-lg object-contain"
              />
              <p className="mt-3 text-xs text-[#52525B]">
                عکس خام فعلی — مدل مو، رنگ و آرایش موردنظر را انتخاب کرده و «امتحان روی عکس» را بزنید.
              </p>
            </div>
          ) : null}

          {/* Session Variants Strip for comparing multiple looks */}
          {variants.length > 0 && (
            <div className="mt-4 border-t border-[#F4F4F5] pt-4">
              <p className="mb-2 text-xs font-medium text-[#52525B]">
                مدل‌های امتحان‌شده روی این مشتری (برای مقایسه کلیک کنید)
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {variants.map((v) => {
                  const active = activeVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVariantId(v.id)}
                      className={`flex w-24 shrink-0 flex-col overflow-hidden rounded-lg border text-right transition-colors cursor-pointer ${
                        active
                          ? "border-[#B83254] ring-1 ring-[#B83254]"
                          : "border-[#E4E4E7] hover:border-[#A1A1AA]"
                      }`}
                    >
                      <img
                        src={v.dataUrl}
                        alt={v.label}
                        className="h-24 w-full object-cover"
                      />
                      <span className="truncate bg-white px-2 py-1.5 text-[10px] font-medium text-[#111113]">
                        {v.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick sample picker */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F4F4F5] pt-3">
            <span className="text-xs text-[#71717A] ml-1">نمونه‌ها:</span>
            {SAMPLE_PORTRAITS.slice(0, 3).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSample(s.id)}
                className="rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs text-[#52525B] hover:border-[#111113] hover:text-[#111113] cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Salon Look Controls */}
      <aside className="lg:col-span-5 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6 space-y-5">
        {error && (
          <div className="rounded-lg border border-[#B83254]/25 bg-[#B83254]/5 px-3.5 py-2.5 text-xs text-[#9E2746] leading-relaxed">
            {error}
          </div>
        )}

        {/* 3-Look Mirror Consultation Strip */}
        <div className="border-b border-[#E4E4E7] pb-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#111113]">
              مشاوره سریع ۳ مدل کنار آینه
            </span>
            <span className="text-[10px] text-[#71717A]">نام و قیمت قابل ویرایش</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {consultPackages.map((pkg, idx) => (
              <div
                key={pkg.id}
                className="flex flex-col gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFB] p-2"
              >
                <input
                  type="text"
                  value={pkg.title}
                  onChange={(e) =>
                    setConsultPackages((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, title: e.target.value } : p))
                    )
                  }
                  aria-label="نام پکیج"
                  className="w-full rounded border border-[#E4E4E7] bg-white px-1.5 py-1 text-[11px] font-semibold text-[#111113] focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="text"
                  value={pkg.price}
                  onChange={(e) =>
                    setConsultPackages((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, price: e.target.value } : p))
                    )
                  }
                  aria-label="قیمت پکیج"
                  className="w-full rounded border border-[#E4E4E7] bg-white px-1.5 py-1 text-[10px] text-[#52525B] focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHaircutId(pkg.haircutId);
                    setHairColorId(pkg.hairColorId);
                    setMakeupId(pkg.makeupId);
                    onNotify(`ترکیب «${pkg.title}» انتخاب شد.`);
                  }}
                  className="w-full rounded bg-[#111113] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#27272A] cursor-pointer"
                >
                  انتخاب
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Haircuts */}
        <div>
          <span className="block text-xs font-semibold text-[#111113] mb-2.5">
            مدل هیرکات / شینیون
          </span>
          <div className="grid grid-cols-2 gap-2">
            {HAIRCUTS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHaircutId(h.id)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  haircutId === h.id
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hair Colors */}
        <div className="border-t border-[#E4E4E7] pt-4">
          <span className="block text-xs font-semibold text-[#111113] mb-2.5">
            رنگ مو
          </span>
          <div className="grid grid-cols-2 gap-2">
            {HAIR_COLORS.map((c) => {
              const active = hairColorId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setHairColorId(c.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-[#B83254] bg-[#B83254]/8 text-[#111113]"
                      : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                    style={{ backgroundColor: c.swatch }}
                  />
                  <span className="truncate">{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Makeup */}
        <div className="border-t border-[#E4E4E7] pt-4">
          <span className="block text-xs font-semibold text-[#111113] mb-2.5">
            سبک آرایش
          </span>
          <div className="grid grid-cols-2 gap-2">
            {MAKEUP_LOOKS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMakeupId(m.id)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  makeupId === m.id
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#52525B] mb-1">
            جزئیات اضافه (اختیاری)
          </label>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="مثلاً: هایلایت روشن جلو صورت، رژ صورتی مات"
            className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-xs text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#111113] focus:outline-none"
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
          className="w-full rounded-lg bg-[#B83254] px-5 py-3 text-sm font-medium text-white hover:bg-[#9E2746] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isGenerating ? "در حال اعمال..." : "امتحان روی عکس مشتری"}
        </button>
      </aside>
    </div>
  );
};
