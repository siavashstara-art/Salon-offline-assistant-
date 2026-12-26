import React, { useEffect, useRef } from "react";
import { BeautyParams } from "../lib/beautyProfile";
import { renderBeautyToCanvas } from "../lib/beautyEngine";

interface ProfileThumbnailProps {
  sourceImage: HTMLImageElement | null;
  params: BeautyParams;
  alt: string;
  className?: string;
}

export const ProfileThumbnail: React.FC<ProfileThumbnailProps> = ({
  sourceImage,
  params,
  alt,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage) return;
    const id = window.requestAnimationFrame(() => {
      renderBeautyToCanvas(sourceImage, canvas, params, 320);
    });
    return () => window.cancelAnimationFrame(id);
  }, [sourceImage, params]);

  return (
    <div
      className={`relative overflow-hidden bg-[#ECECEE] ${className}`}
    >
      {sourceImage ? (
        <canvas
          ref={canvasRef}
          aria-label={alt}
          className="h-full w-full object-cover block"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs text-[#71717A]">
          در حال آماده‌سازی...
        </div>
      )}
    </div>
  );
};
