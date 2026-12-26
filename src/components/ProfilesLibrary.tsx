import React, { useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Search, Trash2, Upload } from "lucide-react";
import { BeautyParams, StoredBeautyProfile } from "../lib/beautyProfile";
import {
  countActiveParams,
  formatRelativeTimeFa,
  toPersianDigits,
} from "../lib/presets";
import { ProfileThumbnail } from "./ProfileThumbnail";

interface ProfilesLibraryProps {
  profiles: StoredBeautyProfile[];
  activeProfileName: string | null;
  sourceImage: HTMLImageElement | null;
  currentParams: BeautyParams;
  onLoad: (profile: StoredBeautyProfile) => void;
  onOverwrite: (name: string) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
  onImport: (file: File) => Promise<void>;
  onExportAll: () => void;
  onOpenSaveModal: () => void;
  onOpenCompare?: () => void;
}

export const ProfilesLibrary: React.FC<ProfilesLibraryProps> = ({
  profiles,
  activeProfileName,
  sourceImage,
  onLoad,
  onOverwrite,
  onDelete,
  onImport,
  onExportAll,
  onOpenSaveModal,
  onOpenCompare,
}) => {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "name">("recent");
  const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);
  const [copiedName, setCopiedName] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? profiles.filter((p) => p.name.toLowerCase().includes(q))
      : [...profiles];
    if (sortBy === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name, "fa"));
    } else {
      list.sort((a, b) => b.updated - a.updated);
    }
    return list;
  }, [profiles, query, sortBy]);

  const handleCopyJson = async (profile: StoredBeautyProfile) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(profile, null, 2));
      setCopiedName(profile.name);
      window.setTimeout(() => setCopiedName(null), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void onImport(file);
    }
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
            پروفایل‌های ذخیره‌شده
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            {toPersianDigits(profiles.length)} پروفایل محلی در حافظه مرورگر (IndexedDB)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>مقایسه پروفایل‌ها</span>
            </button>
          )}
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>ورودی JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportAll}
            disabled={profiles.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>پشتیبان JSON</span>
          </button>
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی نام پروفایل..."
            className="w-full rounded-lg border border-[#E4E4E7] bg-white py-2 pr-9 pl-3 text-sm text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#111113] focus:outline-none transition-colors"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#EAEAEF] p-1">
          <button
            type="button"
            onClick={() => setSortBy("recent")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sortBy === "recent"
                ? "bg-white text-[#111113] shadow-sm"
                : "text-[#52525B] hover:text-[#111113]"
            }`}
          >
            جدیدترین
          </button>
          <button
            type="button"
            onClick={() => setSortBy("name")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sortBy === "name"
                ? "bg-white text-[#111113] shadow-sm"
                : "text-[#52525B] hover:text-[#111113]"
            }`}
          >
            حروف الفبا
          </button>
        </div>
      </div>

      {/* Empty State */}
      {profiles.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4E7] bg-white px-6 py-16 text-center">
          <p className="text-base font-medium text-[#111113]">
            هنوز پروفایلی ذخیره نشده است
          </p>
          <p className="mt-2 text-sm text-[#52525B]">
            تنظیمات دلخواه خود را در بخش استودیو انجام دهید و برای استفاده بعدی ذخیره کنید.
          </p>
          <button
            type="button"
            onClick={onOpenSaveModal}
            className="mt-5 rounded-lg bg-[#B83254] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#9E2746] transition-colors cursor-pointer"
          >
            ذخیره اولین پروفایل
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4E7] bg-white px-6 py-12 text-center">
          <p className="text-sm text-[#52525B]">
            پروفایلی با عبارت «{query}» پیدا نشد.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((profile) => {
            const isActive = activeProfileName === profile.name;
            const activeCount = countActiveParams(profile.params);
            const isConfirming = confirmDeleteName === profile.name;
            return (
              <article
                key={profile.name}
                className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
                  isActive ? "border-[#B83254]" : "border-[#E4E4E7]"
                }`}
              >
                <div className="p-3 pb-0">
                  <ProfileThumbnail
                    sourceImage={sourceImage}
                    params={profile.params}
                    alt={profile.name}
                    className="aspect-[4/5] w-full rounded-lg"
                  />
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-[#111113] truncate">
                      {profile.name}
                    </h2>
                    {isActive && (
                      <span className="text-xs font-medium text-[#B83254] whitespace-nowrap shrink-0">
                        فعال
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-xs text-[#52525B]">
                    <span className="tabular-nums">
                      {toPersianDigits(activeCount)} پارامتر فعال
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTimeFa(profile.updated)}</span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#F4F4F5] pt-3 text-xs">
                    <div>
                      <span className="block text-[#71717A]">صاف‌کنندگی</span>
                      <span
                        dir="ltr"
                        className="font-mono tabular-nums text-[#111113]"
                      >
                        {profile.params.smoothing}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#71717A]">گرمی</span>
                      <span
                        dir="ltr"
                        className="font-mono tabular-nums text-[#111113]"
                      >
                        {profile.params.warmth > 0
                          ? `+${profile.params.warmth}`
                          : profile.params.warmth}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#71717A]">درخشش</span>
                      <span
                        dir="ltr"
                        className="font-mono tabular-nums text-[#111113]"
                      >
                        {profile.params.glow}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F4F4F5] pt-3">
                    {isConfirming ? (
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs text-[#B83254]">
                          حذف شود؟
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteName(null)}
                            className="rounded-md border border-[#E4E4E7] px-2.5 py-1 text-xs text-[#52525B] hover:bg-[#F4F4F5] cursor-pointer"
                          >
                            خیر
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteName(null);
                              void onDelete(profile.name);
                            }}
                            className="rounded-md bg-[#B83254] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#9E2746] cursor-pointer"
                          >
                            حذف قطعی
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onLoad(profile)}
                            className="rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            اعمال در استودیو
                          </button>
                          <button
                            type="button"
                            onClick={() => void onOverwrite(profile.name)}
                            className="rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            به‌روزرسانی
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleCopyJson(profile)}
                            title="کپی JSON"
                            aria-label={`کپی ${profile.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113] transition-colors cursor-pointer"
                          >
                            {copiedName === profile.name ? (
                              <Check className="h-3.5 w-3.5 text-[#111113]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteName(profile.name)}
                            title="حذف پروفایل"
                            aria-label={`حذف ${profile.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#B83254]/10 hover:text-[#B83254] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
