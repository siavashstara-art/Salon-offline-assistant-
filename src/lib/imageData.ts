/**
 * Convert an HTMLImageElement or File into a compact base64 JPEG payload
 * suitable for server-side image editing endpoints.
 */
export interface Base64ImagePayload {
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  previewUrl: string;
}

export function imageElementToPayload(
  img: HTMLImageElement,
  maxDim = 1024
): Base64ImagePayload {
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 1) * scale));
  const h = Math.max(1, Math.round((img.height || 1) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("خطا در آماده‌سازی تصویر.");
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  const data = dataUrl.split(",")[1] || "";
  return {
    data,
    mimeType: "image/jpeg",
    previewUrl: dataUrl,
  };
}

export async function fileToPayload(
  file: File,
  maxDim = 1024
): Promise<Base64ImagePayload> {
  if (!file.type.startsWith("image/")) {
    throw new Error("لطفاً یک فایل تصویری معتبر انتخاب کنید.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("خواندن تصویر ناموفق بود."));
      el.src = objectUrl;
    });
    return imageElementToPayload(img, maxDim);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
