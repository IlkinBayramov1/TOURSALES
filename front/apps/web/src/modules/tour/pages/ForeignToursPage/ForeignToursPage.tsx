'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from '@/shared/navigation';
import { Pagination, Spinner } from '@toursales/ui';
import { TourFilterParams } from '@toursales/types';
import { useTours } from '../../hooks/useTours';
import { TourGridList } from '../TourCatalogPage/components/TourGridList/TourGridList';
import { ForeignHeroBanner } from './components/ForeignHeroBanner/ForeignHeroBanner';
import { ForeignFilterSidebar } from './components/ForeignFilterSidebar/ForeignFilterSidebar';
import { ForeignResultsBar } from './components/ForeignResultsBar/ForeignResultsBar';
import { ForeignEmptyState } from './components/ForeignEmptyState/ForeignEmptyState';
import './ForeignToursPage.css';

const parseCountryParam = (param: string | null): string[] => {
  if (!param) return [];
  return param
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const ForeignToursPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Hero & Search States
  const [keyword, setKeyword] = useState(searchParams.get('q') || '');
  const [debouncedKeyword, setDebouncedKeyword] = useState(searchParams.get('q') || '');
  const [startDate, setStartDate] = useState(searchParams.get('startDate') || '');

  // Sidebar & URL Country Sync States
  const [selectedCountries, setSelectedCountries] = useState<string[]>(() =>
    parseCountryParam(searchParams.get('country'))
  );
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [selectedDurations, setSelectedDurations] = useState<string[]>([]);
  const [selectedHotelCategories, setSelectedHotelCategories] = useState<string[]>([]);
  const [flightOnly, setFlightOnly] = useState(false);
  const [visaFree, setVisaFree] = useState(false);
  const [allowDeposit, setAllowDeposit] = useState(false);
  const [allowInstallments, setAllowInstallments] = useState(false);

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState<string>(searchParams.get('sortBy') || 'newest');
  const [page, setPage] = useState<number>(1);

  // Sync URL ?country= parameter when changed externally
  useEffect(() => {
    const fromUrl = parseCountryParam(searchParams.get('country'));
    if (fromUrl.join(',') !== selectedCountries.join(',')) {
      setSelectedCountries(fromUrl);
      setPage(1);
    }
  }, [searchParams]);

  // 350ms debounced keyword search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword);
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const syncCountryUrl = (countries: string[]) => {
    const next = new URLSearchParams(searchParams);
    if (countries.length > 0) {
      next.set('country', countries.join(','));
    } else {
      next.delete('country');
    }
    setSearchParams(next, { replace: true });
  };

  const handleCountriesChange = (countries: string[]) => {
    setSelectedCountries(countries);
    setPage(1);
    syncCountryUrl(countries);
  };

  const handleQuickCountrySelect = (countryId: string) => {
    if (!countryId) {
      handleCountriesChange([]);
      return;
    }
    const isAlreadySingle =
      selectedCountries.length === 1 && selectedCountries[0] === countryId;
    handleCountriesChange(isAlreadySingle ? [] : [countryId]);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setDebouncedKeyword('');
    setStartDate('');
    setSelectedCountries([]);
    syncCountryUrl([]);
    setMinPrice('');
    setMaxPrice('');
    setSelectedDurations([]);
    setSelectedHotelCategories([]);
    setFlightOnly(false);
    setVisaFree(false);
    setAllowDeposit(false);
    setAllowInstallments(false);
    setSortBy('newest');
    setPage(1);
  };

  const queryParams = useMemo(() => {
    const params: Record<string, unknown> = {
      type: 'FOREIGN',
      page,
      limit: 12,
    };

    if (selectedCountries.length > 0) params.regions = selectedCountries.join(',');
    if (debouncedKeyword.trim()) params.search = debouncedKeyword.trim();
    if (startDate) params.startDate = startDate;
    if (minPrice) params.minPrice = Number(minPrice);
    if (maxPrice) params.maxPrice = Number(maxPrice);
    if (selectedDurations.length > 0) {
      params.durations = selectedDurations.join(',');
      if (selectedDurations.length === 1) {
        params.duration = selectedDurations[0];
      }
    }
    if (selectedHotelCategories.length > 0) {
      params.hotelCategories = selectedHotelCategories.join(',');
    }
    if (flightOnly) params.flightOnly = true;
    if (visaFree) params.visaFree = true;
    if (allowDeposit) params.allowDeposit = true;
    if (allowInstallments) params.allowInstallments = true;
    if (sortBy) params.sortBy = sortBy;

    return params as TourFilterParams;
  }, [
    page,
    selectedCountries,
    debouncedKeyword,
    startDate,
    minPrice,
    maxPrice,
    selectedDurations,
    selectedHotelCategories,
    flightOnly,
    visaFree,
    allowDeposit,
    allowInstallments,
    sortBy,
  ]);

  const { tours, meta, loading, error, refetch } = useTours(queryParams);

  const totalResults = meta?.total || tours.length;

  const activeFilterCount =
    (keyword.trim() ? 1 : 0) +
    (startDate ? 1 : 0) +
    selectedCountries.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    selectedDurations.length +
    selectedHotelCategories.length +
    (flightOnly ? 1 : 0) +
    (visaFree ? 1 : 0) +
    (allowDeposit ? 1 : 0) +
    (allowInstallments ? 1 : 0);

  return (
    <div className="web-foreign-catalog-page">
      <ForeignHeroBanner
        filters={{ keyword, startDate }}
        onFilterChange={(newFilters) => {
          if (newFilters.keyword !== undefined) setKeyword(newFilters.keyword);
          if (newFilters.startDate !== undefined) {
            setStartDate(newFilters.startDate);
            setPage(1);
          }
        }}
        onSearch={() => refetch(queryParams)}
        onReset={handleResetFilters}
        selectedCountries={selectedCountries}
        onCountrySelect={handleQuickCountrySelect}
        hasActiveFilters={activeFilterCount > 0}
      />

      <div className="web-foreign-layout-grid">
        <ForeignFilterSidebar
          filters={{
            selectedCountries,
            minPrice,
            maxPrice,
            selectedDurations,
            selectedHotelCategories,
            flightOnly,
            visaFree,
            allowDeposit,
            allowInstallments,
          }}
          onChange={(newFilters) => {
            if (newFilters.selectedCountries !== undefined) {
              handleCountriesChange(newFilters.selectedCountries);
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
            if (newFilters.selectedHotelCategories !== undefined) {
              setSelectedHotelCategories(newFilters.selectedHotelCategories);
              setPage(1);
            }
            if (newFilters.flightOnly !== undefined) {
              setFlightOnly(newFilters.flightOnly);
              setPage(1);
            }
            if (newFilters.visaFree !== undefined) {
              setVisaFree(newFilters.visaFree);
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
          }}
          onReset={handleResetFilters}
          totalResults={totalResults}
        />

        <section className="web-foreign-results-area">
          <ForeignResultsBar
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
            <div className="web-foreign-loading">
              <Spinner size="lg" />
              <p>Xarici turlar axtarılır...</p>
            </div>
          ) : error ? (
            <div className="web-foreign-error">{error}</div>
          ) : tours.length === 0 ? (
            <ForeignEmptyState
              onReset={handleResetFilters}
              selectedCountry={selectedCountries.join(', ')}
              searchQuery={keyword}
            />
          ) : (
            <>
              <TourGridList tours={tours} />
              {meta && meta.totalPages > 1 && (
                <div className="web-foreign-pagination-wrap">
                  <Pagination
                    currentPage={meta.page}
                    totalPages={meta.totalPages}
                    onPageChange={(nextPage) => setPage(nextPage)}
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
