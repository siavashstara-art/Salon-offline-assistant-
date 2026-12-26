import { Locale } from "./i18n";

export type BusinessModeId = "salon" | "bridal" | "clinic" | "boutique";

export interface BusinessModePreset {
  id: BusinessModeId;
  label: Record<Locale, string>;
  brandDefault: Record<Locale, string>;
  tagline: Record<Locale, string>;
  defaultTab: "studio" | "hair" | "bridal" | "poster";
  defaultSampleId: string;
}

export const BUSINESS_MODES: BusinessModePreset[] = [
  {
    id: "salon",
    label: {
      fa: "آرایشگاه و سالن زیبایی",
      ar: "صالون التجميل",
      en: "Beauty Salon",
    },
    brandDefault: {
      fa: "سالن زیبایی توانا",
      ar: "صالون توانا للتجميل",
      en: "TAVANA SALON",
    },
    tagline: {
      fa: "پرو مو و رنگ، آرایش، تاج، لنز چشم و اکسسوری",
      ar: "تجربة الشعر والمكياج، التاج، العدسات والإكسسوارات",
      en: "Hair, color, makeup, lenses, crowns & jewelry try-on",
    },
    defaultTab: "studio",
    defaultSampleId: "natural",
  },
  {
    id: "bridal",
    label: {
      fa: "مزون و آتلیه عروس",
      ar: "أتيليه العرائس",
      en: "Bridal Atelier",
    },
    brandDefault: {
      fa: "مزون عروس توانا",
      ar: "أتيليه توانا للعرائس",
      en: "TAVANA BRIDAL",
    },
    tagline: {
      fa: "لباس عروس و داماد در تالار، سن گرد رقص و ماشین عروس",
      ar: "فساتين الزفاف وقاعة الحفل والرقص وسيارة العروس",
      en: "Wedding attire & ballroom, dance stage and car scenes",
    },
    defaultTab: "bridal",
    defaultSampleId: "warm",
  },
  {
    id: "clinic",
    label: {
      fa: "کلینیک زیبایی",
      ar: "عيادة التجميل",
      en: "Aesthetic Clinic",
    },
    brandDefault: {
      fa: "کلینیک زیبایی توانا",
      ar: "عيادة توانا للتجميل",
      en: "TAVANA CLINIC",
    },
    tagline: {
      fa: "مشاوره بینی، گونه، لب، غبغب و تناسب اندام با حفظ حریم خصوصی",
      ar: "استشارة الأنف والخدود والشفاه والقوام مع حماية الخصوصية",
      en: "Nose, cheek, lip, jawline & body consultation with privacy",
    },
    defaultTab: "studio",
    defaultSampleId: "classic",
  },
  {
    id: "boutique",
    label: {
      fa: "مزون و بوتیک لباس",
      ar: "بوتيك الأزياء",
      en: "Fashion Boutique",
    },
    brandDefault: {
      fa: "بوتیک توانا",
      ar: "بوتيك توانا للأزياء",
      en: "TAVANA BOUTIQUE",
    },
    tagline: {
      fa: "تعویض پس‌زمینه، سلف‌مدلینگ، پیکسل صورت و پوستر استوری",
      ar: "تغيير الخلفية، إخفاء الوجه، وتصميم ستوري الأزياء",
      en: "Backdrop swap, face privacy blur & 9:16 story posters",
    },
    defaultTab: "poster",
    defaultSampleId: "lookbook",
  },
];
