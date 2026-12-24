import prisma from '../../config/db.js';
import { AZ_REGIONS_CATALOG, findAzRegion, resolveRegionStops } from '../../config/azRegions.js';

const safeParseImages = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return raw.startsWith('http') || raw.startsWith('/') ? [raw] : [];
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const matchesTextTerm = (text, term, { allowPrefixSuffix = true } = {}) => {
  if (!text || !term) return false;
  const clean = String(term).trim().toLowerCase();
  if (!clean) return false;
  const pattern =
    allowPrefixSuffix && clean.length >= 4
      ? `(?:^|[^\\p{L}])${escapeRegex(clean)}`
      : `(?:^|[^\\p{L}])${escapeRegex(clean)}(?=$|[^\\p{L}])`;
  return new RegExp(pattern, 'u').test(text);
};

export const aiConciergeService = {
  // Parse free-form natural language query
  parseTravelPrompt: (promptText = '') => {
    const text = String(promptText || '').toLowerCase().trim();

    let pax = 2;
    let groupType = 'COUPLE';

    if (text.includes('ailə') || text.includes('uşaq') || text.includes('family')) {
      groupType = 'FAMILY';
      pax = 4;
    } else if (text.includes('dost') || text.includes('qrup') || text.includes('kollektiv') || text.includes('uşaqlar')) {
      groupType = 'GROUP';
      pax = 6;
    } else if (text.includes('tək') || text.includes('özüm') || text.includes('solo')) {
      groupType = 'SOLO';
      pax = 1;
    }

    const paxMatch = text.match(/(\d+)\s*(nəfər|adam|pax|person)/i);
    if (paxMatch) {
      pax = Math.max(1, parseInt(paxMatch[1], 10));
    }

    let maxBudget = null;
    const budgetMatch = text.match(/(\d+)\s*(azn|manat|usd|\$|büdce|büdcə)/i) || text.match(/büdcə[^\d]*(\d+)/i);
    if (budgetMatch) {
      maxBudget = parseInt(budgetMatch[1], 10);
    }

    const destinations = [];
    const seenDestinations = new Set();

    const extraRegionKeywords = {
      Quba: ['qırmızı qəsəbə'],
      Qəbələ: ['yeddi gözəl'],
      Şəki: ['xan sarayı', 'karvansaray'],
      Lənkəran: ['istisu'],
      İstanbul: ['istanbul', 'türkiyə', 'turkey'],
      Dubay: ['dubay', 'dubai', 'bəə'],
    };

    for (const regionMeta of AZ_REGIONS_CATALOG) {
      const primaryTerms = [regionMeta.code.toLowerCase(), regionMeta.nameAz.toLowerCase()];
      const aliasTerms = [
        ...regionMeta.aliases.map((a) => a.toLowerCase()),
        ...(extraRegionKeywords[regionMeta.nameAz] || []),
      ];
      const primaryMatched = primaryTerms.some((kw) =>
        matchesTextTerm(text, kw, { allowPrefixSuffix: true }) ||
        (kw.length === 3 && new RegExp(`(?:^|[^\\p{L}])${escapeRegex(kw)}(?=$|[^\\p{L}]|[aəıi]|da|də|dan|dən)`, 'u').test(text))
      );
      const aliasMatched = aliasTerms.some((kw) => matchesTextTerm(text, kw));
      if (primaryMatched || aliasMatched) {
        const key = regionMeta.nameAz.toLowerCase();
        if (!seenDestinations.has(key)) {
          seenDestinations.add(key);
          destinations.push(regionMeta.nameAz);
        }
      }
    }

    for (const [city, keywords] of Object.entries(extraRegionKeywords)) {
      if (city === 'İstanbul' || city === 'Dubay') {
        if (keywords.some((kw) => matchesTextTerm(text, kw))) {
          const key = city.toLowerCase();
          if (!seenDestinations.has(key)) {
            seenDestinations.add(key);
            destinations.push(city);
          }
        }
      }
    }

    const tags = [];
    const tagMap = {
      təbiət: ['təbiət', 'meşə', 'yaşıllıq', 'saf hava', 'park'],
      dağ: ['dağ', 'zirvə', 'şahdağ', 'tufandağ', 'xizək', 'qar'],
      göl: ['göl', 'nohurgöl', 'göygöl', 'su', 'qayıq'],
      şəlalə: ['şəlalə', 'afurca', 'yeddi gözəl', 'ləzə'],
      tarix: ['tarix', 'qala', 'muzey', 'abidə', 'saray', 'karvansaray'],
      sakitlik: ['sakit', 'istirahət', 'hüzur', 'relaks', 'spa'],
      kanat: ['kanat', 'teleferik', 'attraksion'],
      qastronomiya: ['yemək', 'mətbəx', 'plov', 'şirniyyat', 'kabab', 'piti'],
    };

    for (const [tag, keywords] of Object.entries(tagMap)) {
      if (keywords.some((kw) => text.includes(kw))) {
        tags.push(tag);
      }
    }

    let category = 'DOMESTIC';
    if (
      text.includes('xarici') ||
      text.includes('istanbul') ||
      text.includes('dubay') ||
      text.includes('türkiyə') ||
      text.includes('viza')
    ) {
      category = 'FOREIGN';
    }

    return {
      rawPrompt: promptText,
      pax,
      groupType,
      maxBudget,
      destinations,
      tags,
      category,
    };
  },

  // Recommend packages based on real DB tours only (no fake mock-1 fallback, no emojis)
  getRecommendations: async (promptText, userId = null) => {
    const criteria = aiConciergeService.parseTravelPrompt(promptText);

    const tours = await prisma.tour.findMany({
      where: {
        status: 'Active',
        deletedAt: null,
        company: {
          status: 'Active',
          deletedAt: null,
        },
      },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        company: {
          select: { id: true, name: true, logoUrl: true, rating: true },
        },
      },
      take: 30,
    });

    if (tours.length === 0) {
      await prisma.aiSearchLog
        .create({
          data: {
            userId: userId || null,
            prompt: promptText,
            parsedCriteria: JSON.stringify(criteria),
            recommendedIds: JSON.stringify([]),
          },
        })
        .catch((e) => console.error('Failed to log AI search:', e));

      return {
        criteria,
        advice:
          'Hazırda sorğunuza uyğun aktiv tur paketi tapılmadı. Fərqli tarix, istiqamət və ya büdcə parametrləri ilə yenidən axtarış edə, yaxud Fərdi Tur Tenderi yaradaraq agentliklərdən birbaşa təklif ala bilərsiniz.',
        packages: [],
      };
    }

    const scoredTours = tours.map((tour) => {
      let score = 50;
      const price = Number(tour.price || 0);
      const titleLower = (tour.title || '').toLowerCase();
      const descLower = (tour.description || '').toLowerCase();
      const countryLower = (tour.destinationCountry || '').toLowerCase();
      const tourRegionTokens = new Set();
      const tourRegionCodes = new Set();

      for (const reg of tour.regions || []) {
        const rawName = String(reg?.name || '').trim();
        if (!rawName) continue;
        tourRegionTokens.add(rawName.toLowerCase());
        const matchedReg = findAzRegion(rawName);
        if (matchedReg) {
          tourRegionCodes.add(matchedReg.code.toLowerCase());
          tourRegionTokens.add(matchedReg.code.toLowerCase());
          tourRegionTokens.add(matchedReg.nameAz.toLowerCase());
          for (const alias of matchedReg.aliases) {
            tourRegionTokens.add(alias.toLowerCase());
          }
        }
      }

      if (criteria.destinations.length > 0) {
        const matchesDest = criteria.destinations.some((d) => {
          const matchedDest = findAzRegion(d);
          if (matchedDest && tourRegionCodes.has(matchedDest.code.toLowerCase())) {
            return true;
          }
          const destTerms = matchedDest
            ? [
                matchedDest.code.toLowerCase(),
                matchedDest.nameAz.toLowerCase(),
                ...matchedDest.aliases.map((a) => a.toLowerCase()),
              ]
            : [String(d || '').toLowerCase()];

          return destTerms.some(
            (term) =>
              matchesTextTerm(titleLower, term) ||
              matchesTextTerm(descLower, term) ||
              matchesTextTerm(countryLower, term) ||
              tourRegionTokens.has(term)
          );
        });
        if (matchesDest) score += 35;
      } else {
        score += 15;
      }

      if (criteria.maxBudget) {
        const estTotal = price * criteria.pax;
        if (estTotal <= criteria.maxBudget) {
          score += 25;
        } else if (estTotal <= criteria.maxBudget * 1.2) {
          score += 10;
        } else {
          score -= 20;
        }
      }

      if (tour.type === criteria.category) {
        score += 15;
      }

      criteria.tags.forEach((tag) => {
        if (titleLower.includes(tag) || descLower.includes(tag)) {
          score += 10;
        }
      });

      if (tour.company?.rating) {
        score += Math.round(Number(tour.company.rating) * 2);
      }

      return {
        ...tour,
        calculatedScore: score,
        priceNumber: price,
        estTotalPrice: price * criteria.pax,
      };
    });

    scoredTours.sort((a, b) => b.calculatedScore - a.calculatedScore);

    const formatTour = (t) => {
      const sortedRegions = [...(t.regions || [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      );
      const routeStops = t.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
      return {
        id: t.id,
        title: t.title,
        price: Number(t.price || 0),
        estTotalPrice: Number(t.price || 0) * criteria.pax,
        type: t.type,
        startDate: t.startDate,
        companyName: t.company?.name || 'Lisenziyalı Turizm Partnyoru',
        rating: Number(t.company?.rating || 0),
        images: safeParseImages(t.images),
        regions: routeStops.length > 0 ? routeStops.map((s) => s.code) : sortedRegions.map((r) => r.name),
        routeStops,
      };
    };

    const packages = [];
    const usedIds = new Set();

    // 1. Best Match
    const bestMatch = scoredTours[0];
    usedIds.add(bestMatch.id);
    packages.push({
      tier: 'BEST_MATCH',
      badge: 'Ən Uyğun Seçim',
      tagline: `${criteria.pax} nəfərlik qrupunuz və maraqlarınız üçün alqoritm tərəfindən ən yüksək uyğunluq balı toplayan səyahət.`,
      tour: formatTour(bestMatch),
      highlights: [
        'Komfortlu nəqliyyat və peşəkar bələdçi müşayiəti',
        'Marşrut boyu əsas tarixi və təbiət məkanlarına baxış',
        'Rəsmi lisenziyalı turizm operatoru zəmanəti',
      ],
    });

    // 2. Best Value
    const sortedByPrice = [...scoredTours].sort((a, b) => a.priceNumber - b.priceNumber);
    const bestValue = sortedByPrice.find((t) => !usedIds.has(t.id));
    if (bestValue) {
      usedIds.add(bestValue.id);
      packages.push({
        tier: 'BEST_VALUE',
        badge: 'Ən Qənaətcil Seçim',
        tagline: 'Optimal büdcə çərçivəsində dolğun marşrut və etibarlı xidmət keyfiyyəti.',
        tour: formatTour(bestValue),
        highlights: [
          'Sərfəli adambaşı qiymət',
          'Şəffaf xidmət paketi və rahat planlama',
          'Onlayn təsdiq və elektron QR vauçer',
        ],
      });
    }

    // 3. Luxury / Premium Choice
    const sortedByLuxury = [...scoredTours].sort(
      (a, b) => Number(b.company?.rating || 0) - Number(a.company?.rating || 0) || b.priceNumber - a.priceNumber
    );
    const luxuryChoice = sortedByLuxury.find((t) => !usedIds.has(t.id));
    if (luxuryChoice) {
      usedIds.add(luxuryChoice.id);
      packages.push({
        tier: 'PREMIUM',
        badge: 'Premium / VIP Seçim',
        tagline: 'Yüksək reytinqli tərəfdaş agentlikdən genişləndirilmiş komfort və fərdi xidmət.',
        tour: formatTour(luxuryChoice),
        highlights: [
          'Yüksək reytinqli tərəfdaş agentlik',
          'Yüksək komfortlu transfer və yerləşdirmə',
          'Prioritet müştəri dəstəyi',
        ],
      });
    }

    const destText =
      criteria.destinations.length > 0 ? criteria.destinations.join(' və ') : 'Azərbaycanın aparıcı turizm bölgələri';
    const adviceText = `Təhlilimizə əsasən, ${criteria.pax} nəfərlik ${
      criteria.groupType === 'FAMILY' ? 'ailəniz' : criteria.groupType === 'COUPLE' ? 'səyahətiniz' : 'qrupunuz'
    } üçün ${destText} istiqaməti uyğun seçimdir. ${
      criteria.maxBudget ? `Nəzərdə tutduğunuz ~${criteria.maxBudget} AZN büdcə çərçivəsində` : 'Mövcud aktiv təkliflər arasından'
    } sizin üçün ${packages.length} tövsiyə paketi hazırlandı.`;

    await prisma.aiSearchLog
      .create({
        data: {
          userId: userId || null,
          prompt: promptText,
          parsedCriteria: JSON.stringify(criteria),
          recommendedIds: JSON.stringify(packages.map((p) => p.tour.id)),
        },
      })
      .catch((e) => console.error('Failed to log AI search:', e));

    return {
      criteria,
      advice: adviceText,
      packages,
    };
  },
};
