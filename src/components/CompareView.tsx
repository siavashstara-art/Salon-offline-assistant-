import React, { useMemo, useState } from "react";
import { BeautyParams, DEFAULT_PARAMS, StoredBeautyProfile } from "../lib/beautyProfile";
import { PARAM_DEFINITIONS, formatSignedValue, toPersianDigits } from "../lib/presets";
import { ProfileThumbnail } from "./ProfileThumbnail";

interface CompareViewProps {
  profiles: StoredBeautyProfile[];
  currentParams: BeautyParams;
  sourceImage: HTMLImageElement | null;
  onApply: (params: BeautyParams, name: string | null) => void;
}

interface SlotItem {
  id: string;
  label: string;
  params: BeautyParams;
  profileName: string | null;
}

export const CompareView: React.FC<CompareViewProps> = ({
  profiles,
  currentParams,
  sourceImage,
  onApply,
}) => {
  const [selectedNames, setSelectedNames] = useState<string[]>(() =>
    profiles.slice(0, 3).map((p) => p.name)
  );

  const slots = useMemo<SlotItem[]>(() => {
    const items: SlotItem[] = [
      {
        id: "__original",
        label: "تصویر اصلی",
        params: DEFAULT_PARAMS,
        profileName: null,
      },
    ];
    for (const name of selectedNames) {
      const found = profiles.find((p) => p.name === name);
      if (found) {
        items.push({
          id: found.name,
          label: found.name,
          params: found.params,
          profileName: found.name,
        });
      }
    }
    if (items.length < 4) {
      items.push({
        id: "__draft",
        label: "تنظیم فعلی استودیو",
        params: currentParams,
        profileName: null,
      });
    }
    return items.slice(0, 4);
  }, [profiles, selectedNames, currentParams]);

  const toggleProfile = (name: string) => {
    setSelectedNames((prev) => {
      if (prev.includes(name)) return prev.filter((n) => n !== name);
      if (prev.length >= 3) return [...prev.slice(1), name];
      return [...prev, name];
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
            مقایسه کنار هم
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            تا {toPersianDigits(3)} پروفایل را در کنار تصویر اصلی بررسی کنید
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profiles.map((p) => {
            const active = selectedNames.includes(p.name);
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => toggleProfile(p.name)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#A1A1AA] hover:text-[#111113]"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual Matrix */}
      <div
        className={`grid gap-5 ${
          slots.length >= 4
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            : slots.length === 3
            ? "grid-cols-1 md:grid-cols-3"
            : "grid-cols-1 md:grid-cols-2"
        }`}
      >
        {slots.map((slot) => (
          <div
            key={slot.id}
            className="flex flex-col overflow-hidden rounded-xl border border-[#E4E4E7] bg-white p-3"
          >
            <ProfileThumbnail
              sourceImage={sourceImage}
              params={slot.params}
              alt={slot.label}
              className="aspect-[3/4] w-full rounded-lg"
            />
            <div className="mt-3 flex items-center justify-between gap-2 px-1">
              <span className="text-sm font-medium text-[#111113] truncate">
                {slot.label}
              </span>
              {slot.id !== "__original" && (
                <button
                  type="button"
                  onClick={() => onApply(slot.params, slot.profileName)}
                  className="text-xs font-medium text-[#B83254] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  اعمال
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Parameter Comparison Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
        <table className="w-full min-w-[540px] text-right text-sm">
          <thead>
            <tr className="border-b border-[#E4E4E7] text-xs font-medium text-[#52525B]">
              <th className="py-3.5 px-5 font-medium">پارامتر</th>
              {slots.map((slot) => (
                <th key={slot.id} className="py-3.5 px-4 font-medium">
                  {slot.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F4F4F5]">
            {PARAM_DEFINITIONS.map((def) => {
              const values = slots.map((s) => s.params[def.key]);
              const hasDiff = new Set(values).size > 1;
              return (
                <tr key={def.key} className="hover:bg-[#FAFAFB] transition-colors">
                  <td className="py-3 px-5 text-[13px] text-[#111113]">
                    {def.label}
                  </td>
                  {slots.map((slot) => {
                    const v = slot.params[def.key];
                    const display =
                      def.min < 0 ? formatSignedValue(v) : String(v);
                    return (
                      <td
                        key={slot.id}
                        dir="ltr"
                        className={`py-3 px-4 text-right font-mono text-[13px] tabular-nums ${
                          hasDiff && v !== 0
                            ? "text-[#111113] font-medium"
                            : "text-[#71717A]"
                        }`}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
