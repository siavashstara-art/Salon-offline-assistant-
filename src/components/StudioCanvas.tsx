import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Download,
  Eraser,
  RotateCcw,
  Upload,
} from "lucide-react";
import { BeautyParams, WarpPins } from "../lib/beautyProfile";
import { renderBeautyToCanvas, RenderOptions } from "../lib/beautyEngine";
import { BeforeAfterSlider } from "../lib/beforeAfterSlider";
import { PIN_LABELS, SAMPLE_PORTRAITS } from "../lib/presets";
import {
  ACCESSORY_META,
  AccessoryId,
  OverlayState,
} from "../lib/accessoriesEngine";

export type ViewMode = "split" | "side" | "original" | "pins" | "brush";

interface StudioCanvasProps {
  sourceImage: HTMLImageElement | null;
  sourceError: string | null;
  activeSampleId: string | null;
  isBodyFraming: boolean;
  params: BeautyParams;
  pins: WarpPins;
  backdropImage: HTMLImageElement | null;
  backdropColor: string | null;
  manualMaskCanvas: HTMLCanvasElement | null;
  manualMaskVersion: number;
  manualMaskMode: "blur" | "pixelate";
  overlay: OverlayState;
  onUpdateOverlay: (next: OverlayState) => void;
  onManualMaskModeChange: (mode: "blur" | "pixelate") => void;
  onManualMaskUpdated: () => void;
  onClearManualMask: () => void;
  onUpdatePins: (pins: WarpPins) => void;
  onResetPins: () => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onSelectSample: (sampleId: string) => void;
  onUploadFile: (file: File) => void;
  onExportPng: () => void;
  activeProfileName: string | null;
  isWebcamActive: boolean;
  onToggleWebcam: () => void;
  webcamError: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  sourceImage,
  sourceError,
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
  onUpdateOverlay,
  onManualMaskModeChange,
  onManualMaskUpdated,
  onClearManualMask,
  onUpdatePins,
  onResetPins,
  viewMode,
  onViewModeChange,
  onSelectSample,
  onUploadFile,
  onExportPng,
  activeProfileName,
  isWebcamActive,
  onToggleWebcam,
  webcamError,
  videoRef,
}) => {
  const sliderContainerRef = useRef<HTMLDivElement | null>(null);
  const sliderInstanceRef = useRef<BeforeAfterSlider | null>(null);
  const lastSliderPosRef = useRef<number>(0.5);

  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenBeforeRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenAfterRef = useRef<HTMLCanvasElement | null>(null);
  const interactiveWrapRef = useRef<HTMLDivElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const backdropImgRef = useRef(backdropImage);
  backdropImgRef.current = backdropImage;
  const backdropColorRef = useRef(backdropColor);
  backdropColorRef.current = backdropColor;
  const maskCanvasRef = useRef(manualMaskCanvas);
  maskCanvasRef.current = manualMaskCanvas;
  const maskModeRef = useRef(manualMaskMode);
  maskModeRef.current = manualMaskMode;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;

  const [draggingPin, setDraggingPin] = useState<{
    key: keyof WarpPins;
    side: "center" | "left" | "right";
  } | null>(null);
  const [draggingAccessory, setDraggingAccessory] = useState<AccessoryId | "lens" | null>(null);
  const [brushSize, setBrushSize] = useState(44);
  const isPaintingRef = useRef(false);

  const ensureOffscreen = () => {
    if (!offscreenBeforeRef.current) {
      offscreenBeforeRef.current = document.createElement("canvas");
    }
    if (!offscreenAfterRef.current) {
      offscreenAfterRef.current = document.createElement("canvas");
    }
    return {
      beforeCanvas: offscreenBeforeRef.current,
      afterCanvas: offscreenAfterRef.current,
    };
  };

  // Tear down BeforeAfterSlider when leaving split mode or on unmount
  useEffect(() => {
    if (viewMode !== "split" && sliderInstanceRef.current) {
      lastSliderPosRef.current = sliderInstanceRef.current.pos;
      sliderInstanceRef.current.destroy();
      sliderInstanceRef.current = null;
    }
    return () => {
      if (sliderInstanceRef.current) {
        lastSliderPosRef.current = sliderInstanceRef.current.pos;
        sliderInstanceRef.current.destroy();
        sliderInstanceRef.current = null;
      }
    };
  }, [viewMode]);

  // Build render options consistently
  const makeRenderOptions = (maxDimension: number): RenderOptions => ({
    maxDimension,
    isBodyFraming,
    pins: params.warpPins || pins,
    backdropImage,
    backdropColor,
    manualMaskCanvas,
    manualMaskMode,
    overlay,
  });

  // Render static image onto active view canvases
  useEffect(() => {
    if (isWebcamActive || !sourceImage) return;

    const raf = window.requestAnimationFrame(() => {
      const drawOriginal = (canvas: HTMLCanvasElement, maxDim: number) => {
        const scale = Math.min(
          1,
          maxDim / Math.max(sourceImage.width, sourceImage.height)
        );
        const w = Math.max(1, Math.round(sourceImage.width * scale));
        const h = Math.max(1, Math.round(sourceImage.height * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(sourceImage, 0, 0, w, h);
        }
      };

      const renderOpts = makeRenderOptions(1000);

      if (viewMode === "split") {
        const container = sliderContainerRef.current;
        if (!container) return;
        const { beforeCanvas, afterCanvas } = ensureOffscreen();
        drawOriginal(beforeCanvas, 1000);
        renderBeautyToCanvas(sourceImage, afterCanvas, params, renderOpts);

        if (sliderInstanceRef.current) {
          sliderInstanceRef.current.update(beforeCanvas, afterCanvas, false);
        } else {
          sliderInstanceRef.current = new BeforeAfterSlider(
            container,
            beforeCanvas,
            afterCanvas,
            { initialPos: lastSliderPosRef.current, mirror: false }
          );
        }
      } else if (viewMode === "side") {
        if (originalCanvasRef.current) {
          drawOriginal(originalCanvasRef.current, 900);
        }
        if (processedCanvasRef.current) {
          renderBeautyToCanvas(
            sourceImage,
            processedCanvasRef.current,
            params,
            { ...renderOpts, maxDimension: 900 }
          );
        }
      } else if (viewMode === "original") {
        if (originalCanvasRef.current) {
          drawOriginal(originalCanvasRef.current, 1000);
        }
      } else if (viewMode === "pins" || viewMode === "brush") {
        if (processedCanvasRef.current) {
          renderBeautyToCanvas(
            sourceImage,
            processedCanvasRef.current,
            params,
            renderOpts
          );
        }
      }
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
    isWebcamActive,
    viewMode,
  ]);

  // Live webcam loop
  useEffect(() => {
    if (!isWebcamActive) return;
    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        const drawVideoOriginal = (canvas: HTMLCanvasElement, maxDim: number) => {
          const scale = Math.min(
            1,
            maxDim / Math.max(video.videoWidth, video.videoHeight)
          );
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
          }
        };

        const opts: RenderOptions = {
          maxDimension: 520,
          isBodyFraming,
          pins: paramsRef.current.warpPins || pinsRef.current,
          backdropImage: backdropImgRef.current,
          backdropColor: backdropColorRef.current,
          manualMaskCanvas: maskCanvasRef.current,
          manualMaskMode: maskModeRef.current,
          overlay: overlayRef.current,
        };

        if (viewMode === "split") {
          const container = sliderContainerRef.current;
          if (container) {
            const { beforeCanvas, afterCanvas } = ensureOffscreen();
            drawVideoOriginal(beforeCanvas, 520);
            renderBeautyToCanvas(video, afterCanvas, paramsRef.current, opts);
            if (sliderInstanceRef.current) {
              sliderInstanceRef.current.update(beforeCanvas, afterCanvas, true);
            } else {
              sliderInstanceRef.current = new BeforeAfterSlider(
                container,
                beforeCanvas,
                afterCanvas,
                { initialPos: lastSliderPosRef.current, mirror: true }
              );
            }
          }
        } else if (viewMode === "side") {
          if (originalCanvasRef.current) {
            drawVideoOriginal(originalCanvasRef.current, 520);
          }
          if (processedCanvasRef.current) {
            renderBeautyToCanvas(
              video,
              processedCanvasRef.current,
              paramsRef.current,
              opts
            );
          }
        } else if (viewMode === "original") {
          if (originalCanvasRef.current) {
            drawVideoOriginal(originalCanvasRef.current, 520);
          }
        } else if (processedCanvasRef.current) {
          renderBeautyToCanvas(
            video,
            processedCanvasRef.current,
            paramsRef.current,
            opts
          );
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [isWebcamActive, videoRef, viewMode, isBodyFraming]);

  // Handle pin dragging in `pins` mode
  useEffect(() => {
    if (!draggingPin) return;
    const onMove = (e: PointerEvent) => {
      const el = interactiveWrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(0.98, Math.max(0.04, (e.clientY - rect.top) / rect.height));
      const prev = pinsRef.current;
      const current = prev[draggingPin.key];

      if (draggingPin.side === "center") {
        onUpdatePins({
          ...prev,
          [draggingPin.key]: { ...current, x: nx, y: ny },
        });
      } else {
        const halfSpread = Math.min(
          0.34,
          Math.max(0.025, Math.abs(nx - current.x))
        );
        onUpdatePins({
          ...prev,
          [draggingPin.key]: { ...current, y: ny, spread: halfSpread },
        });
      }
    };
    const onUp = () => setDraggingPin(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingPin, onUpdatePins]);

  // Handle dragging active accessories & eye lens center in `pins` mode
  useEffect(() => {
    if (!draggingAccessory) return;
    const onMove = (e: PointerEvent) => {
      const el = interactiveWrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(0.96, Math.max(0.04, (e.clientY - rect.top) / rect.height));
      const prev = overlayRef.current;
      if (draggingAccessory === "lens") {
        onUpdateOverlay({ ...prev, lens: { ...prev.lens, x: nx, y: ny } });
      } else {
        onUpdateOverlay({
          ...prev,
          accessories: {
            ...prev.accessories,
            [draggingAccessory]: {
              ...prev.accessories[draggingAccessory],
              x: nx,
              y: ny,
            },
          },
        });
      }
    };
    const onUp = () => setDraggingAccessory(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingAccessory, onUpdateOverlay]);

  // Paint onto manual privacy mask canvas
  const paintAtEvent = (e: React.PointerEvent) => {
    if (!manualMaskCanvas || !interactiveWrapRef.current) return;
    const rect = interactiveWrapRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = ((e.clientX - rect.left) / rect.width) * manualMaskCanvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * manualMaskCanvas.height;
    const ctx = manualMaskCanvas.getContext("2d");
    if (!ctx) return;
    const scaledRadius =
      (brushSize / Math.max(1, rect.width)) * manualMaskCanvas.width * 0.5;
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      scaledRadius * 0.35,
      cx,
      cy,
      scaledRadius
    );
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, scaledRadius, 0, Math.PI * 2);
    ctx.fill();
    onManualMaskUpdated();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadFile(file);
    e.target.value = "";
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#EAEAEF] p-1"
          role="tablist"
          aria-label="حالت نمایش"
        >
          {(
            [
              { id: "split", label: "مقایسه دوتایی" },
              { id: "side", label: "کنار هم" },
              { id: "pins", label: "تنظیم نقاط" },
              { id: "brush", label: "قلم محو" },
              { id: "original", label: "اصلی" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={viewMode === mode.id}
              onClick={() => onViewModeChange(mode.id)}
              className={`rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === mode.id
                  ? "bg-white text-[#111113] shadow-sm"
                  : "text-[#52525B] hover:text-[#111113]"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>آپلود عکس</span>
          </button>

          <button
            type="button"
            onClick={onToggleWebcam}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isWebcamActive
                ? "border-[#B83254] bg-[#B83254]/10 text-[#B83254]"
                : "border-[#E4E4E7] bg-white text-[#111113] hover:bg-[#F4F4F5]"
            }`}
          >
            {isWebcamActive ? (
              <CameraOff className="h-3.5 w-3.5" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            <span>{isWebcamActive ? "توقف دوربین" : "دوربین"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateOverlay({
                ...overlay,
                privacy: {
                  ...overlay.privacy,
                  facePixelate: !overlay.privacy.facePixelate,
                  faceBlur: !overlay.privacy.facePixelate
                    ? false
                    : overlay.privacy.faceBlur,
                },
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              overlay.privacy.facePixelate
                ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                : "border-[#E4E4E7] bg-white text-[#111113] hover:bg-[#F4F4F5]"
            }`}
          >
            <span>پیکسل صورت</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateOverlay({
                ...overlay,
                privacy: {
                  ...overlay.privacy,
                  faceBlur: !overlay.privacy.faceBlur,
                  facePixelate: !overlay.privacy.faceBlur
                    ? false
                    : overlay.privacy.facePixelate,
                },
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              overlay.privacy.faceBlur
                ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                : "border-[#E4E4E7] bg-white text-[#111113] hover:bg-[#F4F4F5]"
            }`}
          >
            <span>محو صورت</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            disabled={!sourceImage && !isWebcamActive}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#F4F4F5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Contextual sub-bar for Pins or Brush mode */}
      {viewMode === "pins" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2.5 text-xs text-[#52525B]">
          <span>
            نقاط طلایی را روی عکس بکشید تا بینی، گونه، لب، غبغب، سینه، کمر و باسن دقیقاً منطبق شوند.
          </span>
          <button
            type="button"
            onClick={onResetPins}
            className="inline-flex items-center gap-1 font-medium text-[#111113] hover:text-[#B83254] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>بازنشانی نقاط</span>
          </button>
        </div>
      )}

      {viewMode === "brush" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2.5 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-[#52525B]">نوع پوشش:</span>
            <div className="inline-flex items-center gap-1 rounded-md bg-[#EAEAEF] p-0.5">
              <button
                type="button"
                onClick={() => onManualMaskModeChange("pixelate")}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  manualMaskMode === "pixelate"
                    ? "bg-white text-[#111113] shadow-sm"
                    : "text-[#52525B]"
                }`}
              >
                پیکسلی
              </button>
              <button
                type="button"
                onClick={() => onManualMaskModeChange("blur")}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  manualMaskMode === "blur"
                    ? "bg-white text-[#111113] shadow-sm"
                    : "text-[#52525B]"
                }`}
              >
                محو نرم
              </button>
            </div>
            <label className="flex items-center gap-2 text-[#52525B]" dir="ltr">
              <input
                type="range"
                min={18}
                max={120}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-24 accent-[#111113]"
              />
              <span className="font-mono tabular-nums text-[#111113]">
                {brushSize}px
              </span>
            </label>
          </div>
          <button
            type="button"
            onClick={onClearManualMask}
            className="inline-flex items-center gap-1 font-medium text-[#B83254] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>پاک کردن قلم</span>
          </button>
        </div>
      )}

      {webcamError && (
        <div className="rounded-lg border border-[#B83254]/25 bg-[#B83254]/5 px-4 py-2.5 text-xs text-[#9E2746]">
          {webcamError}
        </div>
      )}

      {/* Main Viewport Stage */}
      <div className="rounded-xl border border-[#E4E4E7] bg-white p-3 sm:p-4">
        {sourceError ? (
          <div className="flex aspect-[3/4] max-h-[640px] w-full flex-col items-center justify-center rounded-lg bg-[#F4F4F5] px-6 text-center">
            <p className="text-sm font-medium text-[#111113]">{sourceError}</p>
            <button
              type="button"
              onClick={() => onSelectSample(SAMPLE_PORTRAITS[0].id)}
              className="mt-4 rounded-lg bg-[#111113] px-4 py-2 text-xs font-medium text-white hover:bg-[#27272A] transition-colors cursor-pointer"
            >
              بازگشت به نمونه پیش‌فرض
            </button>
          </div>
        ) : viewMode === "side" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative overflow-hidden rounded-lg bg-[#F4F4F5] aspect-[3/4] max-h-[620px]">
              <canvas
                ref={originalCanvasRef}
                aria-label="تصویر اصلی"
                className={`h-full w-full object-cover block ${
                  isWebcamActive ? "-scale-x-100" : ""
                }`}
              />
              <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                اصلی
              </span>
            </div>
            <div className="relative overflow-hidden rounded-lg bg-[#F4F4F5] aspect-[3/4] max-h-[620px]">
              <canvas
                ref={processedCanvasRef}
                aria-label="تصویر ویرایش‌شده"
                className={`h-full w-full object-cover block ${
                  isWebcamActive ? "-scale-x-100" : ""
                }`}
              />
              <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                {activeProfileName || "ویرایش‌شده"}
              </span>
            </div>
          </div>
        ) : viewMode === "split" ? (
          <div
            dir="ltr"
            className="relative mx-auto flex min-h-[380px] w-full items-center justify-center rounded-lg bg-[#F4F4F5] p-2 sm:p-3"
          >
            <div ref={sliderContainerRef} className="w-full" />
            <span className="pointer-events-none absolute bottom-5 left-5 rounded bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              قبل
            </span>
            <span className="pointer-events-none absolute bottom-5 right-5 rounded bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              بعد
            </span>
          </div>
        ) : viewMode === "pins" || viewMode === "brush" ? (
          <div className="flex justify-center rounded-lg bg-[#F4F4F5] p-2 sm:p-3">
            <div
              ref={interactiveWrapRef}
              dir="ltr"
              onPointerDown={(e) => {
                if (viewMode !== "brush") return;
                isPaintingRef.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                paintAtEvent(e);
              }}
              onPointerMove={(e) => {
                if (viewMode === "brush" && isPaintingRef.current) {
                  paintAtEvent(e);
                }
              }}
              onPointerUp={() => {
                isPaintingRef.current = false;
              }}
              className={`relative inline-block overflow-hidden rounded-lg touch-none select-none ${
                viewMode === "brush" ? "cursor-crosshair" : ""
              }`}
            >
              <canvas
                ref={processedCanvasRef}
                aria-label="بوم ویرایش تعاملی"
                className={`block max-h-[640px] w-auto max-w-full ${
                  isWebcamActive ? "-scale-x-100" : ""
                }`}
              />

              {/* Draggable Anatomical Pins */}
              {viewMode === "pins" &&
                PIN_LABELS.map((def) => {
                  const pt = pins[def.key];
                  if (def.isPair) {
                    const spread = pt.spread ?? 0.08;
                    return (
                      <React.Fragment key={def.key}>
                        {(["left", "right"] as const).map((side) => {
                          const leftPct =
                            (side === "left" ? pt.x - spread : pt.x + spread) *
                            100;
                          return (
                            <button
                              key={`${def.key}-${side}`}
                              type="button"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setDraggingPin({ key: def.key, side });
                              }}
                              style={{
                                left: `${leftPct}%`,
                                top: `${pt.y * 100}%`,
                              }}
                              title={def.label}
                              className="group absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0B0B0F] bg-[#D4AF37] shadow-md cursor-grab active:cursor-grabbing"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#0B0B0F]" />
                              {side === "right" && (
                                <span className="pointer-events-none absolute -top-6 whitespace-nowrap rounded bg-[#0B0B0F]/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                  {def.label}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </React.Fragment>
                    );
                  }
                  return (
                    <button
                      key={def.key}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDraggingPin({ key: def.key, side: "center" });
                      }}
                      style={{
                        left: `${pt.x * 100}%`,
                        top: `${pt.y * 100}%`,
                      }}
                      title={def.label}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0B0B0F] bg-[#D4AF37] shadow-md cursor-grab active:cursor-grabbing"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0B0B0F]" />
                      <span className="pointer-events-none absolute -top-6 whitespace-nowrap rounded bg-[#0B0B0F]/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {def.label}
                      </span>
                    </button>
                  );
                })}

              {/* Draggable handles for enabled accessories & eye lenses */}
              {viewMode === "pins" && overlay.lens.colorId !== "none" && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingAccessory("lens");
                  }}
                  style={{
                    left: `${overlay.lens.x * 100}%`,
                    top: `${overlay.lens.y * 100}%`,
                  }}
                  title="جایگاه لنز چشم"
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0B0B0F] bg-[#5AA9E6] shadow-md cursor-grab active:cursor-grabbing"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  <span className="pointer-events-none absolute -top-6 whitespace-nowrap rounded bg-[#0B0B0F]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#EAD9B7]">
                    لنز چشم
                  </span>
                </button>
              )}

              {viewMode === "pins" &&
                ACCESSORY_META.filter((m) => overlay.accessories[m.id]?.enabled).map(
                  (meta) => {
                    const item = overlay.accessories[meta.id];
                    return (
                      <button
                        key={`acc-${meta.id}`}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDraggingAccessory(meta.id);
                        }}
                        style={{
                          left: `${item.x * 100}%`,
                          top: `${item.y * 100}%`,
                        }}
                        title={meta.labelFa}
                        className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#EAD9B7] bg-[#1C1611] shadow-md cursor-grab active:cursor-grabbing"
                      >
                        <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />
                        <span className="pointer-events-none absolute -top-6 whitespace-nowrap rounded bg-[#0B0B0F]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#EAD9B7]">
                          {meta.labelFa}
                        </span>
                      </button>
                    );
                  }
                )}
            </div>
          </div>
        ) : (
          <div className="relative mx-auto w-full max-w-[560px] overflow-hidden rounded-lg bg-[#F4F4F5] aspect-[3/4] max-h-[660px]">
            <canvas
              ref={originalCanvasRef}
              aria-label="تصویر اصلی"
              className={`h-full w-full object-cover block ${
                isWebcamActive ? "-scale-x-100" : ""
              }`}
            />
            <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              تصویر اصلی
            </span>
          </div>
        )}

        {/* Quiet Metadata + Sample Selector Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#F4F4F5] pt-3">
          <div className="flex items-center gap-2 text-xs text-[#52525B]">
            <span>{activeProfileName || "پیش‌نویس فعلی"}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isWebcamActive
                ? "ورودی زنده دوربین"
                : activeSampleId
                ? SAMPLE_PORTRAITS.find((s) => s.id === activeSampleId)?.note ||
                  "نمونه استودیو"
                : "تصویر آپلودشده"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#71717A] ml-1">نمونه‌ها:</span>
            {SAMPLE_PORTRAITS.map((sample) => {
              const active = !isWebcamActive && activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample.id)}
                  className={`flex items-center gap-2 rounded-md border px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "border-[#111113] bg-[#111113] text-white"
                      : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#A1A1AA] hover:text-[#111113]"
                  }`}
                >
                  <img
                    src={sample.src}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="h-5 w-4 rounded-[2px] object-cover"
                  />
                  <span>{sample.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <video ref={videoRef} playsInline muted className="hidden" />
    </section>
  );
};
