'use client';

import { useSearchParams } from '@/shared/navigation';
import { TourFilterParams, TourType, findAzRegion } from '@toursales/types';

const parseRegionsList = (raw?: string | string[] | null): string[] => {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(',');
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of items) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const canonical = findAzRegion(trimmed)?.code || trimmed;
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(canonical);
    }
  }

  return result;
};

export const useCatalogFilters = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const rawRegionParam = searchParams.get('regions') || searchParams.get('region');
  const parsedRegions = parseRegionsList(rawRegionParam);
  const regionsParam = parsedRegions.length > 0 ? parsedRegions.join(',') : undefined;

  const filters: TourFilterParams = {
    search: searchParams.get('search') || searchParams.get('q') || undefined,
    type: (searchParams.get('type') as TourType) || undefined,
    category: searchParams.get('category') || undefined,
    transportType: searchParams.get('transportType') || undefined,
    companyId: searchParams.get('companyId') || undefined,
    region: parsedRegions.length === 1 ? parsedRegions[0] : undefined,
    regions: regionsParam,
    startDate: searchParams.get('date') || searchParams.get('startDate') || undefined,
    rating: searchParams.get('rating') ? Number(searchParams.get('rating')) : undefined,
    minPrice: searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : undefined,
    maxPrice: searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined,
    sortBy: (searchParams.get('sortBy') as any) || undefined,
    page: searchParams.get('page') ? Number(searchParams.get('page')) : 1,
    limit: 12,
  };

  const updateFilters = (newFilters: TourFilterParams) => {
    const params = new URLSearchParams();
    if (newFilters.search) params.set('search', newFilters.search);
    if (newFilters.type) {
      params.set('type', newFilters.type);
      if (newFilters.category) params.set('category', newFilters.category);
    }
    if (newFilters.transportType) params.set('transportType', newFilters.transportType);
    if (newFilters.companyId) params.set('companyId', newFilters.companyId);

    const nextRegions =
      newFilters.regions !== undefined
        ? parseRegionsList(newFilters.regions)
        : parseRegionsList(newFilters.region);
    if (nextRegions.length === 1) {
      params.set('region', nextRegions[0]);
    } else if (nextRegions.length > 1) {
      params.set('regions', nextRegions.join(','));
    }

    if (newFilters.startDate) params.set('date', newFilters.startDate);
    if (newFilters.rating) params.set('rating', String(newFilters.rating));
    if (newFilters.minPrice !== undefined && newFilters.minPrice !== null) {
      params.set('minPrice', newFilters.minPrice.toString());
    }
    if (newFilters.maxPrice !== undefined && newFilters.maxPrice !== null) {
      params.set('maxPrice', newFilters.maxPrice.toString());
    }
    if (newFilters.sortBy) params.set('sortBy', newFilters.sortBy);
    if (newFilters.page && newFilters.page > 1) params.set('page', newFilters.page.toString());
    setSearchParams(params);
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  return { filters, updateFilters, resetFilters };
};
