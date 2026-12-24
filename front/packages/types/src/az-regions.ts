export interface AzRegionMeta {
  code: string;
  nameAz: string;
  popularSpot?: string;
  group: string;
  lat: number;
  lng: number;
  isKarabakh?: boolean;
  aliases: string[];
}

export interface AzDepartureCity {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export interface RouteMapPoint {
  id?: string;
  code?: string;
  label: string;
  subLabel?: string;
  lat: number;
  lng: number;
  isOrigin?: boolean;
  order?: number;
}

export const AZ_DEPARTURE_CITIES: AzDepartureCity[] = [
  { id: 'baku-ganclik', label: 'Bakı (Gənclik m/s)', address: 'Bakı, Gənclik m/s, Caspian Shopping qarşısı', lat: 40.4002, lng: 49.8524 },
  { id: 'baku-28may', label: 'Bakı (28 May m/s)', address: 'Bakı, 28 May m/s qarşısı', lat: 40.3792, lng: 49.8486 },
  { id: 'baku-20yanvar', label: 'Bakı (20 Yanvar m/s)', address: 'Bakı, 20 Yanvar m/s dairəsi', lat: 40.4041, lng: 49.8075 },
  { id: 'baku-koroglu', label: 'Bakı (Koroğlu NMM)', address: 'Bakı, Koroğlu Nəqliyyat Mübadilə Mərkəzi', lat: 40.4210, lng: 49.9182 },
  { id: 'sumgayit', label: 'Sumqayıt (Mərkəz)', address: 'Sumqayıt şəhər mərkəzi, Sülh küçəsi', lat: 40.5897, lng: 49.6686 },
  { id: 'ganja', label: 'Gəncə (Mərkəz)', address: 'Gəncə şəhəri, Heydər Əliyev meydanı', lat: 40.6828, lng: 46.3606 },
];

export const AZ_REGIONS_CATALOG: AzRegionMeta[] = [
  // Qarabağ və Şərqi Zəngəzur
  { code: 'Shusha', nameAz: 'Şuşa', popularSpot: 'Cıdır düzü / Qala divarları', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.7594, lng: 46.7498, isKarabakh: true, aliases: ['shusha', 'şuşa', 'susa', 'karabakh', 'qarabağ', 'qarabag'] },
  { code: 'Khankendi', nameAz: 'Xankəndi', popularSpot: 'Şəhər mərkəzi / Zəfər meydanı', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.8177, lng: 46.7528, isKarabakh: true, aliases: ['khankendi', 'xankəndi', 'xankendi'] },
  { code: 'Lachin', nameAz: 'Laçın', popularSpot: 'Həkəri sahili / Seyrangah', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.6408, lng: 46.5469, isKarabakh: true, aliases: ['lachin', 'laçın', 'lacin'] },
  { code: 'Aghdam', nameAz: 'Ağdam', popularSpot: 'Cümə məscidi / İmarət', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.9911, lng: 46.9297, isKarabakh: true, aliases: ['aghdam', 'ağdam', 'agdam'] },
  { code: 'Kalbajar', nameAz: 'Kəlbəcər', popularSpot: 'İstisu / Tərtər vadisi', group: 'Qarabağ və Şərqi Zəngəzur', lat: 40.1024, lng: 46.0365, isKarabakh: true, aliases: ['kalbajar', 'kəlbəcər', 'kelbecer'] },
  { code: 'Fuzuli', nameAz: 'Füzuli', popularSpot: 'Füzuli Beynəlxalq Hava Limanı / Mərkəz', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.6009, lng: 47.1431, isKarabakh: true, aliases: ['fuzuli', 'füzuli', 'fizuli'] },
  { code: 'Jabrayil', nameAz: 'Cəbrayıl', popularSpot: 'Xudafərin körpüsü / Araz sahili', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.3992, lng: 47.0261, isKarabakh: true, aliases: ['jabrayil', 'cəbrayıl', 'cebrayil'] },
  { code: 'Zangilan', nameAz: 'Zəngilan', popularSpot: 'Ağalı ağıllı kəndi / Oxçuçay', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.0837, lng: 46.6525, isKarabakh: true, aliases: ['zangilan', 'zəngilan'] },
  { code: 'Qubadli', nameAz: 'Qubadlı', popularSpot: 'Bərgüşad və Həkəri çayları', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.3444, lng: 46.5797, isKarabakh: true, aliases: ['qubadli', 'qubadlı'] },
  { code: 'Khojaly', nameAz: 'Xocalı', popularSpot: 'Əsgəran qalası / Ballıca', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.9130, lng: 46.7903, isKarabakh: true, aliases: ['khojaly', 'xocalı', 'xocali'] },
  { code: 'Khojavend', nameAz: 'Xocavənd', popularSpot: 'Azıx mağarası / Hadrut', group: 'Qarabağ və Şərqi Zəngəzur', lat: 39.7915, lng: 47.1101, isKarabakh: true, aliases: ['khojavend', 'xocavənd', 'xocavend'] },
  { code: 'Sugovushan', nameAz: 'Suqovuşan', popularSpot: 'Suqovuşan su anbarı / Bulvar', group: 'Qarabağ və Şərqi Zəngəzur', lat: 40.3275, lng: 46.7375, isKarabakh: true, aliases: ['sugovushan', 'suqovuşan', 'suqovusan'] },

  // Şimal (Quba - Qusar)
  { code: 'Quba', nameAz: 'Quba', popularSpot: 'Qəçrəş / Xınalıq / Təngəaltı', group: 'Şimal (Quba - Qusar)', lat: 41.3611, lng: 48.5134, isKarabakh: false, aliases: ['quba', 'guba', 'xınalıq', 'xinaliq', 'khinalug', 'qəçrəş', 'qecres'] },
  { code: 'Qusar', nameAz: 'Qusar', popularSpot: 'Şahdağ / Laza şəlaləsi', group: 'Şimal (Quba - Qusar)', lat: 41.4275, lng: 48.4302, isKarabakh: false, aliases: ['qusar', 'gusar', 'şahdağ', 'sahdag', 'shahdag', 'laza'] },
  { code: 'Khachmaz', nameAz: 'Xaçmaz', popularSpot: 'Nabran / Müşfiqabad çimərliyi', group: 'Şimal (Quba - Qusar)', lat: 41.4643, lng: 48.8056, isKarabakh: false, aliases: ['khachmaz', 'xaçmaz', 'xacmaz', 'nabran'] },
  { code: 'Shabran', nameAz: 'Şabran', popularSpot: 'Qalaaltı / Çıraqqala', group: 'Şimal (Quba - Qusar)', lat: 41.2160, lng: 48.9871, isKarabakh: false, aliases: ['shabran', 'şabran', 'sabran', 'qalaaltı', 'qalaalti'] },
  { code: 'Siyazan', nameAz: 'Siyəzən', popularSpot: 'Beşbarmaq dağı', group: 'Şimal (Quba - Qusar)', lat: 41.0781, lng: 49.1118, isKarabakh: false, aliases: ['siyazan', 'siyəzən', 'siyezen', 'beşbarmaq', 'besbarmaq'] },

  // Şimal-Qərb (İpək Yolu)
  { code: 'Shamakhi', nameAz: 'Şamaxı', popularSpot: 'Dəmirçi / Rəsədxana / Meysəri', group: 'Şimal-Qərb (İpək Yolu)', lat: 40.6319, lng: 48.6364, isKarabakh: false, aliases: ['shamakhi', 'şamaxı', 'samaxi', 'dəmirçi', 'demirci'] },
  { code: 'Ismayilli', nameAz: 'İsmayıllı', popularSpot: 'Lahıc / İvanovka / Basqal', group: 'Şimal-Qərb (İpək Yolu)', lat: 40.7897, lng: 48.1520, isKarabakh: false, aliases: ['ismayilli', 'ismayıllı', 'lahıc', 'lahic', 'ivanovka', 'basqal'] },
  { code: 'Gabala', nameAz: 'Qəbələ', popularSpot: 'Tufandağ / Nohurgöl / Yeddi Gözəl', group: 'Şimal-Qərb (İpək Yolu)', lat: 40.9814, lng: 47.8458, isKarabakh: false, aliases: ['gabala', 'qəbələ', 'qebele', 'tufandağ', 'tufandag', 'nohurgöl'] },
  { code: 'Oghuz', nameAz: 'Oğuz', popularSpot: 'Xalxal şəlaləsi / Baş Daşağıl', group: 'Şimal-Qərb (İpək Yolu)', lat: 41.0728, lng: 47.4651, isKarabakh: false, aliases: ['oghuz', 'oğuz', 'oguz', 'xalxal'] },
  { code: 'Sheki', nameAz: 'Şəki', popularSpot: 'Xan Sarayı / Kiş Alban məbədi', group: 'Şimal-Qərb (İpək Yolu)', lat: 41.1975, lng: 47.1706, isKarabakh: false, aliases: ['sheki', 'şəki', 'seki', 'kiş', 'kis'] },
  { code: 'Qakh', nameAz: 'Qax', popularSpot: 'İlisu / Mamırlı şəlaləsi / Ulu körpü', group: 'Şimal-Qərb (İpək Yolu)', lat: 41.4183, lng: 46.9242, isKarabakh: false, aliases: ['qakh', 'qax', 'gakh', 'ilisu', 'əlisu'] },
  { code: 'Zaqatala', nameAz: 'Zaqatala', popularSpot: 'Car kəndi / Zaqatala Qalası', group: 'Şimal-Qərb (İpək Yolu)', lat: 41.6336, lng: 46.6433, isKarabakh: false, aliases: ['zaqatala', 'zakatala', 'car'] },
  { code: 'Balakan', nameAz: 'Balakən', popularSpot: 'Katex şəlaləsi / Mərkəzi park', group: 'Şimal-Qərb (İpək Yolu)', lat: 41.7259, lng: 46.4048, isKarabakh: false, aliases: ['balakan', 'balakən', 'balaken'] },

  // Qərb (Gəncə - Göygöl)
  { code: 'Ganja', nameAz: 'Gəncə', popularSpot: 'Nizami məqbərəsi / Xan bağı', group: 'Qərb (Gəncə - Göygöl)', lat: 40.6828, lng: 46.3606, isKarabakh: false, aliases: ['ganja', 'gəncə', 'gence'] },
  { code: 'Goygol', nameAz: 'Göygöl', popularSpot: 'Göygöl Milli Parkı / Maralgöl', group: 'Qərb (Gəncə - Göygöl)', lat: 40.5897, lng: 46.3271, isKarabakh: false, aliases: ['goygol', 'göygöl', 'maralgöl', 'maralgol'] },
  { code: 'Naftalan', nameAz: 'Naftalan', popularSpot: 'Sağlamlıq və kurort mərkəzləri', group: 'Qərb (Gəncə - Göygöl)', lat: 40.5067, lng: 46.8240, isKarabakh: false, aliases: ['naftalan'] },
  { code: 'Mingachevir', nameAz: 'Mingəçevir', popularSpot: 'Kür sahili / Su anbarı', group: 'Qərb (Gəncə - Göygöl)', lat: 40.7703, lng: 47.0496, isKarabakh: false, aliases: ['mingachevir', 'mingəçevir', 'mingecevir'] },
  { code: 'Shamkir', nameAz: 'Şəmkir', popularSpot: 'Qədim Şəmkir / Annenfeld', group: 'Qərb (Gəncə - Göygöl)', lat: 40.8288, lng: 46.0167, isKarabakh: false, aliases: ['shamkir', 'şəmkir', 'semkir'] },
  { code: 'Tovuz', nameAz: 'Tovuz', popularSpot: 'Yanıqlı / Göytəpə abidəsi', group: 'Qərb (Gəncə - Göygöl)', lat: 40.9955, lng: 45.6166, isKarabakh: false, aliases: ['tovuz'] },
  { code: 'Gazakh', nameAz: 'Qazax', popularSpot: 'Göyəzən dağı / Damcılı mağarası', group: 'Qərb (Gəncə - Göygöl)', lat: 41.0971, lng: 45.3516, isKarabakh: false, aliases: ['gazakh', 'qazax', 'qazakh'] },
  { code: 'Aghstafa', nameAz: 'Ağstafa', popularSpot: 'Keşikçidağ mağara-məbədi', group: 'Qərb (Gəncə - Göygöl)', lat: 41.1125, lng: 45.4477, isKarabakh: false, aliases: ['aghstafa', 'ağstafa', 'agstafa'] },
  { code: 'Dashkasan', nameAz: 'Daşkəsən', popularSpot: 'Xoşbulaq yaylası', group: 'Qərb (Gəncə - Göygöl)', lat: 40.5202, lng: 46.0779, isKarabakh: false, aliases: ['dashkasan', 'daşkəsən', 'daskesen', 'xoşbulaq'] },
  { code: 'Gadabay', nameAz: 'Gədəbəy', popularSpot: 'Slavyanka / Qanlı körpü', group: 'Qərb (Gəncə - Göygöl)', lat: 40.5699, lng: 45.8107, isKarabakh: false, aliases: ['gadabay', 'gədəbəy', 'gedebey'] },

  // Cənub (Lənkəran - Lerik)
  { code: 'Lankaran', nameAz: 'Lənkəran', popularSpot: 'Xanbulan gölü / Qala / Çay plantasiyaları', group: 'Cənub (Lənkəran - Lerik)', lat: 38.7543, lng: 48.8506, isKarabakh: false, aliases: ['lankaran', 'lənkəran', 'lenkeran', 'xanbulan'] },
  { code: 'Masalli', nameAz: 'Masallı', popularSpot: 'İstisu / Yanardağ / Viləş çayı', group: 'Cənub (Lənkəran - Lerik)', lat: 39.0353, lng: 48.6589, isKarabakh: false, aliases: ['masalli', 'masallı'] },
  { code: 'Lerik', nameAz: 'Lerik', popularSpot: 'Relax / Uzunömürlülər muzeyi / Bibiyoni', group: 'Cənub (Lənkəran - Lerik)', lat: 38.7736, lng: 48.4151, isKarabakh: false, aliases: ['lerik'] },
  { code: 'Yardimli', nameAz: 'Yardımlı', popularSpot: 'Təkdam şəlaləsi', group: 'Cənub (Lənkəran - Lerik)', lat: 38.9059, lng: 48.2405, isKarabakh: false, aliases: ['yardimli', 'yardımlı', 'təkdam'] },
  { code: 'Astara', nameAz: 'Astara', popularSpot: 'Sım kəndi / Yanar bulaq / Bulvar', group: 'Cənub (Lənkəran - Lerik)', lat: 38.4560, lng: 48.8750, isKarabakh: false, aliases: ['astara', 'sım'] },
  { code: 'Jalilabad', nameAz: 'Cəlilabad', popularSpot: 'Alar / Cəlilabad mərkəz', group: 'Cənub (Lənkəran - Lerik)', lat: 39.2052, lng: 48.4919, isKarabakh: false, aliases: ['jalilabad', 'cəlilabad', 'celilabad'] },
  { code: 'Salyan', nameAz: 'Salyan', popularSpot: 'Şirvan Milli Parkı', group: 'Cənub (Lənkəran - Lerik)', lat: 39.5962, lng: 48.9848, isKarabakh: false, aliases: ['salyan'] },

  // Mərkəzi Aran
  { code: 'Barda', nameAz: 'Bərdə', popularSpot: 'Bərdə türbəsi / Tərtərçay sahili', group: 'Mərkəzi Aran', lat: 40.3744, lng: 47.1267, isKarabakh: false, aliases: ['barda', 'bərdə', 'berde'] },
  { code: 'Goychay', nameAz: 'Göyçay', popularSpot: 'Nar bağları / Mərkəz', group: 'Mərkəzi Aran', lat: 40.6506, lng: 47.7422, isKarabakh: false, aliases: ['goychay', 'göyçay', 'goycay'] },
  { code: 'Agsu', nameAz: 'Ağsu', popularSpot: 'Ağsu aşırımı / Orta əsr Ağsu şəhəri', group: 'Mərkəzi Aran', lat: 40.5703, lng: 48.4009, isKarabakh: false, aliases: ['agsu', 'ağsu'] },
  { code: 'Yevlakh', nameAz: 'Yevlax', popularSpot: 'Kür sahili / Mərkəz', group: 'Mərkəzi Aran', lat: 40.6197, lng: 47.1500, isKarabakh: false, aliases: ['yevlakh', 'yevlax'] },
  { code: 'Kurdamir', nameAz: 'Kürdəmir', popularSpot: 'Şirvan düzü / Mərkəz', group: 'Mərkəzi Aran', lat: 40.3453, lng: 48.1509, isKarabakh: false, aliases: ['kurdamir', 'kürdəmir', 'kurdemir'] },

  // Bakı & Abşeron / Qobustan
  { code: 'Baku', nameAz: 'Bakı', popularSpot: 'İçərişəhər / Bulvar / Atəşgah', group: 'Bakı və Abşeron', lat: 40.4093, lng: 49.8671, isKarabakh: false, aliases: ['baku', 'bakı', 'baki', 'abşeron', 'absheron'] },
  { code: 'Sumgayit', nameAz: 'Sumqayıt', popularSpot: 'Xəzər sahili / Bulvar', group: 'Bakı və Abşeron', lat: 40.5897, lng: 49.6686, isKarabakh: false, aliases: ['sumgayit', 'sumqayıt', 'sumqayit'] },
  { code: 'Gobustan', nameAz: 'Qobustan', popularSpot: 'Qayaüstü rəsmlər / Palçıq vulkanları', group: 'Bakı və Abşeron', lat: 40.5326, lng: 48.9273, isKarabakh: false, aliases: ['gobustan', 'qobustan'] },
  { code: 'Khizi', nameAz: 'Xızı', popularSpot: 'Altıağac / Şəkər dağları', group: 'Bakı və Abşeron', lat: 40.9109, lng: 49.0729, isKarabakh: false, aliases: ['khizi', 'xızı', 'xizi', 'altıağac', 'altiagac'] },

  // Naxçıvan MR
  { code: 'Nakhchivan', nameAz: 'Naxçıvan', popularSpot: 'Əshabi-Kəhf / Möminə Xatun türbəsi', group: 'Naxçıvan MR', lat: 39.2089, lng: 45.4122, isKarabakh: false, aliases: ['nakhchivan', 'naxçıvan', 'naxcivan'] },
  { code: 'Ordubad', nameAz: 'Ordubad', popularSpot: 'Gəmiqaya / Pəzməri şəlaləsi', group: 'Naxçıvan MR', lat: 38.9096, lng: 46.0227, isKarabakh: false, aliases: ['ordubad'] },
  { code: 'Shahbuz', nameAz: 'Şahbuz', popularSpot: 'Batabat gölü / Ağbulaq', group: 'Naxçıvan MR', lat: 39.4072, lng: 45.5739, isKarabakh: false, aliases: ['shahbuz', 'şahbuz', 'sahbuz', 'batabat'] },
  { code: 'Julfa', nameAz: 'Culfa', popularSpot: 'Əlincə qalası / Duzdağ', group: 'Naxçıvan MR', lat: 38.9539, lng: 45.6296, isKarabakh: false, aliases: ['julfa', 'culfa', 'əlincə', 'elince'] },
];

export interface AzRegionGroup {
  group: string;
  options: AzRegionMeta[];
}

export const AZ_REGION_GROUPS: AzRegionGroup[] = (() => {
  const map = new Map<string, AzRegionMeta[]>();
  for (const item of AZ_REGIONS_CATALOG) {
    if (!map.has(item.group)) map.set(item.group, []);
    map.get(item.group)!.push(item);
  }
  return Array.from(map.entries()).map(([group, options]) => ({ group, options }));
})();

export function findAzRegion(input?: string | null): AzRegionMeta | null {
  if (!input || typeof input !== 'string') return null;
  const normalized = input.trim().toLowerCase();
  if (!normalized) return null;

  for (const item of AZ_REGIONS_CATALOG) {
    if (
      item.code.toLowerCase() === normalized ||
      item.nameAz.toLowerCase() === normalized ||
      item.aliases.some((alias) => alias.toLowerCase() === normalized)
    ) {
      return item;
    }
  }

  for (const item of AZ_REGIONS_CATALOG) {
    if (
      normalized.includes(item.code.toLowerCase()) ||
      normalized.includes(item.nameAz.toLowerCase()) ||
      item.aliases.some((alias) => alias.length >= 3 && normalized.includes(alias.toLowerCase()))
    ) {
      return item;
    }
  }

  return null;
}

export function getAzRegionLabel(input?: string | null): string {
  if (!input) return '';
  const found = findAzRegion(input);
  return found ? found.nameAz : input.trim();
}

export function getTourRouteRegionLabels(tour?: {
  regions?: string[] | null;
  routeStops?: Array<{ code?: string; name?: string; label?: string }> | null;
  region?: string | null;
  destinationCountry?: string | null;
  additionalCountries?: string[] | null;
  allCountries?: string[] | null;
  type?: string | null;
}): string[] {
  if (!tour) return [];
  if (tour.type === 'FOREIGN') {
    const rawList =
      Array.isArray(tour.allCountries) && tour.allCountries.length > 0
        ? tour.allCountries
        : [
            tour.destinationCountry || tour.region || '',
            ...(Array.isArray(tour.additionalCountries) ? tour.additionalCountries : []),
          ];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of rawList) {
      const label = String(item || '').trim();
      const key = label.toLowerCase();
      if (label && !seen.has(key)) {
        seen.add(key);
        list.push(label);
      }
    }
    return list;
  }
  if (Array.isArray(tour.routeStops) && tour.routeStops.length > 0) {
    return tour.routeStops.map((s) => s.label || getAzRegionLabel(s.code || s.name)).filter(Boolean);
  }
  if (Array.isArray(tour.regions) && tour.regions.length > 0) {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of tour.regions) {
      const label = getAzRegionLabel(r);
      const key = label.toLowerCase();
      if (label && !seen.has(key)) {
        seen.add(key);
        list.push(label);
      }
    }
    if (list.length > 0) return list;
  }
  if (tour.region) {
    return [getAzRegionLabel(tour.region)];
  }
  return [];
}

