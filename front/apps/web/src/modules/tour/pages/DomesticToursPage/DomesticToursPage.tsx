'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from '@/shared/navigation';
import { Spinner, Pagination } from '@toursales/ui';
import { TourFilterParams, findAzRegion, getAzRegionLabel } from '@toursales/types';
import { useTours } from '../../hooks/useTours';
import { TourGridList } from '../TourCatalogPage/components/TourGridList/TourGridList';
import { DomesticHeroBanner } from './components/DomesticHeroBanner/DomesticHeroBanner';
import { DomesticFilterSidebar } from './components/DomesticFilterSidebar/DomesticFilterSidebar';
import { DomesticResultsBar, DomesticSortOption } from './components/DomesticResultsBar/DomesticResultsBar';
import { DomesticEmptyState } from './components/DomesticEmptyState/DomesticEmptyState';
import './DomesticToursPage.css';

const parseRegionsParam = (param: string | null): string[] => {
  if (!param) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of param.split(',')) {
    const trimmed = raw.trim();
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

const getUrlRegionParam = (params: URLSearchParams): string | null =>
  params.get('region') || params.get('regions');

export const DomesticToursPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState<string>(searchParams.get('q') || '');
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>(searchParams.get('q') || '');
  const [startDate, setStartDate] = useState<string>(searchParams.get('date') || '');
  const [selectedRegions, setSelectedRegions] = useState<string[]>(() =>
    parseRegionsParam(getUrlRegionParam(searchParams))
  );
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [selectedDurations, setSelectedDurations] = useState<string[]>([]);
  const [selectedTransportTypes, setSelectedTransportTypes] = useState<string[]>([]);
  const [allowDeposit, setAllowDeposit] = useState<boolean>(false);
  const [allowInstallments, setAllowInstallments] = useState<boolean>(false);
  const [minRating, setMinRating] = useState<number | undefined>(undefined);
  const [sortBy, setSortBy] = useState<DomesticSortOption>('newest');
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword);
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const urlRegions = parseRegionsParam(getUrlRegionParam(searchParams));
    if (urlRegions.join(',') !== selectedRegions.join(',')) {
      setSelectedRegions(urlRegions);
      setPage(1);
    }
  }, [searchParams]);

  const syncRegionsToUrl = (nextRegions: string[]) => {
    const normalized = parseRegionsParam(nextRegions.join(','));
    setSelectedRegions(normalized);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    next.delete('regions');
    if (normalized.length > 0) {
      next.set('region', normalized.join(','));
    } else {
      next.delete('region');
    }
    setSearchParams(next, { replace: true });
  };

  const handleQuickRegionSelect = (regionId: string) => {
    if (!regionId) {
      syncRegionsToUrl([]);
      return;
    }
    const isAlreadySingle =
      selectedRegions.length === 1 &&
      selectedRegions[0].toLowerCase() === regionId.toLowerCase();
    syncRegionsToUrl(isAlreadySingle ? [] : [regionId]);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setDebouncedKeyword('');
    setStartDate('');
    syncRegionsToUrl([]);
    setMinPrice('');
    setMaxPrice('');
    setSelectedDurations([]);
    setSelectedTransportTypes([]);
    setAllowDeposit(false);
    setAllowInstallments(false);
    setMinRating(undefined);
    setSortBy('newest');
    setPage(1);
  };

  const queryParams = useMemo<TourFilterParams>(() => {
    const params: TourFilterParams = {
      type: 'DOMESTIC',
      sortBy,
      page,
      limit: 12,
    };

    if (debouncedKeyword.trim()) params.search = debouncedKeyword.trim();
    if (startDate) params.startDate = startDate;
    if (selectedRegions.length === 1) {
      params.region = selectedRegions[0];
      params.regions = selectedRegions[0];
    } else if (selectedRegions.length > 1) {
      params.regions = selectedRegions.join(',');
    }
    if (minPrice) params.minPrice = Number(minPrice);
    if (maxPrice) params.maxPrice = Number(maxPrice);
    if (selectedDurations.length === 1) {
      params.duration = selectedDurations[0];
      params.durations = selectedDurations[0];
    } else if (selectedDurations.length > 1) {
      params.durations = selectedDurations.join(',');
    }
    if (selectedTransportTypes.length === 1) {
      params.transportType = selectedTransportTypes[0];
      params.transportTypes = selectedTransportTypes[0];
    } else if (selectedTransportTypes.length > 1) {
      params.transportTypes = selectedTransportTypes.join(',');
    }
    if (allowDeposit) params.allowDeposit = true;
    if (allowInstallments) params.allowInstallments = true;
    if (minRating !== undefined) params.minRating = minRating;

    return params;
  }, [
    debouncedKeyword,
    startDate,
    selectedRegions,
    minPrice,
    maxPrice,
    selectedDurations,
    selectedTransportTypes,
    allowDeposit,
    allowInstallments,
    minRating,
    sortBy,
    page,
  ]);

  const { tours, meta, loading, error, refetch } = useTours(queryParams);

  const totalResults = meta?.total ?? tours.length;

  const activeFilterCount =
    (keyword.trim() ? 1 : 0) +
    (startDate ? 1 : 0) +
    selectedRegions.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    selectedDurations.length +
    selectedTransportTypes.length +
    (allowDeposit ? 1 : 0) +
    (allowInstallments ? 1 : 0) +
    (minRating !== undefined ? 1 : 0);

  const heroSelectedRegion = selectedRegions.length === 1 ? selectedRegions[0] : '';

  return (
    <div className="web-domestic-catalog-page">
      <DomesticHeroBanner
        filters={{ keyword, startDate }}
        onFilterChange={(newFilters) => {
          if (newFilters.keyword !== undefined) setKeyword(newFilters.keyword);
          if (newFilters.startDate !== undefined) {
            setStartDate(newFilters.startDate);
            setPage(1);
          }
        }}
        onSearch={() => {
          setDebouncedKeyword(keyword);
          setPage(1);
          refetch({ ...queryParams, search: keyword.trim() || undefined, page: 1 });
        }}
        onReset={handleResetFilters}
        selectedRegion={heroSelectedRegion}
        selectedRegions={selectedRegions}
        onRegionSelect={handleQuickRegionSelect}
        hasActiveFilters={activeFilterCount > 0}
      />

      <div className="web-domestic-layout-grid">
        <DomesticFilterSidebar
          filters={{
            selectedRegions,
            minPrice,
            maxPrice,
            selectedDurations,
            selectedTransportTypes,
            allowDeposit,
            allowInstallments,
            minRating,
          }}
          onChange={(newFilters) => {
            if (newFilters.selectedRegions !== undefined) {
              syncRegionsToUrl(newFilters.selectedRegions);
            }
            if (newFilters.minPrice !== undefined) {
              setMinPrice(newFilters.minPrice);
              setPage(1);
            }
            if (newFilters.maxPrice !== undefined) {
              setMaxPrice(newFilters.maxPrice);
              setPage(1);
            }
            if (newFilters.selectedDurations !== undefined) {
              setSelectedDurations(newFilters.selectedDurations);
              setPage(1);
            }
            if (newFilters.selectedTransportTypes !== undefined) {
              setSelectedTransportTypes(newFilters.selectedTransportTypes);
              setPage(1);
            }
            if (newFilters.allowDeposit !== undefined) {
              setAllowDeposit(newFilters.allowDeposit);
              setPage(1);
            }
            if (newFilters.allowInstallments !== undefined) {
              setAllowInstallments(newFilters.allowInstallments);
              setPage(1);
            }
            if ('minRating' in newFilters) {
              setMinRating(newFilters.minRating);
              setPage(1);
            }
          }}
          onReset={handleResetFilters}
          totalResults={totalResults}
        />

        <section className="web-domestic-results-area">
          <DomesticResultsBar
            totalResults={totalResults}
            sortBy={sortBy}
            onSortChange={(newSort) => {
              setSortBy(newSort);
              setPage(1);
            }}
            activeFilterCount={activeFilterCount}
            onResetFilters={handleResetFilters}
          />

          {loading ? (
            <div className="web-domestic-loading">
              <Spinner size="lg" />
              <p>Daxili turlar yüklənir...</p>
            </div>
          ) : error ? (
            <div className="web-domestic-error-state">{error}</div>
          ) : tours.length === 0 ? (
            <DomesticEmptyState
              onReset={handleResetFilters}
              selectedRegion={selectedRegions.map((r) => getAzRegionLabel(r) || r).join(', ')}
              searchQuery={keyword}
            />
          ) : (
            <>
              <TourGridList tours={tours} />
              {meta && meta.totalPages > 1 && (
                <div className="web-domestic-pagination-wrap">
                  <Pagination
                    currentPage={meta.page}
                    totalPages={meta.totalPages}
                    onPageChange={(nextPage) => {
                      setPage(nextPage);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
