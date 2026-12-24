import { ForeignHotelOption, Tour, TourPackage } from '@toursales/types';

export const isPackageTour = (tour?: Tour | null): boolean => {
  return Boolean(
    tour &&
      tour.pricingMode === 'PACKAGES' &&
      Array.isArray(tour.packages) &&
      tour.packages.length > 0
  );
};

export const isForeignHotelSelectionTour = (tour?: Tour | null): boolean => {
  return Boolean(
    tour &&
      tour.type === 'FOREIGN' &&
      Array.isArray(tour.hotelOptions) &&
      tour.hotelOptions.length > 0
  );
};

export const getPackageEffectivePrice = (pkg: TourPackage): number => {
  const raw = pkg.dynamicPrice ?? pkg.price ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
};

export const getHotelOptionPrice = (hotel: ForeignHotelOption): number => {
  const num = Number(hotel.price ?? 0);
  return Number.isFinite(num) ? num : 0;
};

export const formatHotelOptionLabel = (hotel: ForeignHotelOption): string => {
  const name = hotel.hotelName?.trim() || 'Otel';
  const cat = hotel.hotelCategory?.trim();
  return cat ? `${name} (${cat})` : name;
};

export const getPackageInclusions = (pkg?: TourPackage | null): string[] => {
  if (!pkg) return [];
  if (Array.isArray(pkg.inclusions)) {
    return pkg.inclusions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }
  return [];
};

export const getSortedPackages = (tour?: Tour | null): TourPackage[] => {
  if (!isPackageTour(tour)) return [];
  return [...(tour!.packages || [])].sort((a, b) => {
    const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return getPackageEffectivePrice(a) - getPackageEffectivePrice(b);
  });
};

export const getCheapestPackage = (packages: TourPackage[]): TourPackage | null => {
  if (!packages.length) return null;
  return packages.reduce(
    (cheapest, pkg) =>
      getPackageEffectivePrice(pkg) < getPackageEffectivePrice(cheapest) ? pkg : cheapest,
    packages[0]
  );
};

export const resolveSelectedPackage = (
  tour?: Tour | null,
  preferredPackageId?: string | null
): TourPackage | null => {
  const packages = getSortedPackages(tour);
  if (!packages.length) return null;
  if (preferredPackageId) {
    const match = packages.find((pkg) => pkg.id === preferredPackageId);
    if (match) return match;
  }
  return getCheapestPackage(packages) || packages[0];
};

export const getSortedHotelOptions = (tour?: Tour | null): ForeignHotelOption[] => {
  if (!isForeignHotelSelectionTour(tour)) return [];
  return [...(tour!.hotelOptions || [])].sort((a, b) => {
    const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return getHotelOptionPrice(a) - getHotelOptionPrice(b);
  });
};

export const getCheapestHotelOption = (
  hotels: ForeignHotelOption[]
): ForeignHotelOption | null => {
  if (!hotels.length) return null;
  return hotels.reduce(
    (cheapest, hotel) =>
      getHotelOptionPrice(hotel) < getHotelOptionPrice(cheapest) ? hotel : cheapest,
    hotels[0]
  );
};

export const resolveSelectedHotelOption = (
  tour?: Tour | null,
  preferredHotelId?: string | null
): ForeignHotelOption | null => {
  const hotels = getSortedHotelOptions(tour);
  if (!hotels.length) return null;
  if (preferredHotelId) {
    const match = hotels.find((h) => h.id === preferredHotelId);
    if (match) return match;
  }
  return getCheapestHotelOption(hotels) || hotels[0];
};

export const hotelOptionToPackage = (hotel: ForeignHotelOption): TourPackage => {
  const inclusions = [hotel.mealPlan, hotel.notes]
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
  return {
    id: hotel.id,
    name: formatHotelOptionLabel(hotel),
    price: getHotelOptionPrice(hotel),
    inclusions,
    sortOrder: hotel.sortOrder,
  };
};

export const getHotelOptionsAsPackages = (tour?: Tour | null): TourPackage[] => {
  return getSortedHotelOptions(tour).map(hotelOptionToPackage);
};
