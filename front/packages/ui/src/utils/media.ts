/**
 * Resolves uploaded media paths (e.g. `/public/uploads/...`, `/uploads/...`)
 * against the configured backend API origin so images load identically across
 * Web, Vendor, and Admin portals in both dev and production.
 */
export function getMediaOrigin(): string {
  const rawApiUrl =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_URL) ||
    'http://localhost:5000/api/v1';

  return rawApiUrl.replace(/\/api\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function resolveMediaUrl(url?: string | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const origin = getMediaOrigin();

  // Rewrite legacy localhost:5000 absolute URLs if deployed to another API origin
  if (/^https?:\/\/(localhost|127\.0\.0\.1):5000(\/|$)/i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5000/i, origin);
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${origin}${normalizedPath}`;
}

export function extractImageList(images: unknown, fallbackList: string[] = []): string[] {
  let list: string[] = [];

  if (Array.isArray(images)) {
    list = images.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  } else if (typeof images === 'string' && images.trim()) {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) {
        list = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      } else if (typeof parsed === 'string' && parsed.trim()) {
        list = [parsed];
      }
    } catch {
      list = [images.trim()];
    }
  }

  const resolved = list.map((item) => resolveMediaUrl(item)).filter(Boolean);
  return resolved.length > 0 ? resolved : fallbackList;
}
