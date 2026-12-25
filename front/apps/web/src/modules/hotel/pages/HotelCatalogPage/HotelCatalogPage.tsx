'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from '@/shared/navigation';
import { Loader2 } from 'lucide-react';
import { hotelApi } from '../../api/hotelApi';
import { Hotel } from '@toursales/types';
import { HotelHeroBanner } from './components/HotelHeroBanner/HotelHeroBanner';
import { HotelFilterSidebar } from './components/HotelFilterSidebar/HotelFilterSidebar';
import { HotelResultsBar } from './components/HotelResultsBar/HotelResultsBar';
import { HotelCard } from './components/HotelCard/HotelCard';
import { HotelEmptyState } from './components/HotelEmptyState/HotelEmptyState';
import './HotelCatalogPage.css';

export const HotelCatalogPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [keyword, setKeyword] = useState(searchParams.get('q') || '');
  const [debouncedKeyword, setDebouncedKeyword] = useState(searchParams.get('q') || '');
  const [selectedCity, setSelectedCity] = useState(searchParams.get('city') || 'Bütün Şəhərlər');
  const [selectedStars, setSelectedStars] = useState<number[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [checkIn, setCheckIn] = useState(
    searchParams.get('checkIn') || searchParams.get('date') || ''
  );
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || '');
  const [guests, setGuests] = useState(
    searchParams.get('guests') || searchParams.get('pax') || ''
  );
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [allowDepositOnly, setAllowDepositOnly] = useState(false);
  const [allowInstallmentsOnly, setAllowInstallmentsOnly] = useState(false);
  const [sortBy, setSortBy] = useState(searchParams.get('sortBy') || searchParams.get('sort') || 'popular');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const fetchHotels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams: Record<string, any> = {
        limit: 20,
      };

      if (debouncedKeyword.trim()) queryParams.q = debouncedKeyword.trim();
      if (selectedCity && selectedCity !== 'Bütün Şəhərlər') queryParams.city = selectedCity;
      if (selectedStars.length > 0) queryParams.starRating = selectedStars.join(',');
      if (selectedCategory) queryParams.category = selectedCategory;
      if (allowDepositOnly) queryParams.allowDeposit = true;
      if (allowInstallmentsOnly) queryParams.allowInstallments = true;
      if (checkIn) queryParams.checkIn = checkIn;
      if (checkOut) queryParams.checkOut = checkOut;
      if (guests) queryParams.adults = Number(guests);
      if (minPrice) queryParams.minPrice = minPrice;
      if (maxPrice) queryParams.maxPrice = maxPrice;
      if (selectedAmenities.length > 0) queryParams.amenities = selectedAmenities.join(',');
      if (sortBy) queryParams.sortBy = sortBy;

      const data = await hotelApi.searchHotels(queryParams);
      const hotelList = Array.isArray(data) ? data : (data?.hotels || []);
      setHotels(hotelList);
    } catch {
      setError('Otellər yüklənərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.');
    } finally {
      setLoading(false);
    }
  }, [
    debouncedKeyword,
    selectedCity,
    selectedStars,
    selectedCategory,
    allowDepositOnly,
    allowInstallmentsOnly,
    checkIn,
    checkOut,
    guests,
    minPrice,
    maxPrice,
    selectedAmenities,
    sortBy,
  ]);

  useEffect(() => {
    fetchHotels();
  }, [fetchHotels]);

  const handleResetFilters = () => {
    setKeyword('');
    setSelectedCity('Bütün Şəhərlər');
    setSelectedStars([]);
    setSelectedCategory('');
    setCheckIn('');
    setCheckOut('');
    setGuests('');
    setMinPrice('');
    setMaxPrice('');
    setSelectedAmenities([]);
    setAllowDepositOnly(false);
    setAllowInstallmentsOnly(false);
    setSortBy('popular');
  };

  const activeFilterCount =
    (keyword.trim() ? 1 : 0) +
    (selectedCity && selectedCity !== 'Bütün Şəhərlər' ? 1 : 0) +
    (selectedCategory ? 1 : 0) +
    selectedStars.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    selectedAmenities.length +
    (allowDepositOnly ? 1 : 0) +
    (allowInstallmentsOnly ? 1 : 0) +
    (checkIn ? 1 : 0) +
    (checkOut ? 1 : 0) +
    (guests ? 1 : 0);

  return (
    <div className="web-hotel-catalog-page">
      {/* Hero Banner & Search Console (Simple & Icon-free) */}
      <HotelHeroBanner
        filters={{
          keyword,
          city: selectedCity,
          category: selectedCategory,
          checkIn,
          checkOut,
          guests
        }}
        onFilterChange={(newFilters) => {
          if (newFilters.keyword !== undefined) setKeyword(newFilters.keyword);
          if (newFilters.city !== undefined) setSelectedCity(newFilters.city);
          if (newFilters.category !== undefined) setSelectedCategory(newFilters.category);
          if (newFilters.checkIn !== undefined) setCheckIn(newFilters.checkIn);
          if (newFilters.checkOut !== undefined) setCheckOut(newFilters.checkOut);
          if (newFilters.guests !== undefined) setGuests(newFilters.guests);
        }}
        onSearch={fetchHotels}
        onReset={handleResetFilters}
        selectedCity={selectedCity}
        onCitySelect={(city) => {
          setSelectedCity(city);
        }}
      />

      {/* Main Layout Grid */}
      <div className="web-hotel-layout-grid">
        {/* Filter Sidebar (Simple & Minimalist) */}
        <HotelFilterSidebar
          filters={{
            selectedStars,
            minPrice,
            maxPrice,
            selectedAmenities,
            allowDepositOnly,
            allowInstallmentsOnly,
          }}
          onChange={(newFilters) => {
            if (newFilters.selectedStars !== undefined) setSelectedStars(newFilters.selectedStars);
            if (newFilters.minPrice !== undefined) setMinPrice(newFilters.minPrice);
            if (newFilters.maxPrice !== undefined) setMaxPrice(newFilters.maxPrice);
            if (newFilters.selectedAmenities !== undefined) setSelectedAmenities(newFilters.selectedAmenities);
            if (newFilters.allowDepositOnly !== undefined) setAllowDepositOnly(newFilters.allowDepositOnly);
            if (newFilters.allowInstallmentsOnly !== undefined) setAllowInstallmentsOnly(newFilters.allowInstallmentsOnly);
          }}
          onReset={handleResetFilters}
          totalResults={hotels.length}
        />

        {/* Results Area */}
        <section className="web-hotel-results-area">
          {/* Results Bar & Sorting */}
          <HotelResultsBar
            totalResults={hotels.length}
            sortBy={sortBy}
            onSortChange={(newSort) => setSortBy(newSort)}
            activeFilterCount={activeFilterCount}
            onResetFilters={handleResetFilters}
          />

          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
              <Loader2 size={36} className="animate-spin" color="#2563eb" />
            </div>
          ) : error ? (
            <div className="web-catalog-error-state">{error}</div>
          ) : hotels.length === 0 ? (
            <HotelEmptyState
              onReset={handleResetFilters}
              searchQuery={keyword}
              selectedCity={selectedCity}
            />
          ) : (
            <div className="web-hotel-cards-grid">
              {hotels.map((hotel) => (
                <HotelCard key={hotel.id} hotel={hotel} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