export function formatTourRouteText(
  tour?: {
    regions?: string[] | null;
    routeStops?: Array<{ code?: string; name?: string; label?: string }> | null;
    region?: string | null;
    destinationCountry?: string | null;
    additionalCountries?: string[] | null;
    allCountries?: string[] | null;
    type?: string | null;
  },
  maxStops?: number
): string {
  const labels = getTourRouteRegionLabels(tour);
  if (labels.length === 0) return '';
  if (maxStops && labels.length > maxStops) {
    const head = labels.slice(0, maxStops).join(' → ');
    return `${head} (+${labels.length - maxStops})`;
  }
  return labels.join(' → ');
}

export function buildTourMapPoints(options: {
  meetingPoint?: string | null;
  meetingLat?: number | null;
  meetingLng?: number | null;
  regions?: string[] | null;
  routeStops?: Array<{ code?: string; name?: string; label?: string; popularSpot?: string | null; lat?: number | null; lng?: number | null }> | null;
}): RouteMapPoint[] {
  const points: RouteMapPoint[] = [];

  const mLat = Number(options.meetingLat);
  const mLng = Number(options.meetingLng);
  if (Number.isFinite(mLat) && Number.isFinite(mLng) && mLat !== 0 && mLng !== 0) {
    points.push({
      id: 'origin',
      label: options.meetingPoint?.trim() || 'Toplanış nöqtəsi',
      subLabel: 'Başlanğıc və Minik Nöqtəsi',
      lat: mLat,
      lng: mLng,
      isOrigin: true,
      order: 0,
    });
  }

  let stopOrder = 1;
  if (Array.isArray(options.routeStops) && options.routeStops.length > 0) {
    for (const s of options.routeStops) {
      const meta = findAzRegion(s.code || s.name || s.label);
      const lat = Number(s.lat ?? meta?.lat);
      const lng = Number(s.lng ?? meta?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
        points.push({
          id: `stop-${s.code || s.name || stopOrder}`,
          code: s.code || s.name,
          label: s.label || meta?.nameAz || s.name || s.code || '',
          subLabel: s.popularSpot || meta?.popularSpot,
          lat,
          lng,
          isOrigin: false,
          order: stopOrder++,
        });
      }
    }
    return points;
  }

  if (Array.isArray(options.regions)) {
    const seen = new Set<string>();
    for (const reg of options.regions) {
      const meta = findAzRegion(reg);
      if (!meta) continue;
      const key = meta.code.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      points.push({
        id: `stop-${meta.code}`,
        code: meta.code,
        label: meta.nameAz,
        subLabel: meta.popularSpot,
        lat: meta.lat,
        lng: meta.lng,
        isOrigin: false,
        order: stopOrder++,
      });
    }
  }

  return points;
}
