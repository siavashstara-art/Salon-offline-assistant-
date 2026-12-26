import React, { useEffect, useRef, useState } from "react";
import { LogOut, Phone, X } from "lucide-react";
import { ConfirmationResult, RecaptchaVerifier, User } from "firebase/auth";
import {
  confirmIranPhoneOtp,
  createRecaptcha,
  normalizeIranPhone,
  sendIranPhoneOtp,
  signInWithGoogle,
  signOutUser,
} from "../lib/firebase";
import { useI18n } from "../lib/i18n";

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function mapAuthError(err: unknown, locale: "fa" | "ar" | "en"): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("popup-closed-by-user")) {
    return locale === "en"
      ? "Sign-in window was closed."
      : locale === "ar"
      ? "تم إغلاق نافذة تسجيل الدخول."
      : "پنجره ورود بسته شد.";
  }
  if (msg.includes("operation-not-allowed")) {
    return locale === "en"
      ? "Phone Sign-In is not enabled yet in Firebase Console (Authentication → Sign-in method → Phone). Please use Google Sign-In for now."
      : locale === "ar"
      ? "تسجيل الدخول برقم الهاتف غير مفعّل بعد في لوحة Firebase (Authentication → Sign-in method → Phone)."
      : "ورود با پیامک هنوز در کنسول Firebase فعال نشده است (مسیر: Authentication ← Sign-in method ← Phone). فعلاً می‌توانید با جیمیل وارد شوید.";
  }
  if (msg.includes("invalid-phone-number")) {
    return locale === "en"
      ? "Please enter a valid Iranian mobile number (e.g. 09123456789)."
      : locale === "ar"
      ? "يرجى إدخال رقم جوال إيراني صحيح (مثل 09123456789)."
      : "شماره موبایل ایران معتبر نیست (مثلاً 09123456789).";
  }
  if (msg.includes("invalid-verification-code")) {
    return locale === "en"
      ? "Invalid verification code."
      : locale === "ar"
      ? "رمز التحقق غير صحيح."
      : "کد تأیید واردشده نادرست است.";
  }
  if (msg.includes("too-many-requests")) {
    return locale === "en"
      ? "Too many attempts. Please try again later."
      : locale === "ar"
      ? "محاولات كثيرة. حاول لاحقًا."
      : "تعداد درخواست‌ها زیاد است. لطفاً کمی بعد تلاش کنید.";
  }
  return locale === "en"
    ? "Sign-in failed. Please try again."
    : locale === "ar"
    ? "تعذر تسجيل الدخول. حاول مرة أخرى."
    : "ورود انجام نشد. لطفاً دوباره تلاش کنید.";
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  user,
  onClose,
  onSuccess,
}) => {
  const { locale } = useI18n();
  const [phoneInput, setPhoneInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setOtpInput("");
      setConfirmation(null);
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const title =
    locale === "en"
      ? user
        ? "Account & Cloud Sync"
        : "Sign In to Tavana"
      : locale === "ar"
      ? user
        ? "الحساب والمزامنة السحابية"
        : "تسجيل الدخول إلى توانا"
      : user
      ? "حساب کاربری و همگام‌سازی"
      : "ورود / ثبت‌نام در توانا";

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      onSuccess(
        locale === "en"
          ? "Signed in with Google. Profiles are now synced."
          : locale === "ar"
          ? "تم تسجيل الدخول بحساب Google ومزامنة الملفات."
          : "ورود با جیمیل انجام شد و پروفایل‌ها همگام شدند."
      );
      onClose();
    } catch (err) {
      setError(mapAuthError(err, locale));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeIranPhone(phoneInput);
    if (!normalized) {
      setError(
        locale === "en"
          ? "Enter a valid Iranian mobile number (09xxxxxxxxx)."
          : locale === "ar"
          ? "أدخل رقم جوال إيراني صحيح (09xxxxxxxxx)."
          : "لطفاً شماره موبایل معتبر ایران وارد کنید (09xxxxxxxxx)."
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = createRecaptcha("tavana-recaptcha-container");
      }
      const conf = await sendIranPhoneOtp(normalized, recaptchaRef.current);
      setConfirmation(conf);
    } catch (err) {
      setError(mapAuthError(err, locale));
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation || otpInput.trim().length < 4) return;
    setLoading(true);
    setError(null);
    try {
      await confirmIranPhoneOtp(confirmation, otpInput);
      onSuccess(
        locale === "en"
          ? "Phone verified and signed in."
          : locale === "ar"
          ? "تم التحقق من رقم الهاتف وتسجيل الدخول."
          : "شماره موبایل تأیید شد و وارد حساب شدید."
      );
      onClose();
    } catch (err) {
      setError(mapAuthError(err, locale));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await signOutUser();
      onSuccess(
        locale === "en"
          ? "Signed out."
          : locale === "ar"
          ? "تم تسجيل الخروج."
          : "از حساب خارج شدید."
      );
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#382B20] bg-[#16120F] p-6 text-[#F5EFE6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#382B20] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#EAD9B7]">{title}</h2>
            <p className="mt-1 text-xs text-[#C9BBA6]">
              {locale === "en"
                ? "Sync beauty profiles securely across devices."
                : locale === "ar"
                ? "مزامنة ملفات الجمال بأمان عبر أجهزتك."
                : "ذخیره و همگام‌سازی امن پروفایل‌ها با جیمیل یا شماره ایران (+98)"}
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

        {user ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-[#382B20] bg-[#1E1712] p-4 space-y-1">
              <p className="text-sm font-semibold text-[#F5EFE6]">
                {user.displayName || user.phoneNumber || user.email}
              </p>
              {user.email && (
                <p className="text-xs text-[#C9BBA6]" dir="ltr">
                  {user.email}
                </p>
              )}
              {user.phoneNumber && (
                <p className="text-xs text-[#E5C55C] font-mono" dir="ltr">
                  {user.phoneNumber}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#544030] bg-[#241C16] px-4 py-2.5 text-sm font-medium text-[#F5EFE6] hover:border-[#D4AF37] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>
                {locale === "en"
                  ? "Sign Out"
                  : locale === "ar"
                  ? "تسجيل الخروج"
                  : "خروج از حساب"}
              </span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {error && (
              <div className="rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#EAD9B7] leading-relaxed">
                {error}
              </div>
            )}

            {/* Google / Gmail Sign-In */}
            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={loading}
              className="w-full rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-semibold text-[#0B0A09] hover:bg-[#E5C55C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {locale === "en"
                ? "Continue with Google (Gmail)"
                : locale === "ar"
                ? "المتابعة بحساب جيميل (Google)"
                : "ورود یا ثبت‌نام با جیمیل (Google)"}
            </button>

            <div className="flex items-center gap-3 text-[11px] text-[#9C8E79]">
              <span className="h-[1px] flex-1 bg-[#382B20]" />
              <span>
                {locale === "en" ? "or" : locale === "ar" ? "أو" : "یا با شماره موبایل"}
              </span>
              <span className="h-[1px] flex-1 bg-[#382B20]" />
            </div>

            {/* Iranian Phone Number (+98) SMS Auth */}
            {!confirmation ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <label className="block text-xs font-medium text-[#C9BBA6]">
                  {locale === "en"
                    ? "Iranian Mobile Number (+98)"
                    : locale === "ar"
                    ? "رقم الجوال الإيراني (+98)"
                    : "شماره موبایل ایران (+98)"}
                </label>
                <div className="relative" dir="ltr">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9C8E79]" />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="09123456789"
                    className="w-full rounded-lg border border-[#382B20] bg-[#120E0B] py-2.5 pl-10 pr-3.5 text-sm font-mono text-[#F5EFE6] placeholder:text-[#786B59] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg border border-[#544030] bg-[#241C16] px-4 py-2.5 text-sm font-medium text-[#F5EFE6] hover:border-[#D4AF37] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {locale === "en"
                    ? "Send Verification Code"
                    : locale === "ar"
                    ? "إرسال رمز التحقق"
                    : "ارسال کد تأیید پیامکی"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <label className="block text-xs font-medium text-[#C9BBA6]">
                  {locale === "en"
                    ? "Enter 6-digit SMS Code"
                    : locale === "ar"
                    ? "أدخل رمز التحقق المكون من 6 أرقام"
                    : "کد ۶ رقمی پیامک‌شده را وارد کنید"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  dir="ltr"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-[#382B20] bg-[#120E0B] py-2.5 px-3.5 text-center font-mono text-base tracking-[0.35em] text-[#EAD9B7] focus:border-[#D4AF37] focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmation(null)}
                    className="rounded-lg border border-[#382B20] px-4 py-2.5 text-xs text-[#C9BBA6] hover:text-[#F5EFE6] cursor-pointer"
                  >
                    {locale === "en" ? "Back" : locale === "ar" ? "رجوع" : "تغییر شماره"}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B0A09] hover:bg-[#E5C55C] disabled:opacity-60 cursor-pointer"
                  >
                    {locale === "en"
                      ? "Verify & Sign In"
                      : locale === "ar"
                      ? "تأكيد ودخول"
                      : "تأیید و ورود"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div id="tavana-recaptcha-container" />
      </div>
    </div>
  );
};
