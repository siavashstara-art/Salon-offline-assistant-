import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { BeautyParams } from "../lib/beautyProfile";
import {
  PARAM_DEFINITIONS,
  formatSignedValue,
  toPersianDigits,
} from "../lib/presets";

interface SaveProfileModalProps {
  isOpen: boolean;
  initialName: string;
  existingNames: string[];
  params: BeautyParams;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}

const BG_MODE_LABELS: Record<BeautyParams["bgMode"], string> = {
  none: "بدون تغییر",
  blur: "محو و بوکه",
  pixelate: "پیکسلی (مات)",
  replace: "جایگزینی پس‌زمینه",
};

export const SaveProfileModal: React.FC<SaveProfileModalProps> = ({
  isOpen,
  initialName,
  existingNames,
  params,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialName);
    setError(null);
    setSaving(false);
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [isOpen, initialName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmed = name.trim();
  const isOverwrite = trimmed.length > 0 && existingNames.includes(trimmed);
  const activeParams = PARAM_DEFINITIONS.filter((p) => params[p.key] !== 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) {
      setError("لطفاً یک نام برای پروفایل وارد کنید.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره پروفایل انجام نشد.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-profile-title"
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#E4E4E7] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4E4E7]">
          <div>
            <h2
              id="save-profile-title"
              className="text-lg font-semibold text-[#111113]"
            >
              ذخیره پروفایل زیبایی
            </h2>
            <p className="mt-1 text-xs text-[#52525B]">
              ذخیره محلی در مرورگر (IndexedDB) بدون ارسال به سرور
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="profile-name-input"
              className="block text-sm font-medium text-[#111113] mb-2"
            >
              نام پروفایل
            </label>
            <input
              ref={inputRef}
              id="profile-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="مثلاً: مشاوره بینی کلینیک"
              className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3.5 py-2.5 text-sm text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#111113] focus:outline-none focus:ring-2 focus:ring-[#111113]/10 transition-colors"
            />
            {isOverwrite && (
              <p className="mt-2 text-xs text-[#B83254]">
                پروفایلی با این نام وجود دارد و با ذخیره جدید جایگزین خواهد شد.
              </p>
            )}
            {error && <p className="mt-2 text-xs text-[#B83254]">{error}</p>}
          </div>

          <div className="border-t border-[#E4E4E7] pt-4">
            <div className="flex items-center justify-between text-xs text-[#52525B] mb-2.5">
              <span>خلاصه تنظیمات فعال</span>
              <span className="tabular-nums">
                {toPersianDigits(
                  activeParams.length + (params.bgMode !== "none" ? 1 : 0)
                )}{" "}
                مورد
              </span>
            </div>
            {activeParams.length === 0 && params.bgMode === "none" ? (
              <p className="text-xs text-[#71717A]">
                تمام پارامترها روی صفر هستند (تصویر خام).
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 max-h-44 overflow-y-auto">
                {params.bgMode !== "none" && (
                  <div className="flex items-center justify-between border-b border-[#F4F4F5] py-1 text-xs col-span-2">
                    <span className="text-[#52525B]">پس‌زمینه</span>
                    <span className="font-medium text-[#111113]">
                      {BG_MODE_LABELS[params.bgMode]}
                    </span>
                  </div>
                )}
                {activeParams.map((p) => (
                  <div
                    key={p.key}
                    className="flex items-center justify-between border-b border-[#F4F4F5] py-1 text-xs"
                  >
                    <span className="text-[#52525B] truncate">{p.label}</span>
                    <span
                      dir="ltr"
                      className="font-mono tabular-nums text-[#111113] shrink-0 mr-2"
                    >
                      {p.min < 0
                        ? formatSignedValue(params[p.key])
                        : String(params[p.key])}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#B83254] px-5 py-2 text-sm font-medium text-white hover:bg-[#9E2746] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving
                ? "در حال ذخیره..."
                : isOverwrite
                ? "جایگزینی پروفایل"
                : "ذخیره پروفایل"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
