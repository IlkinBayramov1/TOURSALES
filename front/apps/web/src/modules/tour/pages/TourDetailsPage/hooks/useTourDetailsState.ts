'use client';

import { useState, useEffect, useMemo } from 'react';
import { Tour } from '@toursales/types';
import { getCheapestPackage, getSortedPackages, isPackageTour } from '../../../utils/packageHelpers';

export type TourTab = 'overview' | 'itinerary' | 'inclusions' | 'meeting' | 'reviews';

export const useTourDetailsState = (tour?: Tour | null) => {
  const [activeTab, setActiveTab] = useState<TourTab>('overview');
  const [galleryOpen, setGalleryOpen] = useState<boolean>(false);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');

  const packages = useMemo(() => getSortedPackages(tour), [tour]);

  useEffect(() => {
    if (!isPackageTour(tour) || packages.length === 0) {
      setSelectedPackageId('');
      return;
    }

    setSelectedPackageId((prev) => {
      if (prev && packages.some((pkg) => pkg.id === prev)) {
        return prev;
      }
      return getCheapestPackage(packages)?.id || packages[0].id;
    });
  }, [tour, packages]);

  const openGalleryAt = (index: number) => {
    setActiveImageIndex(index);
    setGalleryOpen(true);
  };

  return {
    activeTab,
    setActiveTab,
    galleryOpen,
    setGalleryOpen,
    activeImageIndex,
    openGalleryAt,
    packages,
    selectedPackageId,
    setSelectedPackageId,
  };
};
