import React, { createContext, useContext, useEffect, useState } from "react";

export type Locale = "fa" | "ar" | "en";

export interface Translations {
  brand: string;
  nav: {
    studio: string;
    avatar: string;
    hair: string;
    bridal: string;
    poster: string;
    library: string;
    salon: string;
  };
  saveProfile: string;
  editorTitle: string;
  activeSettings: (n: string) => string;
  reset: string;
  inspector: {
    retouch: string;
    clinic: string;
    background: string;
    accessories: string;
  };
  myProfiles: string;
  viewAll: (n: string) => string;
  alignPinsHint: string;
  alignPinsBtn: string;
  backToSplit: string;
  framingLabel: string;
  framingFace: string;
  framingBody: string;
  clinicDisclaimer: string;
  bgModeLabel: string;
  bgModes: {
    none: string;
    blur: string;
    pixelate: string;
    replace: string;
  };
  bgStrengthBlur: string;
  bgStrengthPixel: string;
  bgStrengthReplace: string;
  bgSensitivity: string;
  chooseBackdrop: string;
  uploadBackdrop: string;
  manualBrushHint: string;
  manualBrushBtn: string;
  footerBrand: string;
  footerLocalNote: string;
  accountBtn: string;
  walletBtn: (n: string) => string;
}

const DICTS: Record<Locale, Translations> = {
  fa: {
    brand: "توانا",
    nav: {
      studio: "استودیو",
      avatar: "آواتار AI",
      hair: "مو و آرایش",
      bridal: "عروس و داماد",
      poster: "پوستر استوری",
      library: "پروفایل‌ها",
      salon: "مدیریت سالن",
    },
    saveProfile: "ذخیره پروفایل",
    editorTitle: "ابزار ویرایش",
    activeSettings: (n) => `${n} تنظیم فعال`,
    reset: "بازنشانی",
    inspector: {
      retouch: "روتوش",
      clinic: "کلینیک",
      background: "پس‌زمینه",
      accessories: "ماسک و لنز",
    },
    myProfiles: "پروفایل‌های من",
    viewAll: (n) => `همه (${n})`,
    alignPinsHint: "برای دقت بیشتر در کلینیک، نقاط را روی چهره یا اندام تراز کنید.",
    alignPinsBtn: "تنظیم نقاط",
    backToSplit: "بازگشت به مقایسه",
    framingLabel: "کادربندی عکس فعلی:",
    framingFace: "پرتره چهره",
    framingBody: "تمام‌قد / اندام",
    clinicDisclaimer:
      "پیش‌نمایش دو‌بعدی محلی برای مشاوره کلینیک و مدلینگ — تصاویر روی دستگاه باقی می‌مانند و به هیچ سروری ارسال نمی‌شوند.",
    bgModeLabel: "حالت پس‌زمینه",
    bgModes: {
      none: "اصلی",
      blur: "محو و تار",
      pixelate: "پیکسلی (مات)",
      replace: "تغییر پس‌زمینه",
    },
    bgStrengthBlur: "شدت محو کردن",
    bgStrengthPixel: "اندازه پیکسل‌ها",
    bgStrengthReplace: "شفافیت جایگزینی",
    bgSensitivity: "حساسیت تفکیک سوژه",
    chooseBackdrop: "انتخاب پس‌زمینه آماده",
    uploadBackdrop: "آپلود پس‌زمینه",
    manualBrushHint: "محو یا پیکسل دستی روی بخش دلخواه",
    manualBrushBtn: "قلم محو",
    footerBrand: "توانا · استودیو زیبایی، کلینیک و سالن عروس",
    footerLocalNote: "پروفایل‌ها به‌صورت محلی در مرورگر (IndexedDB) ذخیره می‌شوند",
    accountBtn: "ورود / حساب",
    walletBtn: (n) => `کیف پول · ${n} اعتبار`,
  },
  ar: {
    brand: "توانا",
    nav: {
      studio: "الاستوديو",
      avatar: "أفاتار AI",
      hair: "الشعر والمكياج",
      bridal: "العروس والعريس",
      poster: "ملصق الستوري",
      library: "الملفات",
      salon: "إدارة الصالون",
    },
    saveProfile: "حفظ الملف",
    editorTitle: "أدوات التعديل",
    activeSettings: (n) => `${n} إعدادات نشطة`,
    reset: "إعادة ضبط",
    inspector: {
      retouch: "التجميل",
      clinic: "العيادة",
      background: "الخلفية",
      accessories: "أقنعة وعدسات",
    },
    myProfiles: "ملفاتي المحفوظة",
    viewAll: (n) => `الكل (${n})`,
    alignPinsHint: "لدقة أعلى في العيادة، قم بمحاذاة النقاط على الوجه أو الجسم.",
    alignPinsBtn: "ضبط النقاط",
    backToSplit: "العودة للمقارنة",
    framingLabel: "إطار الصورة:",
    framingFace: "صورة وجه",
    framingBody: "جسم كامل",
    clinicDisclaimer:
      "معاينة محلية ثنائية الأبعاد لاستشارة العيادة وعرض الأزياء — تبقى الصور على جهازك دون إرسالها لأي خادم.",
    bgModeLabel: "نمط الخلفية",
    bgModes: {
      none: "الأصلية",
      blur: "تمويه وضبابية",
      pixelate: "تغطية بالبكسل",
      replace: "تغيير الخلفية",
    },
    bgStrengthBlur: "شدة التمويه",
    bgStrengthPixel: "حجم البكسل",
    bgStrengthReplace: "شفافية الاستبدال",
    bgSensitivity: "حساسية فصل الشخصية",
    chooseBackdrop: "اختر خلفية جاهزة",
    uploadBackdrop: "رفع خلفية",
    manualBrushHint: "تمويه أو بكسل يدوي لأي جزء",
    manualBrushBtn: "فرشاة التمويه",
    footerBrand: "توانا · استوديو الجمال والعيادة وصالون العرائس",
    footerLocalNote: "تُحفظ الملفات محليًا داخل المتصفح (IndexedDB)",
    accountBtn: "دخول / حساب",
    walletBtn: (n) => `المحفظة · ${n} رصيد`,
  },
  en: {
    brand: "TAVANA",
    nav: {
      studio: "Studio",
      avatar: "AI Avatar",
      hair: "Hair & Makeup",
      bridal: "Bridal Suite",
      poster: "Story Poster",
      library: "Profiles",
      salon: "Salon Desk",
    },
    saveProfile: "Save Profile",
    editorTitle: "Studio Controls",
    activeSettings: (n) => `${n} active`,
    reset: "Reset",
    inspector: {
      retouch: "Retouch",
      clinic: "Clinic",
      background: "Backdrop",
      accessories: "Masks & Lens",
    },
    myProfiles: "Saved Profiles",
    viewAll: (n) => `All (${n})`,
    alignPinsHint: "Align anatomical pins on the photo for precise clinic sculpting.",
    alignPinsBtn: "Adjust Pins",
    backToSplit: "Back to Split",
    framingLabel: "Photo framing:",
    framingFace: "Portrait",
    framingBody: "Full Body",
    clinicDisclaimer:
      "Local 2D preview for clinic consultation & modeling — photos stay on this device.",
    bgModeLabel: "Background Mode",
    bgModes: {
      none: "Original",
      blur: "Soft Blur",
      pixelate: "Pixelate",
      replace: "Replace Backdrop",
    },
    bgStrengthBlur: "Blur Strength",
    bgStrengthPixel: "Pixel Size",
    bgStrengthReplace: "Blend Opacity",
    bgSensitivity: "Subject Sensitivity",
    chooseBackdrop: "Studio Backdrops",
    uploadBackdrop: "Upload Backdrop",
    manualBrushHint: "Paint blur or pixelate over any area",
    manualBrushBtn: "Blur Brush",
    footerBrand: "TAVANA · Luxury Beauty, Clinic & Bridal Studio",
    footerLocalNote: "Profiles are stored locally in your browser (IndexedDB)",
    accountBtn: "Sign In",
    walletBtn: (n) => `Wallet · ${n} credits`,
  },
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: Translations;
  dir: "rtl" | "ltr";
}

const I18nContext = createContext<I18nContextValue>({
  locale: "fa",
  setLocale: () => {},
  t: DICTS.fa,
  dir: "rtl",
});

const LOCALE_STORAGE_KEY = "tavana_locale_v1";

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === "fa" || saved === "ar" || saved === "en") return saved;
    } catch {
      // ignore storage errors
    }
    return "fa";
  });

  const dir: "rtl" | "ltr" = locale === "en" ? "ltr" : "rtl";

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale, dir]);

  const setLocale = (loc: Locale) => setLocaleState(loc);

  return (
    <I18nContext.Provider value={{ locale, setLocale, t: DICTS[locale], dir }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
