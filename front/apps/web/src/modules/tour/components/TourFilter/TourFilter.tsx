'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { SlidersHorizontal, RotateCcw, ChevronDown, Star, Search, X } from 'lucide-react';
import {
  TourFilterParams,
  TourType,
  CompanyPublic,
  AZ_REGIONS_CATALOG,
  AZ_REGION_GROUPS,
  findAzRegion,
  getAzRegionLabel,
} from '@toursales/types';
import { companyApi } from '@/modules/company/api/companyApi';
import { useCurrency } from '@/shared/context/CurrencyContext';
import './TourFilter.css';

interface TourFilterProps {
  filters: TourFilterParams;
  onChange: (newFilters: TourFilterParams) => void;
  onReset: () => void;
}

const FOREIGN_REGIONS = [
  { code: 'Georgia', label: 'Gürcüstan (Tbilisi/Batumi)' },
  { code: 'Turkey', label: 'Türkiyə (İstanbul/Antalya)' },
  { code: 'Europe', label: 'Avropa Turları' },
  { code: 'UAE', label: 'BƏƏ (Dubay)' },
  { code: 'Egypt', label: 'Misir' },
  { code: 'Russia', label: 'Rusiya' },
];

const parseFilterRegions = (filters: TourFilterParams): string[] => {
  const raw = filters.regions ?? filters.region;
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    const trimmed = item.trim();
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

const getRegionDisplayLabel = (code: string): string => {
  const foreign = FOREIGN_REGIONS.find((r) => r.code.toLowerCase() === code.toLowerCase());
  if (foreign) return foreign.label;
  return getAzRegionLabel(code) || code;
};

export const TourFilter: React.FC<TourFilterProps> = ({
  filters,
  onChange,
  onReset,
}) => {
  const { currency } = useCurrency();
  const [companies, setCompanies] = useState<CompanyPublic[]>([]);
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const [regionSearch, setRegionSearch] = useState('');

  useEffect(() => {
    setSearchInput(filters.search || '');
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if ((filters.search || '') !== searchInput) {
        onChange({ ...filters, search: searchInput.trim() || undefined, page: 1 });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let isMounted = true;
    companyApi.getPublicCompanies(30).then((data: CompanyPublic[]) => {
      if (isMounted) {
        setCompanies(data);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const selectedRegions = useMemo(() => parseFilterRegions(filters), [filters.region, filters.regions]);
  const selectedRegionKeys = useMemo(
    () => new Set(selectedRegions.map((r) => r.toLowerCase())),
    [selectedRegions]
  );

  const filteredDomesticGroups = useMemo(() => {
    if (filters.type === 'FOREIGN') return [];
    const q = regionSearch.trim().toLowerCase();
    const baseGroups =
      AZ_REGION_GROUPS.length > 0
        ? AZ_REGION_GROUPS
        : [{ group: 'Azərbaycan Bölgələri', options: AZ_REGIONS_CATALOG }];

    if (!q) return baseGroups;
    return baseGroups
      .map((grp) => ({
        ...grp,
        options: grp.options.filter(
          (item) =>
            item.nameAz.toLowerCase().includes(q) ||
            item.code.toLowerCase().includes(q) ||
            grp.group.toLowerCase().includes(q) ||
            (item.popularSpot || '').toLowerCase().includes(q) ||
            item.aliases.some((alias) => alias.toLowerCase().includes(q))
        ),
      }))
      .filter((grp) => grp.options.length > 0);
  }, [filters.type, regionSearch]);

  const filteredForeignRegions = useMemo(() => {
    if (filters.type === 'DOMESTIC') return [];
    const q = regionSearch.trim().toLowerCase();
    if (!q) return FOREIGN_REGIONS;
    return FOREIGN_REGIONS.filter(
      (r) => r.label.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
    );
  }, [filters.type, regionSearch]);

  const updateSelectedRegions = (nextList: string[]) => {
    onChange({
      ...filters,
      region: nextList.length === 1 ? nextList[0] : undefined,
      regions: nextList.length > 0 ? nextList.join(',') : undefined,
      page: 1,
    });
  };

  const toggleRegion = (code: string) => {
    const key = code.toLowerCase();
    const next = selectedRegionKeys.has(key)
      ? selectedRegions.filter((item) => item.toLowerCase() !== key)
      : [...selectedRegions, code];
    updateSelectedRegions(next);
  };

  const handleResetAll = () => {
    setRegionSearch('');
    onReset();
  };

  const currencySymbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'TRY' ? '₺' : currency === 'RUB' ? '₽' : '₼';

  return (
    <div className="web-tour-filter-box">
      {/* Header */}
      <div className="web-tour-filter-header">
        <h3 className="web-tour-filter-title">
          <SlidersHorizontal size={18} /> Filtrlər
        </h3>
        <button
          type="button"
          className="web-tour-filter-reset"
          onClick={handleResetAll}
          title="Süzgəcləri sıfırla"
        >
          <RotateCcw size={14} /> Sıfırla
        </button>
      </div>

      {/* Keyword Search */}
      <div className="web-filter-group">
        <label className="web-filter-label">Açar Sözlə Axtarış</label>
        <div className="web-filter-search-wrap">
          <Search size={16} className="web-filter-search-icon" />
          <input
            type="text"
            className="web-filter-text-input"
            placeholder="Tur adı, məkan və ya şirkət..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
      </div>

      {/* Tour Type */}
      <div className="web-filter-group">
        <label className="web-filter-label">Tur İstiqaməti</label>
        <div className="web-filter-pill-group">
          {(['', 'DOMESTIC', 'FOREIGN'] as (TourType | '')[]).map((type) => (
            <button
              key={type}
              type="button"
              className={`web-filter-pill ${(!filters.type && type === '') || filters.type === type ? 'active' : ''}`}
              onClick={() =>
                onChange({
                  ...filters,
                  type: type === '' ? undefined : (type as TourType),
                  page: 1,
                })
              }
            >
              {type === '' ? 'Hamısı' : type === 'DOMESTIC' ? 'Daxili' : 'Xarici'}
            </button>
          ))}
        </div>
      </div>

      {/* Transport Vehicle Type Filter */}
      <div className="web-filter-group">
        <label className="web-filter-label">Nəqliyyat Növü</label>
        <div className="web-filter-select-wrap">
          <select
            className="web-filter-select"
            value={filters.transportType || ''}
            onChange={(e) =>
              onChange({
                ...filters,
                transportType: e.target.value || undefined,
                page: 1,
              })
            }
          >
            <option value="">Bütün Nəqliyyat</option>
            <option value="MINI">Mini Transfer — Vito / Sedan (4-7 Yer)</option>
            <option value="SPRINTER">Mikroavtobus — Sprinter / Viano (18-20 Yer)</option>
            <option value="ISUZU_28">Midibus — Isuzu (28 Yer)</option>
            <option value="VIP_30">VIP Komfort Avtobus (2+1 · 30 Yer)</option>
            <option value="STANDARD_48">Böyük Tur Avtobusu — Travego / Setra (40-54 Yer)</option>
            <option value="FLIGHT">Təyyarə / Aviabiletli</option>
          </select>
          <ChevronDown size={14} className="web-filter-select-arrow" />
        </div>
      </div>

      {/* Partner Agencies Filter */}
      <div className="web-filter-group">
        <label className="web-filter-label">Partnyor Agentlik</label>
        <div className="web-filter-select-wrap">
          <select
            className="web-filter-select"
            value={filters.companyId || ''}
            onChange={(e) =>
              onChange({
                ...filters,
                companyId: e.target.value || undefined,
                page: 1,
              })
            }
          >
            <option value="">Bütün Agentliklər</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.isVerified ? '(Lisenziyalı)' : ''}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="web-filter-select-arrow" />
        </div>
      </div>

      {/* Multi-Region / City Filter */}
      <div className="web-filter-group">
        <div className="web-filter-label-row">
          <label className="web-filter-label">Region / Şəhər</label>
          {selectedRegions.length > 0 && (
            <button
              type="button"
              className="web-filter-inline-clear"
              onClick={() => updateSelectedRegions([])}
            >
              Təmizlə ({selectedRegions.length})
            </button>
          )}
        </div>

        {selectedRegions.length > 0 && (
          <div className="web-filter-selected-chips">
            {selectedRegions.map((code) => (
              <button
                key={code}
                type="button"
                className="web-filter-selected-chip"
                onClick={() => toggleRegion(code)}
              >
                <span>{getRegionDisplayLabel(code)}</span>
                <X size={12} />
              </button>
            ))}
          </div>
        )}

        <div className="web-filter-search-wrap">
          <Search size={15} className="web-filter-search-icon" />
          <input
            type="text"
            className="web-filter-text-input"
            placeholder="Bölgə və ya ölkə axtar..."
            value={regionSearch}
            onChange={(e) => setRegionSearch(e.target.value)}
          />
          {regionSearch && (
            <button
              type="button"
              className="web-filter-search-clear"
              onClick={() => setRegionSearch('')}
              aria-label="Region axtarışını təmizlə"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="web-filter-region-scroll">
          {filteredDomesticGroups.length === 0 && filteredForeignRegions.length === 0 ? (
            <div className="web-filter-region-empty">Uyğun region tapılmadı</div>
          ) : (
            <>
              {filteredDomesticGroups.map((group) => (
                <div key={group.group} className="web-filter-region-group">
                  <div className="web-filter-region-group-title">{group.group}</div>
                  <div className="web-checkbox-list web-filter-region-checkbox-list">
                    {group.options.map((region) => {
                      const checked = selectedRegionKeys.has(region.code.toLowerCase());
                      return (
                        <label
                          key={region.code}
                          className="web-checkbox-label"
                          title={region.popularSpot || region.nameAz}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRegion(region.code)}
                          />
                          <span className="web-custom-checkbox" />
                          <span className="web-checkbox-text">{region.nameAz}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}

              {filteredForeignRegions.length > 0 && (
                <div className="web-filter-region-group">
                  <div className="web-filter-region-group-title">Xarici İstiqamətlər</div>
                  <div className="web-checkbox-list web-filter-region-checkbox-list">
                    {filteredForeignRegions.map((region) => {
                      const checked = selectedRegionKeys.has(region.code.toLowerCase());
                      return (
                        <label key={region.code} className="web-checkbox-label">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRegion(region.code)}
                          />
                          <span className="web-custom-checkbox" />
                          <span className="web-checkbox-text">{region.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Price Range */}
      <div className="web-filter-group">
        <label className="web-filter-label">Qiymət Aralığı ({currencySymbol})</label>
        <div className="web-price-inputs-row">
          <div className="web-price-input-wrap">
            <span>Min</span>
            <input
              type="number"
              placeholder="0"
              value={filters.minPrice ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  minPrice: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
            />
          </div>
          <div className="web-price-sep">-</div>
          <div className="web-price-input-wrap">
            <span>Maks</span>
            <input
              type="number"
              placeholder="5000"
              value={filters.maxPrice ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  maxPrice: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
            />
          </div>
        </div>
      </div>

      {/* Customer Rating */}
      <div className="web-filter-group">
        <label className="web-filter-label">Müştəri Reytinqi</label>
        <div className="web-checkbox-list">
          <label className="web-checkbox-label">
            <input 
              type="radio" 
              name="rating-filter" 
              checked={!filters.rating} 
              onChange={() => onChange({ ...filters, rating: undefined, page: 1 })}
            />
            <span className="web-custom-radio" />
            <span className="web-rating-text-label">Bütün reytinqlər</span>
          </label>
          <label className="web-checkbox-label">
            <input 
              type="radio" 
              name="rating-filter" 
              checked={filters.rating === 4.5} 
              onChange={() => onChange({ ...filters, rating: 4.5, page: 1 })}
            />
            <span className="web-custom-radio" />
            <div className="web-rating-stars-row">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} size={14} fill="#f59e0b" color="#f59e0b" />
              ))}
              <span className="web-rating-text-label">4.5+</span>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};
