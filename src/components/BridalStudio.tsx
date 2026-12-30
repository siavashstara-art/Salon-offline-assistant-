import React, { useRef, useState } from "react";
import { Download, Loader2, Trash2, Upload, ArrowLeft } from "lucide-react";
import {
  Base64ImagePayload,
  downloadDataUrl,
  fileToPayload,
  imageElementToPayload,
} from "../lib/imageData";
import { SAMPLE_PORTRAITS } from "../lib/presets";
import { loadImageElement } from "../lib/beautyEngine";
import { apiUrl } from "../lib/apiBase";
import { getVerifiedAuthHeaders, ServerCredits } from "../lib/firebase";
import { ConsentGate } from "./ConsentGate";

interface BridalStudioProps {
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onSendToStudio: (dataUrl: string, label: string) => void;
  onNotify: (msg: string) => void;
  onCreditUsed?: (label: string, credits?: ServerCredits) => void;
}

interface GeneratedScene {
  id: string;
  sceneLabel: string;
  dataUrl: string;
  createdAt: number;
}

const SCENES = [
  {
    id: "hall_entrance",
    title: "ورود به سالن تالار و تشویق حضار",
    desc: "لوسترهای کریستال، گل‌آرایی مسیر، دست‌زدن مهمانان و گلبرگ‌های معلق",
  },
  {
    id: "dance_stage",
    title: "سن گرد رقص تالار",
    desc: "نورپردازی طلایی روی استیج دایره‌ای با فضای رمانتیک تالار",
  },
  {
    id: "wedding_car",
    title: "سوار شدن به ماشین عروس",
    desc: "خودروی سفید گل‌آرایی‌شده مقابل ورودی روشن تالار در غروب",
  },
] as const;

const GOWN_STYLES = [
  { id: "princess_lace", label: "پفی و دانتل" },
  { id: "minimal_silk", label: "ساتن مینیمال" },
  { id: "mermaid_beaded", label: "ماهی سنگ‌دوزی" },
  { id: "modest_hijab", label: "پوشیده و حجاب عروس" },
] as const;

const SUIT_STYLES = [
  { id: "classic_black", label: "تاکسیدو مشکی" },
  { id: "navy_velvet", label: "سرمه‌ای مجلسی" },
  { id: "ivory_tux", label: "کت عاجی داماد" },
] as const;

const RATIOS = [
  { id: "4:5", label: "۴:۵ پست" },
  { id: "9:16", label: "۹:۱۶ استوری" },
  { id: "16:9", label: "۱۶:۹ عریض" },
] as const;

