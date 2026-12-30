import React, { useEffect, useRef, useState } from "react";
import { Copy, Download, Share2, Upload } from "lucide-react";
import { BeautyParams, WarpPins } from "../lib/beautyProfile";
import { renderBeautyToCanvas } from "../lib/beautyEngine";
import { OverlayState } from "../lib/accessoriesEngine";
import { SAMPLE_PORTRAITS } from "../lib/presets";

type PosterFormat = "story" | "portrait" | "square";
type PosterTemplate = "overlay" | "editorial" | "promo";

interface PosterStudioProps {
  sourceImage: HTMLImageElement | null;
  activeSampleId: string | null;
  isBodyFraming: boolean;
  params: BeautyParams;
  pins: WarpPins;
  backdropImage: HTMLImageElement | null;
  backdropColor: string | null;
  manualMaskCanvas: HTMLCanvasElement | null;
  manualMaskVersion: number;
  manualMaskMode: "blur" | "pixelate";
  overlay?: OverlayState;
  customBrandName?: string;
  isAiSource?: boolean;
  onSelectSample: (sampleId: string) => void;
  onUploadFile: (file: File) => void;
  onNotify: (msg: string) => void;
}

const FORMAT_SIZES: Record<PosterFormat, { w: number; h: number; label: string }> = {
  story: { w: 1080, h: 1920, label: "استوری ۹:۱۶" },
  portrait: { w: 1080, h: 1350, label: "پست ۴:۵" },
  square: { w: 1080, h: 1080, label: "مربع ۱:۱" },
};

const ACCENT_SWATCHES = [
  { color: "#B83254", label: "زرشکی" },
  { color: "#D4AF37", label: "طلایی" },
  { color: "#111113", label: "مشکی" },
  { color: "#1E463D", label: "زمردی" },
];

