import React, { useEffect, useState } from "react";
import { Check, Coins, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { toPersianDigits } from "../lib/presets";

export interface WalletTx {
  id: string;
  label: string;
  delta: number;
  at: number;
}

type BillingCycle = "monthly" | "semiannual" | "annual";

interface WalletModalProps {
  isOpen: boolean;
  credits: number | null;
  dailyUsed?: number;
  dailyCap?: number;
  loading?: boolean;
  error?: string | null;
  isSignedIn?: boolean;
  onRefreshCredits?: () => void;
  onRequireAuth?: () => void;
  transactions: WalletTx[];
  onClose: () => void;
  onRequestPlan: (planName: string, priceLabel: string) => void;
}

function formatPrice(
  monthlyToman: number,
  monthlyUsd: number,
  cycle: BillingCycle,
  locale: "fa" | "ar" | "en"
): { price: string; period: string; note?: string } {
  const mult = cycle === "monthly" ? 1 : cycle === "semiannual" ? 6 : 12;
  const discount = cycle === "monthly" ? 1 : cycle === "semiannual" ? 0.85 : 0.7;

  const totalToman = Math.round((monthlyToman * mult * discount) / 10000) * 10000;
  const totalUsd = Math.round(monthlyUsd * mult * discount);

  const period =
    cycle === "monthly"
      ? locale === "en"
        ? "/ month"
        : locale === "ar"
        ? "/ شهرياً"
        : "/ ماهانه"
      : cycle === "semiannual"
      ? locale === "en"
        ? "/ 6 months"
        : locale === "ar"
        ? "/ ٦ أشهر"
        : "/ ۶ ماهه"
      : locale === "en"
      ? "/ year"
      : locale === "ar"
      ? "/ سنوياً"
      : "/ سالانه";

  const note =
    cycle === "semiannual"
      ? locale === "en"
        ? "15% savings"
        : locale === "ar"
        ? "وفر ١٥٪"
        : "۱۵٪ تخفیف"
      : cycle === "annual"
      ? locale === "en"
        ? "30% savings"
        : locale === "ar"
        ? "وفر ٣٠٪"
        : "۳۰٪ تخفیف"
      : undefined;

  if (locale === "en") {
    return { price: `$${totalUsd.toLocaleString("en-US")}`, period, note };
  }
  if (locale === "ar") {
    return { price: `$${totalUsd.toLocaleString("en-US")}`, period, note };
  }
  return {
    price: `${toPersianDigits(totalToman.toLocaleString("en-US"))} تومان`,
    period,
    note,
  };
}

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  credits,
  dailyUsed = 0,
  dailyCap = 30,
  loading = false,
  error = null,
  isSignedIn = false,
  onRefreshCredits,
  onRequireAuth,
  transactions,
  onClose,
  onRequestPlan,
}) => {
  const { locale } = useI18n();
  const [cycle, setCycle] = useState<BillingCycle>("monthly");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const proPrice = formatPrice(490000, 19, cycle, locale);
  const clinicPrice = formatPrice(1490000, 49, cycle, locale);

  const plans = [
    {
      id: "free",
      name:
        locale === "en"
          ? "Starter Free"
          : locale === "ar"
          ? "الباقة المجانية"
          : "پایه رایگان",
      price: locale === "en" || locale === "ar" ? "$0" : "۰ تومان",
      period:
        locale === "en"
          ? "/ forever"
          : locale === "ar"
          ? "/ دائماً"
          : "/ همیشگی",
      note: undefined,
      features:
        locale === "en"
          ? [
              "Unlimited local retouch, clinic warp & overlays",
              "Unlimited live face blur & pixelate privacy",
              "Unlimited 9:16 story poster PNG exports",
              "10 starter server AI credits (30/day cap)",
            ]
          : locale === "ar"
          ? [
              "تجميل، نحت الوجه، العدسات والإكسسوارات بلا حدود",
              "تمويه وتغطية الوجه بالبكسل بلا حدود",
              "تصميم وتصدير ستوري ٩:١٦ بلا حدود",
              "١٠ أرصدة ابتدائية للذكاء الاصطناعي من الخادم",
            ]
          : [
              "روتوش، اسکلپت کلینیک، لنز و اکسسوری نامحدود",
              "محو و پیکسلی کردن زنده صورت نامحدود",
              "خروجی نامحدود پوستر استوری ۹:۱۶",
              "۱۰ اعتبار اولیه هوش مصنوعی در سرور (سقف روزانه ۳۰)",
            ],
      current: true,
    },
    {
      id: "pro",
      name:
        locale === "en"
          ? "Salon & Boutique Pro"
          : locale === "ar"
          ? "باقة الصالون والبوتيك"
          : "حرفه‌ای آرایشگاه و مزون",
      price: proPrice.price,
      period: proPrice.period,
      note: proPrice.note,
      features:
        locale === "en"
          ? [
              "200 AI hair, color, makeup & bridal credits / mo",
              "Custom salon/boutique brand header",
              "Cloud profile sync across devices",
              "Full-resolution downloads",
            ]
          : locale === "ar"
          ? [
              "٢٠٠ رصيد ذكاء اصطناعي شهرياً",
              "تخصيص اسم وشعار الصالون أو البوتيك",
              "مزامنة سحابية للملفات عبر الأجهزة",
              "تحميل بأعلى دقة",
            ]
          : [
              "۲۰۰ اعتبار هوش مصنوعی ماهانه",
              "شخصی‌سازی نام و قالب اختصاصی برند",
              "همگام‌سازی ابری پروفایل‌ها",
              "خروجی تمام‌کیفیت بدون افت",
            ],
      highlight: true,
    },
    {
      id: "clinic",
      name:
        locale === "en"
          ? "Clinic & Bridal VIP"
          : locale === "ar"
          ? "باقة العيادة و VIP"
          : "کلینیک و VIP",
      price: clinicPrice.price,
      period: clinicPrice.period,
      note: clinicPrice.note,
      features:
        locale === "en"
          ? [
              "1,000 AI generation credits / mo",
              "Priority bridal & salon rendering",
              "Multi-stylist consultation presets",
              "Dedicated onboarding support",
            ]
          : locale === "ar"
          ? [
              "١٠٠٠ رصيد ذكاء اصطناعي شهرياً",
              "أولوية في إنشاء صور العرائس والصالون",
              "قوالب استشارة متعددة للعيادة",
              "دعم مخصص للإعداد",
            ]
          : [
              "۱٬۰۰۰ اعتبار هوش مصنوعی ماهانه",
              "اولویت پردازش صحنه عروس و اتاق پرو",
              "پروفایل‌های مشاوره اختصاصی کلینیک",
              "پشتیبانی و راه‌اندازی اختصاصی",
            ],
    },
  ];

  const creditText =
    credits === null
      ? "—"
      : locale === "en"
      ? String(credits)
      : toPersianDigits(credits);
  const dailyText =
    locale === "en"
      ? `${dailyUsed} / ${dailyCap}`
      : `${toPersianDigits(dailyUsed)} / ${toPersianDigits(dailyCap)}`;

  const cycleLabel: Record<BillingCycle, string> = {
    monthly: locale === "en" ? "Monthly" : locale === "ar" ? "شهري" : "ماهانه",
    semiannual:
      locale === "en"
        ? "6 Months (-15%)"
        : locale === "ar"
        ? "٦ أشهر (-١٥٪)"
        : "۶ ماهه (۱۵٪-)",
    annual:
      locale === "en"
        ? "Annual (-30%)"
        : locale === "ar"
        ? "سنوي (-٣٠٪)"
        : "سالانه (۳۰٪-)",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#382B20] bg-[#16120F] p-6 text-[#F5EFE6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#382B20] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#EAD9B7]">
              {locale === "en"
                ? "Wallet & Pricing Plans"
                : locale === "ar"
                ? "المحفظة وباقات الاشتراك"
                : "کیف پول اعتبار و پلن‌های اشتراک"}
            </h2>
            <p className="mt-1 text-xs text-[#C9BBA6]">
              {locale === "en"
                ? "All local studio tools are 100% free. Credits apply only to server AI hair, makeup, and bridal renders."
                : locale === "ar"
                ? "جميع أدوات الاستوديو المحلية مجانية بالكامل. يُستخدم الرصيد لعمليات الذكاء الاصطناعي فقط."
                : "تمام ابزارهای محلی (روتوش، اسکلپت، لنز، اکسسوری، پیکسل صورت و پوستر) رایگان و نامحدود هستند."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#C9BBA6] hover:bg-[#241C16] hover:text-[#F5EFE6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Balance Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#382B20] bg-[#1D1611] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D4AF37]/15 text-[#D4AF37]">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-xs text-[#C9BBA6]">
                {locale === "en"
                  ? "Server AI Credit Balance"
                  : locale === "ar"
                  ? "رصيد الذكاء الاصطناعي من الخادم"
                  : "موجودی اعتبار سرور هوش مصنوعی"}
              </span>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#EAD9B7]">
                  {loading ? "..." : creditText}
                </span>
                {isSignedIn && credits !== null && (
                  <span className="text-[11px] text-[#9C8E79]">
                    {locale === "en"
                      ? `Today: ${dailyText}`
                      : locale === "ar"
                      ? `اليوم: ${dailyText}`
                      : `مصرف امروز: ${dailyText}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireAuth?.();
                }}
                className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1.5 text-[11px] font-medium text-[#EAD9B7] hover:bg-[#D4AF37] hover:text-[#0B0A09] transition-colors cursor-pointer"
              >
                {locale === "en"
                  ? "Sign in to load server balance"
                  : locale === "ar"
                  ? "سجّل الدخول لعرض الرصيد"
                  : "ورود برای نمایش موجودی سرور"}
              </button>
            ) : (
              onRefreshCredits && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={onRefreshCredits}
                  className="rounded-lg border border-[#544030] bg-[#241C16] px-3 py-1.5 text-[11px] font-medium text-[#EAD9B7] hover:border-[#D4AF37] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading
                    ? locale === "en"
                      ? "Syncing..."
                      : "در حال دریافت..."
                    : locale === "en"
                    ? "Refresh Balance"
                    : locale === "ar"
                    ? "تحديث الرصيد"
                    : "بروزرسانی از سرور"}
                </button>
              )
            )}
            <span className="text-[11px] text-[#9C8E79] text-end">
              {error
                ? error
                : locale === "en"
                ? "1 credit per AI render · Auto-refund on error · No payment gateway connected"
                : locale === "ar"
                ? "رصيد واحد لكل صورة · استرجاع تلقائي عند الخطأ · بوابة الدفع غير مربوطة"
                : "هر ساخت تصویر = ۱ اعتبار · برگشت خودکار در صورت خطا · بدون درگاه پرداخت بانکی"}
            </span>
          </div>
        </div>

        {/* Billing Cycle Switch */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#C9BBA6]">
            {locale === "en"
              ? "Billing period"
              : locale === "ar"
              ? "دورة الفوترة"
              : "دوره پرداخت اشتراک:"}
          </span>
          <div className="inline-flex items-center gap-1 rounded-lg border border-[#382B20] bg-[#0F0C0A] p-1">
            {(["monthly", "semiannual", "annual"] as BillingCycle[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  cycle === c
                    ? "bg-[#D4AF37] text-[#0B0A09]"
                    : "text-[#C9BBA6] hover:text-[#F5EFE6]"
                }`}
              >
                {cycleLabel[c]}
              </button>
            ))}
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`flex flex-col rounded-xl border p-5 ${
                plan.highlight
                  ? "border-[#D4AF37] bg-[#211912]"
                  : "border-[#382B20] bg-[#1A1410]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#EAD9B7]">
                  {plan.name}
                </h3>
                {plan.note && (
                  <span className="text-[11px] font-medium text-[#E5C55C]">
                    {plan.note}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                <span className="text-xl font-bold text-[#F5EFE6] tabular-nums">
                  {plan.price}
                </span>
                <span className="text-xs text-[#9C8E79]">{plan.period}</span>
              </div>

              <ul className="mt-4 flex-1 space-y-2.5 border-t border-[#382B20] pt-4 text-xs text-[#C9BBA6]">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={plan.current}
                onClick={() => onRequestPlan(`${plan.name} (${cycleLabel[cycle]})`, plan.price)}
                className={`mt-5 w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                  plan.highlight
                    ? "bg-[#D4AF37] text-[#0B0A09] hover:bg-[#E5C55C]"
                    : "border border-[#544030] bg-[#241C16] text-[#F5EFE6] hover:border-[#D4AF37]"
                }`}
              >
                {plan.current
                  ? locale === "en"
                    ? "Active Plan"
                    : locale === "ar"
                    ? "الباقة الحالية"
                    : "پلن فعال فعلی"
                  : locale === "en"
                  ? "Save Order Request"
                  : locale === "ar"
                  ? "تسجيل طلب الباقة"
                  : "ثبت درخواست پلن"}
              </button>
            </div>
          ))}
        </div>

        {/* Custom White-Label / Dedicated Setup Band */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#544030] bg-[#1A130F] px-5 py-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#EAD9B7]">
              {locale === "en"
                ? "Custom White-Label Edition (Dedicated Brand & APK)"
                : locale === "ar"
                ? "النسخة المخصصة باسم علامتك التجارية (White-Label)"
                : "نسخه اختصاصی و شخصی‌سازی‌شده (White-Label با نام برند شما)"}
            </h3>
            <p className="text-xs text-[#C9BBA6]">
              {locale === "en"
                ? "Own logo, domain, signed Android APK/AAB, dedicated payment gateway & custom presets."
                : locale === "ar"
                ? "شعارك ونطاقك الخاص، تطبيق Android موقّع، وربط بوابة دفع خاصة بك."
                : "لوگو و دامنه اختصاصی، خروجی امضاشده اندروید (APK/AAB)، درگاه پرداخت مستقیم و قالب‌های اختصاصی سالن یا کلینیک."}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-left">
              <span className="block text-sm font-bold text-[#F5EFE6] tabular-nums">
                {locale === "en" || locale === "ar"
                  ? "$1,200 – $2,500"
                  : "۴۵ تا ۹۰ میلیون تومان"}
              </span>
              <span className="block text-[11px] text-[#9C8E79]">
                {locale === "en"
                  ? "one-time setup"
                  : locale === "ar"
                  ? "إعداد لمرة واحدة"
                  : "راه‌اندازی یک‌باره (قراردادی)"}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequestPlan(
                  locale === "en"
                    ? "Custom White-Label Edition"
                    : "نسخه اختصاصی White-Label",
                  locale === "en" ? "$1,200 - $2,500" : "۴۵ تا ۹۰ میلیون تومان"
                )
              }
              className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-4 py-2 text-xs font-semibold text-[#EAD9B7] hover:bg-[#D4AF37] hover:text-[#0B0A09] transition-colors whitespace-nowrap cursor-pointer"
            >
              {locale === "en"
                ? "Request Quote"
                : locale === "ar"
                ? "طلب عرض سعر"
                : "ثبت درخواست مشاوره"}
            </button>
          </div>
        </div>

        {/* Recent Transactions */}
        {transactions.length > 0 && (
          <div className="mt-6 border-t border-[#382B20] pt-4">
            <h4 className="text-xs font-semibold text-[#C9BBA6] mb-2.5">
              {locale === "en"
                ? "Recent Wallet Activity"
                : locale === "ar"
                ? "آخر عمليات المحفظة"
                : "تاریخچه مصرف و درخواست‌ها"}
            </h4>
            <div className="divide-y divide-[#2B2119] max-h-40 overflow-y-auto">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <span className="text-[#F5EFE6]">{tx.label}</span>
                  <span
                    dir="ltr"
                    className={`font-mono tabular-nums ${
                      tx.delta < 0 ? "text-[#E5C55C]" : "text-[#C9BBA6]"
                    }`}
                  >
                    {tx.delta === 0
                      ? locale === "en"
                        ? "Request"
                        : "درخواست"
                      : tx.delta > 0
                      ? `+${tx.delta}`
                      : tx.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
