const getInternalApiBase = (): string => {
  const configured =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:5000/api/v1';
  const clean = configured.replace(/\/+$/, '');
  return clean.endsWith('/api/v1') ? clean : `${clean}/api/v1`;
};

async function fetchPublicJson<T = any>(path: string, revalidateSeconds = 60): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${getInternalApiBase()}${path}`, {
      signal: controller.signal,
      next: { revalidate: revalidateSeconds },
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data !== undefined ? json.data : json) as T;
  } catch {
    return null;
  }
}

export async function fetchServerTour(id: string): Promise<any | null> {
  if (!id) return null;
  const payload = await fetchPublicJson<any>(`/tours/${encodeURIComponent(id)}`, 30);
  if (!payload) return null;
  return payload.tour || payload;
}

export async function fetchServerHotel(id: string): Promise<any | null> {
  if (!id) return null;
  const payload = await fetchPublicJson<any>(`/hotels/${encodeURIComponent(id)}`, 60);
  if (!payload) return null;
  return payload.hotel || payload;
}

export async function fetchServerBlogPost(slug: string): Promise<any | null> {
  if (!slug) return null;
  const payload = await fetchPublicJson<any>(`/common/blogs/${encodeURIComponent(slug)}`, 120);
  if (!payload) return null;
  return payload.post || payload;
}

export async function fetchServerSitemapCatalog(): Promise<{
  tours: Array<{ id: string; updatedAt?: string }>;
  hotels: Array<{ id: string; updatedAt?: string }>;
  posts: Array<{ slug: string; updatedAt?: string }>;
}> {
  const [toursRaw, hotelsRaw, postsRaw] = await Promise.all([
    fetchPublicJson<any>('/tours?limit=100', 300),
    fetchPublicJson<any>('/hotels?limit=100', 300),
    fetchPublicJson<any>('/common/blogs?limit=100', 300),
  ]);

  const toursList = Array.isArray(toursRaw?.tours)
    ? toursRaw.tours
    : Array.isArray(toursRaw)
      ? toursRaw
      : [];
  const hotelsList = Array.isArray(hotelsRaw?.hotels)
    ? hotelsRaw.hotels
    : Array.isArray(hotelsRaw)
      ? hotelsRaw
      : [];
  const postsList = Array.isArray(postsRaw?.posts)
    ? postsRaw.posts
    : Array.isArray(postsRaw)
      ? postsRaw
      : [];

  return {
    tours: toursList.filter((t: any) => t?.id),
    hotels: hotelsList.filter((h: any) => h?.id),
    posts: postsList.filter((p: any) => p?.slug),
  };
}

export function extractFirstMediaUrl(rawImages: unknown): string | undefined {
  if (!rawImages) return undefined;
  let arr: string[] = [];
  if (Array.isArray(rawImages)) {
    arr = rawImages.filter((x): x is string => typeof x === 'string');
  } else if (typeof rawImages === 'string') {
    const trimmed = rawImages.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          arr = parsed.filter((x): x is string => typeof x === 'string');
        }
      } catch {
        arr = [];
      }
    } else if (trimmed) {
      arr = [trimmed];
    }
  }
  const first = arr[0]?.trim();
  if (!first) return undefined;
  if (first.startsWith('http://') || first.startsWith('https://')) return first;
  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${siteBase}${first.startsWith('/') ? '' : '/'}${first}`;
}
