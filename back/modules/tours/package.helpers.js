import crypto from 'crypto';
import ApiError from '../../core/api.error.js';

export function parsePackageInclusions(rawInclusions) {
  if (Array.isArray(rawInclusions)) {
    return rawInclusions
      .map((item) => String(item ?? '').trim())
      .filter(Boolean);
  }

  if (typeof rawInclusions === 'string') {
    const trimmed = rawInclusions.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => String(item ?? '').trim())
            .filter(Boolean);
        }
      } catch {
        // Fallback to newline split below
      }
    }
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return [];
}

export function parseTourPackages(rawPackages) {
  if (!rawPackages) return [];

  let parsed = rawPackages;
  if (typeof rawPackages === 'string') {
    const trimmed = rawPackages.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  const items = [];
  parsed.forEach((pkg, index) => {
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return;

    const id = typeof pkg.id === 'string' ? pkg.id.trim() : String(pkg.id ?? '').trim();
    const name = typeof pkg.name === 'string' ? pkg.name.trim() : String(pkg.name ?? '').trim();
    const rawPrice = Number(pkg.price);
    const price = Number.isFinite(rawPrice) ? Math.round(rawPrice * 100) / 100 : 0;
    const inclusions = parsePackageInclusions(
      pkg.inclusions !== undefined ? pkg.inclusions : pkg.inclusionsText
    );
    const rawSort = Number(pkg.sortOrder);
    const sortOrder =
      pkg.sortOrder !== undefined &&
      pkg.sortOrder !== null &&
      pkg.sortOrder !== '' &&
      Number.isFinite(rawSort)
        ? Math.trunc(rawSort)
        : index;

    items.push({
      id,
      name,
      price,
      inclusions,
      sortOrder,
      _idx: index
    });
  });

  items.sort((a, b) => a.sortOrder - b.sortOrder || a._idx - b._idx);

  return items.map(({ _idx, ...rest }) => rest);
}

function generatePackageId() {
  return `PKG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function normalizePackagesForWrite(rawPackages, existingPackages = []) {
  if (rawPackages === null || rawPackages === undefined) {
    throw ApiError.badRequest('Paketli qiymətləndirmə üçün ən azı 2 paket daxil edilməlidir.');
  }

  let parsed = rawPackages;
  if (typeof rawPackages === 'string') {
    const trimmed = rawPackages.trim();
    if (!trimmed) {
      throw ApiError.badRequest('Paketli qiymətləndirmə üçün ən azı 2 paket daxil edilməlidir.');
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw ApiError.badRequest('Paketlər məlumatı düzgün JSON formatında deyil.');
    }
  }

  if (!Array.isArray(parsed)) {
    throw ApiError.badRequest('Paketlər siyahı formatında göndərilməlidir.');
  }

  if (parsed.length < 2) {
    throw ApiError.badRequest('Paketli qiymətləndirmə üçün ən azı 2 paket daxil edilməlidir.');
  }

  if (parsed.length > 8) {
    throw ApiError.badRequest('Bir tur üçün maksimum 8 paket əlavə edilə bilər.');
  }

  const parsedExisting = parseTourPackages(existingPackages);
  const existingByName = new Map();
  for (const existing of parsedExisting) {
    if (existing.name && existing.id) {
      existingByName.set(existing.name.toLowerCase(), existing);
    }
  }

  const seenNames = new Set();
  const usedIds = new Set();
  const normalized = [];

  parsed.forEach((pkg, index) => {
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
      throw ApiError.badRequest(`${index + 1}-ci paket məlumatı düzgün deyil.`);
    }

    const name = typeof pkg.name === 'string' ? pkg.name.trim() : String(pkg.name ?? '').trim();
    if (!name) {
      throw ApiError.badRequest(`${index + 1}-ci paketin adı boş ola bilməz.`);
    }

    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) {
      throw ApiError.badRequest(`Paket adları təkrarlana bilməz: "${name}".`);
    }
    seenNames.add(nameKey);

    const rawPrice = pkg.price;
    const numericPrice =
      rawPrice === '' || rawPrice === null || rawPrice === undefined ? NaN : Number(rawPrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      throw ApiError.badRequest(`"${name}" paketinin qiyməti 0-dan böyük rəqəm olmalıdır.`);
    }
    const price = Math.round(numericPrice * 100) / 100;

    const inclusions = parsePackageInclusions(
      pkg.inclusions !== undefined ? pkg.inclusions : pkg.inclusionsText
    );
    if (inclusions.length === 0) {
      throw ApiError.badRequest(`"${name}" paketi üçün ən azı 1 daxil olan xidmət göstərilməlidir.`);
    }

    const incomingId = typeof pkg.id === 'string' ? pkg.id.trim() : '';
    let resolvedId = '';
    if (incomingId && !usedIds.has(incomingId)) {
      resolvedId = incomingId;
    } else if (!incomingId && existingByName.has(nameKey)) {
      const matched = existingByName.get(nameKey);
      if (matched?.id && !usedIds.has(matched.id)) {
        resolvedId = matched.id;
      }
    }
    while (!resolvedId || usedIds.has(resolvedId)) {
      resolvedId = generatePackageId();
    }
    usedIds.add(resolvedId);

    const rawSort = Number(pkg.sortOrder);
    const sortOrder =
      pkg.sortOrder !== undefined &&
      pkg.sortOrder !== null &&
      pkg.sortOrder !== '' &&
      Number.isFinite(rawSort)
        ? Math.trunc(rawSort)
        : index;

    normalized.push({
      id: resolvedId,
      name,
      price,
      inclusions,
      sortOrder,
      _idx: index
    });
  });

  normalized.sort((a, b) => a.sortOrder - b.sortOrder || a._idx - b._idx);

  return normalized.map(({ _idx, ...rest }) => rest);
}

export function applyDynamicRatioToPackages(packages = [], tourBasePrice = 0, tourDynamicPrice = null) {
  const parsed = parseTourPackages(packages);
  const base = Number(tourBasePrice);
  const dyn =
    tourDynamicPrice !== null && tourDynamicPrice !== undefined && tourDynamicPrice !== ''
      ? Number(tourDynamicPrice)
      : base;
  const ratio = Number.isFinite(base) && base > 0 && Number.isFinite(dyn) ? dyn / base : 1;

  if (parsed.length === 0) {
    const fallback = Number.isFinite(dyn)
      ? Math.round(dyn * 100) / 100
      : (Number.isFinite(base) ? Math.round(base * 100) / 100 : 0);
    return {
      packages: [],
      minPrice: fallback,
      maxPrice: fallback
    };
  }

  const enriched = parsed.map((pkg) => {
    const pkgBase = Number.isFinite(Number(pkg.price)) ? Math.round(Number(pkg.price) * 100) / 100 : 0;
    const dynamicPrice = Math.round(pkgBase * ratio * 100) / 100;
    return {
      ...pkg,
      price: pkgBase,
      dynamicPrice
    };
  });

  const dynamicPrices = enriched.map((p) => p.dynamicPrice);
  return {
    packages: enriched,
    minPrice: Math.min(...dynamicPrices),
    maxPrice: Math.max(...dynamicPrices)
  };
}
