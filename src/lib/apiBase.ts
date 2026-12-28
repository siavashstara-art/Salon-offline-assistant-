/**
 * Resolves API endpoint URLs using VITE_API_BASE_URL when running as a Capacitor
 * Android app or against a remote backend. Falls back to relative same-origin paths
 * when VITE_API_BASE_URL is not configured.
 */
export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim();
  return raw.replace(/\/+$/, "");
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
