import React from "react";
import { ShieldCheck, LogIn } from "lucide-react";

interface ConsentGateProps {
  confirmed: boolean;
  onChange: (checked: boolean) => void;
  isSignedIn: boolean;
  onRequireAuth?: () => void;
}

export const ConsentGate: React.FC<ConsentGateProps> = ({
  confirmed,
  onChange,
  isSignedIn,
  onRequireAuth,
}) => {
  return (
    <div className="space-y-2.5 rounded-lg border border-[#382B20] bg-[#120E0B] p-3">
      <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-[#C9BBA6] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#D4AF37] cursor-pointer"
        />
        <span className="flex items-start gap-1.5">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
          <span>
            تأیید می‌کنم همه افراد حاضر در این عکس{" "}
            <strong className="font-semibold text-[#EAD9B7]">۱۸ سال یا بیشتر</strong>{" "}
            دارند و با ارسال تصویر به سرور هوش مصنوعی موافق‌اند.
          </span>
        </span>
      </label>

      {!isSignedIn && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B2119] pt-2 text-[11px] text-[#E5C55C]">
          <span>برای استفاده از هوش مصنوعی، ورود به حساب الزامی است.</span>
          {onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-2.5 py-1 text-[11px] font-medium text-[#EAD9B7] hover:bg-[#D4AF37] hover:text-[#0B0A09] transition-colors cursor-pointer"
            >
              <LogIn className="h-3 w-3" />
              <span>ورود</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
