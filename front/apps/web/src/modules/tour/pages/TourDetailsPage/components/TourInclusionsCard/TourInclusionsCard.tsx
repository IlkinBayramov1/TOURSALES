'use client';

import React from 'react';
import { CheckCircle2, XCircle, Layers, Check } from 'lucide-react';
import { TourPackage } from '@toursales/types';
import { Card } from '@toursales/ui';
import { useCurrency } from '@/shared/context/CurrencyContext';
import {
  getCheapestPackage,
  getPackageEffectivePrice,
  getPackageInclusions,
} from '@/modules/tour/utils/packageHelpers';
import './TourInclusionsCard.css';

interface TourInclusionsCardProps {
  inclusions?: string[];
  exclusions?: string[];
  packages?: TourPackage[];
  selectedPackageId?: string;
  onSelectPackage?: (packageId: string) => void;
}

export const TourInclusionsCard: React.FC<TourInclusionsCardProps> = ({
  inclusions = [],
  exclusions = [],
  packages,
  selectedPackageId,
  onSelectPackage,
}) => {
  const { formatPrice } = useCurrency();
  const hasPackages = Array.isArray(packages) && packages.length > 0;
  const effectiveSelectedId = hasPackages
    ? selectedPackageId && packages!.some((p) => p.id === selectedPackageId)
      ? selectedPackageId
      : getCheapestPackage(packages!)?.id || packages![0].id
    : '';

  if (hasPackages) {
    return (
      <div className="web-inclusions-wrapper">
        <div className="web-packages-heading-row">
          <div>
            <h3 className="web-section-heading">Paketlər və Daxil Olan Xidmətlər</h3>
            <p className="web-packages-subheading">
              Səyahətinizə uyğun paketi seçin — seçiminiz sağdakı rezervasiya paneli ilə avtomatik sinxronlaşdırılır.
            </p>
          </div>
          <span className="web-packages-count-pill">
            <Layers size={14} /> {packages!.length} Paket Variantı
          </span>
        </div>

        <div className="web-package-tiers-grid">
          {packages!.map((pkg) => {
            const isSelected = pkg.id === effectiveSelectedId;
            const pkgInclusions = getPackageInclusions(pkg);
            const effectivePrice = getPackageEffectivePrice(pkg);
            const hasDiscount = pkg.dynamicPrice !== undefined && pkg.dynamicPrice < pkg.price;

            return (
              <Card
                key={pkg.id}
                variant="glass"
                className={`web-package-tier-card ${isSelected ? 'selected' : ''}`}
              >
                <div className="web-package-tier-header">
                  <div className="web-package-tier-title-row">
                    <h4 className="web-package-tier-name">{pkg.name}</h4>
                    {isSelected && (
                      <span className="web-package-selected-pill">
                        <Check size={12} strokeWidth={2.5} /> Seçilib
                      </span>
                    )}
                  </div>

                  <div className="web-package-tier-price-row">
                    {hasDiscount && (
                      <span className="web-package-tier-old-price">{formatPrice(pkg.price)}</span>
                    )}
                    <div className="web-package-tier-price-main">
                      <span className="web-package-tier-price">{formatPrice(effectivePrice)}</span>
                      <span className="web-package-tier-unit">/ nəfər</span>
                    </div>
                  </div>
                </div>

                <div className="web-package-tier-divider" />

                <div className="web-package-tier-body">
                  {pkgInclusions.length > 0 ? (
                    <ul className="web-inclusions-list">
                      {pkgInclusions.map((item, idx) => (
                        <li key={idx} className="web-inclusions-item">
                          <CheckCircle2 size={16} className="item-icon success" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="web-inclusions-empty">
                      Bu paket üçün əlavə xidmət siyahısı qeyd olunmayıb.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPackage?.(pkg.id)}
                  className={`web-package-select-btn ${isSelected ? 'selected' : ''}`}
                  aria-pressed={isSelected}
                >
                  {isSelected ? (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Seçilib</span>
                    </>
                  ) : (
                    <span>Bu paketi seç</span>
                  )}
                </button>
              </Card>
            );
          })}
        </div>

        <Card variant="glass" className="web-inclusions-box excluded web-inclusions-excluded-full">
          <h4 className="web-inclusions-title text-danger">
            <XCircle size={20} /> Qiymətə Daxil Deyil
          </h4>
          {exclusions.length > 0 ? (
            <ul className="web-inclusions-list web-exclusions-columns">
              {exclusions.map((item, idx) => (
                <li key={idx} className="web-inclusions-item">
                  <XCircle size={16} className="item-icon danger" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="web-inclusions-empty">Əlavə ödənişli xidmətlər qeyd olunmayıb.</p>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="web-inclusions-wrapper">
      <h3 className="web-section-heading">Xidmət Şərtləri</h3>

      <div className="web-inclusions-grid">
        <Card variant="glass" className="web-inclusions-box included">
          <h4 className="web-inclusions-title text-success">
            <CheckCircle2 size={20} /> Qiymətə Daxildir
          </h4>
          {inclusions.length > 0 ? (
            <ul className="web-inclusions-list">
              {inclusions.map((item, idx) => (
                <li key={idx} className="web-inclusions-item">
                  <CheckCircle2 size={16} className="item-icon success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="web-inclusions-empty">Tur paketinə daxil olan xidmətlər təşkilatçı tərəfindən əlavə olunmayıb.</p>
          )}
        </Card>

        <Card variant="glass" className="web-inclusions-box excluded">
          <h4 className="web-inclusions-title text-danger">
            <XCircle size={20} /> Qiymətə Daxil Deyil
          </h4>
          {exclusions.length > 0 ? (
            <ul className="web-inclusions-list">
              {exclusions.map((item, idx) => (
                <li key={idx} className="web-inclusions-item">
                  <XCircle size={16} className="item-icon danger" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="web-inclusions-empty">Əlavə ödənişli xidmətlər qeyd olunmayıb.</p>
          )}
        </Card>
      </div>
    </div>
  );
};