export const BridalStudio: React.FC<BridalStudioProps> = ({
  isSignedIn,
  onRequireAuth,
  onSendToStudio,
  onNotify,
  onCreditUsed,
}) => {
  const [bride, setBride] = useState<Base64ImagePayload | null>(null);
  const [groom, setGroom] = useState<Base64ImagePayload | null>(null);
  const [sceneId, setSceneId] = useState<string>("hall_entrance");
  const [gownStyle, setGownStyle] = useState<string>("princess_lace");
  const [suitStyle, setSuitStyle] = useState<string>("classic_black");
  const [aspectRatio, setAspectRatio] = useState<string>("4:5");
  const [customNote, setCustomNote] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<GeneratedScene[]>([]);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);

  const brideInputRef = useRef<HTMLInputElement | null>(null);
  const groomInputRef = useRef<HTMLInputElement | null>(null);

  const activeResult =
    results.find((r) => r.id === selectedResultId) || results[0] || null;

  const handleUpload = async (
    file: File,
    target: "bride" | "groom"
  ) => {
    setError(null);
    try {
      const payload = await fileToPayload(file, 1024);
      if (target === "bride") setBride(payload);
      else setGroom(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "بارگذاری عکس ناموفق بود.");
    }
  };

  const handleUseSampleBride = async () => {
    setError(null);
    try {
      const img = await loadImageElement(SAMPLE_PORTRAITS[1].src);
      setBride(imageElementToPayload(img, 1024));
    } catch {
      setError("بارگذاری نمونه عروس ناموفق بود.");
    }
  };

  const handleGenerate = async () => {
    if (!bride) {
      setError("ابتدا عکس عروس را بارگذاری کنید یا از نمونه آماده استفاده نمایید.");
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
      const response = await fetch(apiUrl("/api/bridal-scene"), {
        method: "POST",
        headers,
        body: JSON.stringify({
          brideImage: { data: bride.data, mimeType: bride.mimeType },
          ...(groom
            ? { groomImage: { data: groom.data, mimeType: groom.mimeType } }
            : {}),
          sceneId,
          gownStyle,
          suitStyle,
          aspectRatio,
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
        throw new Error(json.error || "ساخت تصویر عروسی انجام نشد.");
      }

      const sceneLabel =
        SCENES.find((s) => s.id === sceneId)?.title || "صحنه عروسی";
      const created: GeneratedScene = {
        id: `${Date.now()}`,
        sceneLabel,
        dataUrl: json.imageDataUrl,
        createdAt: Date.now(),
      };
      setResults((prev) => [created, ...prev]);
      setSelectedResultId(created.id);
      onCreditUsed?.(`صحنه عروس و داماد: ${sceneLabel}`, json.credits);
      onNotify("تصویر عروس و داماد با موفقیت ساخته شد.");
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_REQUIRED") {
        onRequireAuth();
        setError("برای ساخت صحنه عروس و داماد با هوش مصنوعی، ابتدا وارد حساب کاربری خود شوید.");
      } else if (err instanceof Error && err.message === "AUTH_UNVERIFIED") {
        setError("حساب شما باید با ایمیل تأییدشده (گوگل) یا شماره موبایل احراز شده باشد.");
      } else {
        setError(err instanceof Error ? err.message : "خطا در ارتباط با سرور.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Output Preview Stage */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#111113]">
              استودیو عروس و داماد
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              لباس عروسی و دامادی را روی چهره واقعی مهمانان آرایشگاه در صحنه‌های تالار و ماشین عروس شبیه‌سازی کنید.
            </p>
          </div>

          {activeResult && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onSendToStudio(activeResult.dataUrl, activeResult.sceneLabel)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ادامه در استودیو</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(
                    activeResult.dataUrl,
                    `tavana-wedding-${sceneId}.png`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>دانلود PNG</span>
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
          {isGenerating ? (
            <div className="flex aspect-[4/5] max-h-[620px] w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#F4F4F5] px-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#B83254]" />
              <p className="text-sm font-medium text-[#111113]">
                در حال طراحی لباس و چیدمان صحنه عروسی...
              </p>
              <p className="text-xs text-[#52525B]">
                ممکن است چند ثانیه زمان ببرد.
              </p>
            </div>
          ) : activeResult ? (
            <div className="flex flex-col items-center">
              <img
                src={activeResult.dataUrl}
                alt={activeResult.sceneLabel}
                className="max-h-[640px] w-auto max-w-full rounded-lg object-contain"
              />
              <p className="mt-3 text-xs text-[#52525B]">
                {activeResult.sceneLabel}
              </p>
            </div>
          ) : (
            <div className="flex aspect-[4/5] max-h-[580px] w-full flex-col items-center justify-center rounded-lg bg-[#FAFAFB] px-8 text-center border border-dashed border-[#D4D4D8]">
              <p className="text-base font-medium text-[#111113]">
                پیش‌نمایش صحنه عروس و داماد
              </p>
              <p className="mt-2 max-w-sm text-sm text-[#52525B] leading-relaxed">
                عکس عروس (و به‌صورت اختیاری داماد) را در ستون کنار بارگذاری کنید، مدل لباس و موقعیت تالار یا ماشین عروس را انتخاب کرده و دکمه ساخت تصویر را بزنید.
              </p>
            </div>
          )}

          {/* Session Results Strip */}
          {results.length > 0 && (
            <div className="mt-4 border-t border-[#F4F4F5] pt-4">
              <p className="mb-2 text-xs font-medium text-[#52525B]">
                خروجی‌های این نشست
              </p>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {results.map((item) => {
                  const selected = activeResult?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedResultId(item.id)}
                      className={`shrink-0 overflow-hidden rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? "border-[#B83254] ring-1 ring-[#B83254]"
                          : "border-[#E4E4E7] hover:border-[#A1A1AA]"
                      }`}
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.sceneLabel}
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
      <aside className="lg:col-span-5 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6 space-y-5">
        {error && (
          <div className="rounded-lg border border-[#B83254]/25 bg-[#B83254]/5 px-3.5 py-2.5 text-xs text-[#9E2746] leading-relaxed">
            {error}
          </div>
        )}

        {/* Bride & Groom Uploads */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#111113]">
              تصاویر عروس و داماد
            </span>
            {!bride && (
              <button
                type="button"
                onClick={() => void handleUseSampleBride()}
                className="text-[#B83254] hover:underline cursor-pointer"
              >
                استفاده از نمونه عروس
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Bride */}
            <div>
              <input
                ref={brideInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUpload(f, "bride");
                  e.target.value = "";
                }}
                className="hidden"
              />
              {bride ? (
                <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7]">
                  <img
                    src={bride.previewUrl}
                    alt="عکس عروس"
                    className="h-36 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setBride(null)}
                    aria-label="حذف عکس عروس"
                    className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-[#B83254] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <span className="block bg-white px-2.5 py-1.5 text-xs font-medium text-[#111113]">
                    عکس عروس
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => brideInputRef.current?.click()}
                  className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#D4D4D8] bg-[#FAFAFB] text-xs text-[#52525B] hover:border-[#111113] hover:text-[#111113] transition-colors cursor-pointer"
                >
                  <Upload className="h-5 w-5" />
                  <span className="font-medium">عکس عروس</span>
                  <span className="text-[11px] text-[#71717A]">ضروری</span>
                </button>
              )}
            </div>

            {/* Groom */}
            <div>
              <input
                ref={groomInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUpload(f, "groom");
                  e.target.value = "";
                }}
                className="hidden"
              />
              {groom ? (
                <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7]">
                  <img
                    src={groom.previewUrl}
                    alt="عکس داماد"
                    className="h-36 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setGroom(null)}
                    aria-label="حذف عکس داماد"
                    className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-[#B83254] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <span className="block bg-white px-2.5 py-1.5 text-xs font-medium text-[#111113]">
                    عکس داماد
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => groomInputRef.current?.click()}
                  className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#D4D4D8] bg-[#FAFAFB] text-xs text-[#52525B] hover:border-[#111113] hover:text-[#111113] transition-colors cursor-pointer"
                >
                  <Upload className="h-5 w-5" />
                  <span className="font-medium">عکس داماد</span>
                  <span className="text-[11px] text-[#71717A]">اختیاری</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scene Selection */}
        <div className="border-t border-[#E4E4E7] pt-4">
          <span className="block text-xs font-semibold text-[#111113] mb-2.5">
            انتخاب موقعیت و صحنه
          </span>
          <div className="space-y-2">
            {SCENES.map((sc) => {
              const active = sceneId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSceneId(sc.id)}
                  className={`w-full rounded-lg border px-3.5 py-2.5 text-right transition-colors cursor-pointer ${
                    active
                      ? "border-[#111113] bg-[#111113] text-white"
                      : "border-[#E4E4E7] bg-white text-[#111113] hover:border-[#A1A1AA]"
                  }`}
                >
                  <div className="text-xs font-semibold">{sc.title}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      active ? "text-white/75" : "text-[#52525B]"
                    }`}
                  >
                    {sc.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Gown & Suit Selection */}
        <div className="border-t border-[#E4E4E7] pt-4 space-y-3.5">
          <div>
            <span className="block text-xs font-medium text-[#52525B] mb-2">
              مدل لباس عروس
            </span>
            <div className="grid grid-cols-2 gap-2">
              {GOWN_STYLES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGownStyle(g.id)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    gownStyle === g.id
                      ? "border-[#B83254] bg-[#B83254]/8 text-[#B83254]"
                      : "border-[#E4E4E7] text-[#52525B] hover:text-[#111113]"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#52525B] mb-2">
              مدل لباس داماد
            </span>
            <div className="grid grid-cols-3 gap-2">
              {SUIT_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSuitStyle(s.id)}
                  className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                    suitStyle === s.id
                      ? "border-[#111113] bg-[#111113] text-white"
                      : "border-[#E4E4E7] text-[#52525B] hover:text-[#111113]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#52525B]">
              نسبت تصویر خروجی
            </span>
            <div className="inline-flex rounded-lg bg-[#EAEAEF] p-0.5">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setAspectRatio(r.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    aspectRatio === r.id
                      ? "bg-white text-[#111113] shadow-sm"
                      : "text-[#52525B]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52525B] mb-1">
              توضیح دلخواه (اختیاری)
            </label>
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="مثلاً: دسته گل رز سفید، نور گرم طلایی"
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-xs text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#111113] focus:outline-none"
            />
          </div>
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
          {isGenerating ? "در حال ساخت تصویر..." : "ساخت صحنه عروس و داماد"}
        </button>
      </aside>
    </div>
  );
};