export const PosterStudio: React.FC<PosterStudioProps> = ({
  sourceImage,
  activeSampleId,
  isBodyFraming,
  params,
  pins,
  backdropImage,
  backdropColor,
  manualMaskCanvas,
  manualMaskVersion,
  manualMaskMode,
  overlay,
  customBrandName,
  isAiSource = false,
  onSelectSample,
  onUploadFile,
  onNotify,
}) => {
  const [format, setFormat] = useState<PosterFormat>("story");
  const [template, setTemplate] = useState<PosterTemplate>("overlay");
  const [brandName, setBrandName] = useState(customBrandName || "مزون توانا");
  useEffect(() => {
    if (customBrandName && customBrandName.trim()) {
      setBrandName(customBrandName.trim());
    }
  }, [customBrandName]);
  const [headline, setHeadline] = useState("کالکشن جدید پاییزی");
  const [subline, setSubline] = useState("کت و شلوار پشمی برش‌دار · ارسال سریع به سراسر کشور");
  const [priceText, setPriceText] = useState("۲٬۸۵۰٬۰۰۰ تومان");
  const [badgeText, setBadgeText] = useState("۲۰٪ تخفیف ویژه");
  const [ctaText, setCtaText] = useState("سفارش از دایرکت");
  const [contactText, setContactText] = useState("");
  const [showAiBadge, setShowAiBadge] = useState<boolean>(isAiSource);
  useEffect(() => {
    if (isAiSource) setShowAiBadge(true);
  }, [isAiSource]);
  const [accentColor, setAccentColor] = useState("#D4AF37");
  const [scrimStrength, setScrimStrength] = useState(65);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const editedBufferRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const renderPoster = (target: HTMLCanvasElement, scaleFactor = 1) => {
    const dim = FORMAT_SIZES[format];
    const w = Math.round(dim.w * scaleFactor);
    const h = Math.round(dim.h * scaleFactor);
    target.width = w;
    target.height = h;
    const ctx = target.getContext("2d");
    if (!ctx) return;

    const unit = w / 1080;

    // 1. Prepare processed model photo into offscreen buffer
    if (sourceImage) {
      if (!editedBufferRef.current) {
        editedBufferRef.current = document.createElement("canvas");
      }
      renderBeautyToCanvas(sourceImage, editedBufferRef.current, params, {
        maxDimension: Math.round(1200 * Math.max(0.6, scaleFactor)),
        isBodyFraming,
        pins: params.warpPins || pins,
        backdropImage,
        backdropColor,
        manualMaskCanvas,
        manualMaskMode,
        overlay,
      });
    }

    const drawCover = (
      img: HTMLCanvasElement,
      dx: number,
      dy: number,
      dw: number,
      dh: number
    ) => {
      const iw = img.width;
      const ih = img.height;
      if (!iw || !ih) return;
      const s = Math.max(dw / iw, dh / ih);
      const sw = dw / s;
      const sh = dh / s;
      const sx = (iw - sw) / 2;
      const sy = (ih - sh) * 0.2;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    };

    const font = (size: number, weight = 600) =>
      `${weight} ${Math.round(size * unit)}px "Vazirmatn", system-ui, sans-serif`;

    ctx.direction = "rtl";

    if (template === "editorial") {
      // Framed gallery look with crisp paper border and lower caption block
      ctx.fillStyle = "#F7F6F3";
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(64 * unit);
      const photoH =
        format === "story"
          ? Math.round(h * 0.68)
          : format === "portrait"
          ? Math.round(h * 0.66)
          : Math.round(h * 0.62);

      // Brand header
      ctx.fillStyle = "#111113";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = font(34, 700);
      ctx.fillText(brandName, w / 2, pad * 0.85);

      ctx.strokeStyle = "#E4E4E7";
      ctx.lineWidth = Math.max(1, 2 * unit);
      ctx.beginPath();
      ctx.moveTo(pad, pad * 1.45);
      ctx.lineTo(w - pad, pad * 1.45);
      ctx.stroke();

      const photoTop = Math.round(pad * 1.75);
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, photoTop, w - pad * 2, photoH);
      ctx.clip();
      if (editedBufferRef.current) {
        drawCover(editedBufferRef.current, pad, photoTop, w - pad * 2, photoH);
      }
      ctx.restore();

      // Badge on photo corner
      if (badgeText.trim()) {
        ctx.font = font(26, 600);
        const bw = ctx.measureText(badgeText).width + 52 * unit;
        const bh = 62 * unit;
        ctx.fillStyle = accentColor;
        ctx.fillRect(w - pad - bw - 24 * unit, photoTop + 24 * unit, bw, bh);
        ctx.fillStyle = accentColor === "#D4AF37" ? "#111113" : "#FFFFFF";
        ctx.textAlign = "center";
        ctx.fillText(
          badgeText,
          w - pad - bw / 2 - 24 * unit,
          photoTop + 24 * unit + bh / 2 + 2 * unit
        );
      }

      const textTop = photoTop + photoH + 54 * unit;
      ctx.fillStyle = "#111113";
      ctx.textAlign = "right";
      ctx.font = font(56, 700);
      ctx.fillText(headline, w - pad, textTop);

      ctx.fillStyle = "#52525B";
      ctx.font = font(28, 400);
      ctx.fillText(subline, w - pad, textTop + 62 * unit);

      const bottomY = h - pad - 44 * unit;
      ctx.fillStyle = "#111113";
      ctx.font = font(42, 700);
      ctx.textAlign = "right";
      ctx.fillText(priceText, w - pad, bottomY);

      if (ctaText.trim()) {
        ctx.font = font(28, 600);
        const cw = ctx.measureText(ctaText).width + 64 * unit;
        const ch = 76 * unit;
        ctx.fillStyle = accentColor;
        ctx.fillRect(pad, bottomY - ch / 2, cw, ch);
        ctx.fillStyle = accentColor === "#D4AF37" ? "#111113" : "#FFFFFF";
        ctx.textAlign = "center";
        ctx.fillText(ctaText, pad + cw / 2, bottomY + 2 * unit);
      }
    } else if (template === "promo") {
      // High-impact boutique sale layout with color footer strip
      ctx.fillStyle = "#111113";
      ctx.fillRect(0, 0, w, h);

      const bandH = Math.round(h * (format === "story" ? 0.28 : 0.34));
      if (editedBufferRef.current) {
        drawCover(editedBufferRef.current, 0, 0, w, h - bandH + 40 * unit);
      }

      // Soft transition gradient above footer band
      const grad = ctx.createLinearGradient(0, h - bandH - 220 * unit, 0, h - bandH + 40 * unit);
      grad.addColorStop(0, "rgba(17,17,19,0)");
      grad.addColorStop(1, "rgba(17,17,19,1)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - bandH - 220 * unit, w, 260 * unit);

      // Top accent brand bar
      ctx.fillStyle = "rgba(17,17,19,0.55)";
      ctx.fillRect(0, 0, w, 108 * unit);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.font = font(34, 700);
      ctx.fillText(brandName, w - 64 * unit, 56 * unit);

      if (badgeText.trim()) {
        ctx.font = font(26, 700);
        const bw = ctx.measureText(badgeText).width + 48 * unit;
        ctx.fillStyle = accentColor;
        ctx.fillRect(64 * unit, 24 * unit, bw, 60 * unit);
        ctx.fillStyle = accentColor === "#D4AF37" ? "#111113" : "#FFFFFF";
        ctx.textAlign = "center";
        ctx.fillText(badgeText, 64 * unit + bw / 2, 56 * unit);
      }

      // Bottom sale band
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h - bandH, w, 8 * unit);

      const pad = 72 * unit;
      ctx.textAlign = "right";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = font(format === "story" ? 68 : 56, 700);
      ctx.fillText(headline, w - pad, h - bandH + 92 * unit);

      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.font = font(30, 400);
      ctx.fillText(subline, w - pad, h - bandH + 162 * unit);

      const footY = h - 92 * unit;
      ctx.fillStyle = accentColor === "#111113" ? "#FFFFFF" : accentColor;
      ctx.font = font(50, 700);
      ctx.fillText(priceText, w - pad, footY);

      if (ctaText.trim()) {
        ctx.font = font(30, 700);
        const cw = ctx.measureText(ctaText).width + 72 * unit;
        const ch = 80 * unit;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(pad, footY - ch / 2, cw, ch);
        ctx.fillStyle = "#111113";
        ctx.textAlign = "center";
        ctx.fillText(ctaText, pad + cw / 2, footY + 2 * unit);
      }
    } else {
      // Full-bleed luxury overlay story
      ctx.fillStyle = "#141417";
      ctx.fillRect(0, 0, w, h);

      if (editedBufferRef.current) {
        drawCover(editedBufferRef.current, 0, 0, w, h);
      }

      const alpha = Math.max(0.2, Math.min(0.92, scrimStrength / 100));
      const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.24);
      topGrad.addColorStop(0, `rgba(11,11,15,${alpha * 0.7})`);
      topGrad.addColorStop(1, "rgba(11,11,15,0)");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, h * 0.24);

      const botGrad = ctx.createLinearGradient(0, h * 0.45, 0, h);
      botGrad.addColorStop(0, "rgba(11,11,15,0)");
      botGrad.addColorStop(0.55, `rgba(11,11,15,${alpha * 0.72})`);
      botGrad.addColorStop(1, `rgba(11,11,15,${Math.min(0.95, alpha + 0.15)})`);
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, h * 0.45, w, h * 0.55);

      // Subtle inner editorial frame
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = Math.max(1, 2 * unit);
      const frame = 44 * unit;
      ctx.strokeRect(frame, frame, w - frame * 2, h - frame * 2);

      // Brand wordmark
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = font(40, 700);
      ctx.fillText(brandName, w / 2, 110 * unit);

      if (badgeText.trim()) {
        ctx.font = font(26, 600);
        const bw = ctx.measureText(badgeText).width + 52 * unit;
        ctx.fillStyle = accentColor;
        ctx.fillRect((w - bw) / 2, 160 * unit, bw, 56 * unit);
        ctx.fillStyle = accentColor === "#D4AF37" ? "#111113" : "#FFFFFF";
        ctx.fillText(badgeText, w / 2, 189 * unit);
      }

      // Lower typography stack
      const pad = 92 * unit;
      ctx.textAlign = "center";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = font(format === "story" ? 76 : 62, 700);
      ctx.fillText(headline, w / 2, h - 340 * unit);

      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = font(32, 400);
      ctx.fillText(subline, w / 2, h - 260 * unit);

      ctx.fillStyle = accentColor === "#111113" ? "#FFFFFF" : accentColor;
      ctx.font = font(48, 700);
      ctx.fillText(priceText, w / 2, h - 186 * unit);

      if (ctaText.trim()) {
        ctx.font = font(30, 600);
        const cw = Math.max(360 * unit, ctx.measureText(ctaText).width + 88 * unit);
        const ch = 82 * unit;
        ctx.fillStyle = accentColor;
        ctx.fillRect((w - cw) / 2, h - 144 * unit, cw, ch);
        ctx.fillStyle = accentColor === "#D4AF37" ? "#111113" : "#FFFFFF";
        ctx.fillText(ctaText, w / 2, h - 101 * unit);
      }
    }

    // Contact / booking line (optional) & AI transparency watermark
    const footerItems: string[] = [];
    if (contactText.trim()) footerItems.push(contactText.trim());
    if (showAiBadge) footerItems.push("ساخته‌شده با هوش مصنوعی");
    if (footerItems.length > 0) {
      const footerLabel = footerItems.join("  ·  ");
      ctx.font = font(21, 500);
      const pillW = ctx.measureText(footerLabel).width + 44 * unit;
      const pillH = 42 * unit;
      const pillY = template === "editorial" ? h - Math.round(64 * unit) * 0.68 : 24 * unit;
      const pillX = (w - pillW) / 2;
      if (template === "overlay") {
        ctx.fillStyle = "rgba(11,10,9,0.68)";
        ctx.fillRect(pillX, h - 54 * unit, pillW, pillH);
        ctx.fillStyle = "#EAD9B7";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(footerLabel, w / 2, h - 54 * unit + pillH / 2 + 1 * unit);
      } else if (template === "editorial") {
        ctx.fillStyle = "rgba(17,17,19,0.68)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(footerLabel, w / 2, pillY + pillH / 2);
      } else {
        ctx.fillStyle = "rgba(11,10,9,0.72)";
        ctx.fillRect(pillX, h - 48 * unit, pillW, 38 * unit);
        ctx.fillStyle = "rgba(234,217,183,0.92)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(footerLabel, w / 2, h - 28 * unit);
      }
    }
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const raf = window.requestAnimationFrame(() => {
      renderPoster(canvas, 0.52);
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    sourceImage,
    params,
    pins,
    isBodyFraming,
    backdropImage,
    backdropColor,
    manualMaskCanvas,
    manualMaskVersion,
    manualMaskMode,
    overlay,
    format,
    template,
    brandName,
    headline,
    subline,
    priceText,
    badgeText,
    ctaText,
    contactText,
    showAiBadge,
    accentColor,
    scrimStrength,
  ]);

  const handleCopyCaption = async () => {
    const lines = [
      brandName.trim() ? `✨ ${brandName.trim()}` : "",
      headline.trim(),
      subline.trim(),
      badgeText.trim() ? `🔥 ${badgeText.trim()}` : "",
      priceText.trim() ? `💰 ${priceText.trim()}` : "",
      ctaText.trim() ? `📩 ${ctaText.trim()}` : "",
      contactText.trim() ? `📞 ${contactText.trim()}` : "",
      showAiBadge ? "ℹ️ بخشی از تصویر با هوش مصنوعی ساخته شده است." : "",
      "",
      "#زیبایی #مد_و_فشن #سالن_زیبایی #مزون #پیشنهاد_ویژه",
    ].filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""));
    const caption = lines.join("\n").trim();
    try {
      await navigator.clipboard.writeText(caption);
      onNotify("کپشن تبلیغاتی آماده در کلیپ‌بورد کپی شد.");
    } catch {
      onNotify("کپی خودکار انجام نشد؛ لطفاً متن را دستی کپی کنید.");
    }
  };

  const handleDownloadPoster = () => {
    const exportCanvas = document.createElement("canvas");
    renderPoster(exportCanvas, 1);
    const link = document.createElement("a");
    link.download = `tavana-story-${format}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    link.remove();
    onNotify("پوستر با کیفیت اصلی برای انتشار ذخیره شد.");
  };

  const handleSharePoster = async () => {
    const exportCanvas = document.createElement("canvas");
    renderPoster(exportCanvas, 1);
    exportCanvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `tavana-${format}.png`, {
        type: "image/png",
      });
      if (
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: brandName,
            text: headline,
          });
          return;
        } catch {
          // User canceled share
        }
      }
      handleDownloadPoster();
    }, "image/png");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Poster Preview */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#EAEAEF] p-1">
            {(["story", "portrait", "square"] as PosterFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  format === f
                    ? "bg-white text-[#111113] shadow-sm"
                    : "text-[#52525B] hover:text-[#111113]"
                }`}
              >
                {FORMAT_SIZES[f].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>تعویض عکس</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyCaption()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>کپی کپشن</span>
            </button>
            <button
              type="button"
              onClick={handleSharePoster}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>اشتراک‌گذاری</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPoster}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>دانلود پوستر</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-[540px] flex-col items-center justify-center rounded-xl border border-[#E4E4E7] bg-white p-5">
          <canvas
            ref={previewCanvasRef}
            aria-label="پیش‌نمایش پوستر استوری"
            className="max-h-[680px] w-auto max-w-full rounded-lg shadow-lg"
          />

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-[#F4F4F5] pt-4 w-full">
            <span className="text-xs text-[#71717A] ml-1">انتخاب سریع مدل:</span>
            {SAMPLE_PORTRAITS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSample(s.id)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSampleId === s.id
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Poster Controls */}
      <aside className="lg:col-span-5 rounded-xl border border-[#E4E4E7] bg-white p-6 space-y-5">
        <div className="border-b border-[#E4E4E7] pb-4">
          <h1 className="text-base font-semibold text-[#111113]">
            طراحی پوستر تبلیغاتی و استوری
          </h1>
          <p className="mt-1 text-xs text-[#52525B]">
            عکس ویرایش‌شده با همان پس‌زمینه و تنظیمات استودیو به‌صورت خودکار روی پوستر قرار می‌گیرد.
          </p>
        </div>

        {/* Template Selector */}
        <div>
          <span className="block text-xs font-medium text-[#52525B] mb-2">
            قالب پوستر
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "overlay", label: "استوری لوکس" },
                { id: "editorial", label: "گالری سفید" },
                { id: "promo", label: "فروش ویژه" },
              ] as const
            ).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplate(tpl.id)}
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  template === tpl.id
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Text Fields */}
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#111113] mb-1">
              نام مزون یا برند
            </label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111113] mb-1">
              تیتر اصلی
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111113] mb-1">
              توضیح کوتاه لباس
            </label>
            <input
              type="text"
              value={subline}
              onChange={(e) => setSubline(e.target.value)}
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111113] mb-1">
                قیمت
              </label>
              <input
                type="text"
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
                className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111113] mb-1">
                برچسب بالا
              </label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111113] mb-1">
              متن دکمه دعوت به خرید
            </label>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111113] mb-1">
              شماره رزرو یا آیدی اینستاگرام (اختیاری)
            </label>
            <input
              type="text"
              value={contactText}
              onChange={(e) => setContactText(e.target.value)}
              placeholder="مثلاً: @tavana.salon · 09120000000"
              className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm text-[#111113] placeholder:text-[#A1A1AA] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2.5 text-xs text-[#111113] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAiBadge}
              onChange={(e) => setShowAiBadge(e.target.checked)}
              className="h-4 w-4 accent-[#D4AF37] cursor-pointer"
            />
            <span>درج برچسب «ساخته‌شده با هوش مصنوعی» روی پوستر</span>
          </label>
        </div>

        {/* Accent Color & Scrim */}
        <div className="border-t border-[#E4E4E7] pt-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#111113]">
              رنگ تأکید پوستر
            </span>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((swatch) => (
                <button
                  key={swatch.color}
                  type="button"
                  title={swatch.label}
                  onClick={() => setAccentColor(swatch.color)}
                  style={{ backgroundColor: swatch.color }}
                  className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                    accentColor === swatch.color
                      ? "border-[#111113] scale-110 ring-2 ring-[#111113]/15"
                      : "border-white shadow-sm"
                  }`}
                />
              ))}
            </div>
          </div>

          {template === "overlay" && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-[#111113]">تیرگی پس‌زمینه متن</span>
                <span className="font-mono tabular-nums text-[#52525B]" dir="ltr">
                  {scrimStrength}%
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={90}
                value={scrimStrength}
                onChange={(e) => setScrimStrength(Number(e.target.value))}
                dir="ltr"
                className="w-full accent-[#111113]"
              />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
