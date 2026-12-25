'use client';

import React, { useState, useEffect /* , useCallback */ } from 'react';
import { useNavigate, Link } from '@/shared/navigation';
import { 
  Search, MapPin, Calendar, Users, Star, ShieldCheck, Gift,
  ArrowRight, ChevronRight, ChevronLeft, Percent, PlaneTakeoff, 
  Bus, Flame, Crown, Sparkles, Coffee, Umbrella, Headphones, Award,
  Copy, Check, CheckCircle2, Building2, BadgePercent, CreditCard, TicketCheck
} from 'lucide-react';
import { Tour, Ad, CompanyPublic, CampaignPromo, Hotel } from '@toursales/types';
import { resolveMediaUrl, extractImageList } from '@toursales/ui';
import { tourApi } from '../../modules/tour/api/tourApi';
import { TourCard } from '../../modules/tour/components/TourCard/TourCard';
import { adsApi } from '../../modules/ads/api/adsApi';
import { companyApi } from '../../modules/company/api/companyApi';
import { campaignApi } from '../../modules/campaign/api/campaignApi';
import { hotelApi } from '../../modules/hotel/api/hotelApi';
import { useAuth } from '../../shared/context/AuthContext';
import { useCurrency } from '../../shared/context/CurrencyContext';
import { useToast } from '../../shared/context/ToastContext';
import './HomePage.css';

// Fallback high-res platform banners when vendor ads are initializing
const DEFAULT_HERO_SLIDES = [
  {
    id: 'default-1',
    title: 'Yay tətili planlarına',
    titleHighlight: 'indidən başlayın.',
    subtitle: 'Bütün beynəlxalq istiqamətlərdə 30%-dək qənaət və lisenziyalı agentlik zəmanəti.',
    image: 'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=80&w=2000',
    badge: 'Erkən Rezervasiya',
    link: '/tours?category=FOREIGN',
    price: 450,
    tourType: 'FOREIGN',
    isAd: false,
  },
  {
    id: 'default-2',
    title: 'Dağların zirvəsində',
    titleHighlight: 'unudulmaz anlar.',
    subtitle: 'Şahdağ, Quba və Qəbələ turlarında canlı oturacaq seçimi ilə yerinizi zəmanətə alın.',
    image: 'https://images.unsplash.com/photo-1548777123-e216912df7d8?auto=format&fit=crop&q=80&w=2000',
    badge: 'Daxili Turlar',
    link: '/tours?category=DOMESTIC',
    price: 25,
    tourType: 'DOMESTIC',
    isAd: false,
  },
  {
    id: 'default-3',
    title: 'Kapadokyanın',
    titleHighlight: 'sehrli səması.',
    subtitle: 'Hava şarları, yeraltı şəhərlər və premium otellərdə qrup və fərdi səyahətlər.',
    image: 'https://images.unsplash.com/photo-1506459225024-1428097a7e18?auto=format&fit=crop&q=80&w=2000',
    badge: 'Kəşf Et',
    link: '/tours',
    price: 290,
    tourType: 'FOREIGN',
    isAd: false,
  },
];

// Curated destinations for Bento navigation
const TRENDING_DESTINATIONS = [
  { id: 'd1', name: 'İstanbul, Türkiyə', count: 'Populyar', image: 'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&q=80&w=600', link: '/tours?q=Istanbul' },
  { id: 'd2', name: 'Quba & Şahdağ', count: 'Həftəsonu', image: 'https://images.unsplash.com/photo-1548777123-e216912df7d8?auto=format&fit=crop&q=80&w=600', link: '/tours?q=Quba' },
  { id: 'd3', name: 'Dubay, BƏƏ', count: 'VIP İstiqamət', image: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&q=80&w=600', link: '/tours?q=Dubay' },
  { id: 'd4', name: 'Qəbələ & İsmayıllı', count: 'Təbiət', image: 'https://images.unsplash.com/photo-1596422846543-75c6fc197f07?auto=format&fit=crop&q=80&w=600', link: '/tours?q=Qebele' },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { formatPrice } = useCurrency();
  const { success } = useToast();

  // Dynamic States from Backend APIs
  const [heroSlides, setHeroSlides] = useState<any[]>(DEFAULT_HERO_SLIDES);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [tours, setTours] = useState<Tour[]>([]);
  const [featuredHotels, setFeaturedHotels] = useState<Hotel[]>([]);
  const [trendingDestinations, setTrendingDestinations] = useState<any[]>(TRENDING_DESTINATIONS);
  const [companies, setCompanies] = useState<CompanyPublic[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<CampaignPromo | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);

  // Search Engine State (Multi-Tab)
  const [searchTab, setSearchTab] = useState<'DOMESTIC' | 'FOREIGN' | 'HOTEL'>('DOMESTIC');
  const [searchDestination, setSearchDestination] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchPax, setSearchPax] = useState('2');

  // 1. Fetch Dynamic Data from APIs
  useEffect(() => {
    let isMounted = true;

    const loadAllHomeData = async () => {
      try {
        setLoading(true);

        // Fetch vendor ads, tours, trending destinations, companies, active campaigns and hotels in parallel
        const [adsRes, toursRes, companiesRes, campaignsRes, destRes, hotelsRes] = await Promise.allSettled([
          adsApi.getPublicAds('HERO', 5),
          tourApi.getTours({ limit: 20 }),
          companyApi.getPublicCompanies(8),
          campaignApi.getActiveCampaigns(),
          tourApi.getTrendingDestinations(),
          hotelApi.searchHotels({ limit: 4 }),
        ]);

        if (!isMounted) return;

        // Process Hero Ads
        if (adsRes.status === 'fulfilled' && adsRes.value && adsRes.value.length > 0) {
          const dynamicAdSlides = adsRes.value.map((ad: Ad) => {
            let img = resolveMediaUrl(ad.imageUrl);
            if (!img && ad.tour?.images) {
              img = extractImageList(ad.tour.images)[0] || '';
            }

            // Sanitize ad title and subtitle to prevent test gibberish or duplicated titles
            const rawTitle = (ad.title || '').trim();
            const hasVowels = /[aeiouyəöüıi]/i.test(rawTitle);
            const isGibberish = !rawTitle || rawTitle.length < 3 || !hasVowels || /^[bcdfghjklmnpqrstvwxyz]{4,}$/i.test(rawTitle) || /^[a-z0-9_-]{8,}$/i.test(rawTitle);
            const tourTitle = ad.tour?.title || '';
            const displayTitle = isGibberish ? (tourTitle || 'Eksklüziv Səyahət Təklifi') : rawTitle;
            const companyTag = ad.companyName ? `• ${ad.companyName}` : '';
            
            const rawDesc = (((ad as any).description || (ad.tour as any)?.description || '') as string).trim();
            const descHasVowels = /[aeiouyəöüıi]/i.test(rawDesc);
            const isDescGibberish = !rawDesc || rawDesc.length < 6 || !descHasVowels;

            let displaySubtitle = '';
            if (!isDescGibberish) {
              displaySubtitle = rawDesc;
            } else if (tourTitle && tourTitle !== displayTitle) {
              displaySubtitle = `${tourTitle} — Xüsusi partnyor təklifi və endirimli qiymət.`;
            } else if (ad.tour?.type === 'FOREIGN') {
              displaySubtitle = 'Uçuş, transfer, 4-5* oteldə yerləşmə və səyahət sığortası daxil tam paket.';
            } else if (ad.tour?.type === 'DOMESTIC') {
              displaySubtitle = 'Komfortlu nəqliyyat, peşəkar bələdçi və canlı oturacaq seçimi ilə zəmanətli tur.';
            } else {
              displaySubtitle = 'Lisenziyalı partnyor agentlikdən rəsmi səyahət zəmanəti və xüsusi qiymət.';
            }

            return {
              id: ad.id,
              title: displayTitle,
              titleHighlight: companyTag,
              subtitle: displaySubtitle,
              image: resolveMediaUrl(img, 'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=80&w=2000'),
              badge: ad.companyName ? `Sponsorlu • ${ad.companyName}` : 'Sponsorlu Təklif',
              link: ad.tourId ? `/tours/${ad.tourId}` : (ad.linkUrl || '/tours'),
              price: ad.tour?.price,
              tourType: ad.tour?.type,
              isAd: true,
              ad,
            };
          });

          // If vendor ads exist, show them first, supplementing with default slides if needed
          const combinedSlides = dynamicAdSlides.length < 3 
            ? [...dynamicAdSlides, ...DEFAULT_HERO_SLIDES.slice(0, 3 - dynamicAdSlides.length)]
            : dynamicAdSlides;
          setHeroSlides(combinedSlides);
        }

        // Process Tours
        if (toursRes.status === 'fulfilled' && toursRes.value?.data) {
          setTours(toursRes.value.data);
        }

        // Process Trending Destinations from database
        if (destRes.status === 'fulfilled' && destRes.value && destRes.value.length > 0) {
          setTrendingDestinations(destRes.value);
        }

        // Process Featured Hotels & Resorts
        if (hotelsRes.status === 'fulfilled' && hotelsRes.value?.hotels && hotelsRes.value.hotels.length > 0) {
          setFeaturedHotels(hotelsRes.value.hotels);
        }

        // Process Companies
        if (companiesRes.status === 'fulfilled' && companiesRes.value) {
          setCompanies(companiesRes.value);
        }

        // Process Active Campaigns
        if (campaignsRes.status === 'fulfilled' && campaignsRes.value?.data && campaignsRes.value.data.length > 0) {
          setActiveCampaign(campaignsRes.value.data[0]);
        }
      } catch (err) {
        console.error('Failed to load home page dynamic data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadAllHomeData();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Slayder avtomatik keçidi (6 saniyə)
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev === heroSlides.length - 1 ? 0 : prev + 1));
    }, 6000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const nextSlide = () => setCurrentSlide((prev) => (prev === heroSlides.length - 1 ? 0 : prev + 1));
  const prevSlide = () => setCurrentSlide((prev) => (prev === 0 ? heroSlides.length - 1 : prev - 1));

  // Click handler for Hero Slide (records vendor ad click)
  const handleSlideClick = (slide: any) => {
    if (slide.isAd && slide.ad?.id) {
      adsApi.recordClick(slide.ad.id);
    }
    if (slide.link) {
      if (slide.link.startsWith('http')) {
        window.open(slide.link, '_blank');
      } else {
        navigate(slide.link);
      }
    }
  };

  // Search execution (Multi-Tab routing)
  const handleSearch = () => {
    const params = new URLSearchParams();
    if (searchDestination.trim()) params.append('q', searchDestination.trim());
    if (searchDate.trim()) params.append('date', searchDate.trim());
    if (searchPax.trim()) params.append('pax', searchPax.trim());

    if (searchTab === 'HOTEL') {
      if (searchDestination.trim()) {
        params.append('city', searchDestination.trim());
      }
      navigate(`/hotels?${params.toString()}`);
    } else if (searchTab === 'FOREIGN') {
      params.append('type', 'FOREIGN');
      navigate(`/tours?${params.toString()}`);
    } else {
      params.append('type', 'DOMESTIC');
      navigate(`/tours?${params.toString()}`);
    }
  };

  // Promo code copy handler
  const handleCopyPromo = (code: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    success(`"${code}" promo kodu kopyalandı! Rezervasiya zamanı tətbiq edin.`, 'Kupon Aktivdir');
    setTimeout(() => setCopiedCode(false), 3000);
  };

  // Segmented Tour Lists
  const vipTours = tours.filter((t) => t.isVIP || (t.company?.rating && t.company.rating >= 4.8)).slice(0, 4);
  const domesticTours = tours.filter((t) => t.type === 'DOMESTIC' || !t.destinationCountry || t.destinationCountry.toLowerCase().includes('az')).slice(0, 4);
  const foreignTours = tours.filter((t) => t.type === 'FOREIGN' || (t.destinationCountry && !t.destinationCountry.toLowerCase().includes('az'))).slice(0, 4);

  // Fallback subset if categories are not yet differentiated in database
  const finalVipTours = vipTours.length > 0 ? vipTours : tours.slice(0, 4);
  const finalDomesticTours = domesticTours.length > 0 ? domesticTours : tours.slice(0, 4);
  const finalForeignTours = foreignTours.length > 0 ? foreignTours : tours.slice(2, 6);

  // Skeleton Card Renderer
  const renderSkeletonCard = (key: number) => (
    <div key={key} className="web-skeleton-card">
      <div className="web-skeleton-thumb" />
      <div className="web-skeleton-body">
        <div className="web-skeleton-line web-skeleton-line-sm" />
        <div className="web-skeleton-line web-skeleton-line-lg" />
        <div className="web-skeleton-line web-skeleton-line-md" />
        <div className="web-skeleton-line web-skeleton-line-sm" style={{ marginTop: 12 }} />
      </div>
    </div>
  );

  return (
    <div className="web-home-container-page">
      
      {/* 1. HERO SLIDESHOW WITH DYNAMIC VENDOR ADS & BENTO SEARCH ENGINE */}
      <section className="web-hero-section-wrapper">
        <div className="web-slider-container">
          {heroSlides.map((slide, index) => (
            <div 
              key={slide.id} 
              className={`web-slide ${index === currentSlide ? 'web-active-slide' : ''}`}
              style={{ backgroundImage: `url(${resolveMediaUrl(slide.image)})` }}
              onClick={() => handleSlideClick(slide)}
              role="button"
              tabIndex={0}
            >
              <div className="web-slide-overlay">
                <div className="web-slide-content">
                  {slide.isAd ? (
                    <span className="web-sponsored-badge">
                      <Sparkles size={13} /> {slide.badge}
                    </span>
                  ) : (
                    <span className="web-hero-tagline">
                      <Flame size={14} /> {slide.badge}
                    </span>
                  )}
                  <h1 className="web-hero-title">
                    {slide.title}
                    {slide.titleHighlight ? (
                      <>
                        {' '}
                        <span>{slide.titleHighlight}</span>
                      </>
                    ) : null}
                  </h1>
                  <p className="web-hero-subtitle">{slide.subtitle}</p>

                  <div className="web-hero-cta-action-row">
                    <button 
                      type="button" 
                      className="web-hero-slide-cta-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSlideClick(slide);
                      }}
                    >
                      <span>Turu İncələ</span>
                      <ArrowRight size={16} />
                    </button>

                    {slide.price && (
                      <span className="web-hero-price-pill">
                        {formatPrice(Number(slide.price))}-dən başlayan qiymət
                      </span>
                    )}

                    {slide.tourType === 'FOREIGN' && (
                      <span className="web-hero-tour-type-pill foreign">
                        <PlaneTakeoff size={13} /> Aviabilet & Otel Daxil
                      </span>
                    )}
                    {slide.tourType === 'DOMESTIC' && (
                      <span className="web-hero-tour-type-pill domestic">
                        <Bus size={13} /> Komfortlu Nəqliyyat
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          
          <button className="web-slider-btn-prev" onClick={prevSlide} aria-label="Əvvəlki"><ChevronLeft size={24} /></button>
          <button className="web-slider-btn-next" onClick={nextSlide} aria-label="Sonrakı"><ChevronRight size={24} /></button>
          
          <div className="web-slider-dots">
            {heroSlides.map((_, idx) => (
              <span 
                key={idx} 
                className={`web-dot ${idx === currentSlide ? 'web-active-dot' : ''}`} 
                onClick={() => setCurrentSlide(idx)}
              />
            ))}
          </div>
        </div>

        {/* Integrated Floating Bento Search Engine */}
        <div className="web-search-engine-container">
          {/* AI Concierge Interactive Prompt Bar */}
          <div className="web-hero-ai-bar" onClick={() => window.dispatchEvent(new CustomEvent('open-ai-concierge'))}>
            <div className="web-ai-bar-left">
              <span className="web-ai-bar-badge">
                <Sparkles size={13} /> AI Concierge
              </span>
              <span className="web-ai-bar-text">
                "4 nəfərlik ailə üçün 450 AZN büdcə ilə Qəbələdə sakit istirahət..."
              </span>
            </div>
            <div className="web-ai-bar-action">
              <span>Süni İntellektlə Planla</span>
              <ArrowRight size={13} />
            </div>
          </div>
          {/* Multi-Tab Selector Row */}
          <div className="web-search-tabs-row" role="tablist">
            <button 
              type="button" 
              role="tab"
              aria-selected={searchTab === 'DOMESTIC'}
              className={`web-search-tab-pill ${searchTab === 'DOMESTIC' ? 'active' : ''}`}
              onClick={() => {
                setSearchTab('DOMESTIC');
                setSearchDestination('');
              }}
            >
              <Bus size={15} />
              <span>Daxili Turlar</span>
            </button>

            <button 
              type="button" 
              role="tab"
              aria-selected={searchTab === 'FOREIGN'}
              className={`web-search-tab-pill ${searchTab === 'FOREIGN' ? 'active' : ''}`}
              onClick={() => {
                setSearchTab('FOREIGN');
                setSearchDestination('');
              }}
            >
              <PlaneTakeoff size={15} />
              <span>Xarici Turlar (Uçuş)</span>
            </button>

            <button 
              type="button" 
              role="tab"
              aria-selected={searchTab === 'HOTEL'}
              className={`web-search-tab-pill ${searchTab === 'HOTEL' ? 'active' : ''}`}
              onClick={() => {
                setSearchTab('HOTEL');
                setSearchDestination('');
              }}
            >
              <Building2 size={15} />
              <span>Otellər & Rezortlar</span>
            </button>
          </div>

          <div className="web-search-inner-grid">
            <div className="web-search-field-group">
              <div className="web-search-icon-field">
                {searchTab === 'DOMESTIC' && <MapPin size={20} />}
                {searchTab === 'FOREIGN' && <PlaneTakeoff size={20} />}
                {searchTab === 'HOTEL' && <Building2 size={20} />}
              </div>
              <div className="web-search-text-fields">
                <label>
                  {searchTab === 'DOMESTIC' && 'İstiqamət / Region'}
                  {searchTab === 'FOREIGN' && 'Ölkə və ya Şəhər'}
                  {searchTab === 'HOTEL' && 'Şəhər və ya Otel Adı'}
                </label>
                <input 
                  type="text" 
                  list="search-destination-suggestions"
                  placeholder={
                    searchTab === 'DOMESTIC' 
                      ? 'Quba, Şuşa, Şəki, Qəbələ...' 
                      : searchTab === 'FOREIGN'
                      ? 'Türkiyə, Dubay, Gürcüstan, Misir...'
                      : 'Bakı, Şahdağ, Qəbələ, Quba...'
                  }
                  value={searchDestination}
                  onChange={(e) => setSearchDestination(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                <datalist id="search-destination-suggestions">
                  {searchTab === 'DOMESTIC' && (
                    <>
                      <option value="Şuşa" />
                      <option value="Xankəndi" />
                      <option value="Quba & Şahdağ" />
                      <option value="Qəbələ" />
                      <option value="Şəki" />
                      <option value="Lənkəran & Lerik" />
                      <option value="Göygöl & Gəncə" />
                      <option value="İsmayıllı" />
                    </>
                  )}
                  {searchTab === 'FOREIGN' && (
                    <>
                      <option value="İstanbul, Türkiyə" />
                      <option value="Dubay, BƏƏ" />
                      <option value="Tbilisi, Gürcüstan" />
                      <option value="Şarm əl-Şeyx, Misir" />
                      <option value="Antalya, Türkiyə" />
                      <option value="Kapadokya, Türkiyə" />
                    </>
                  )}
                  {searchTab === 'HOTEL' && (
                    <>
                      <option value="Bakı" />
                      <option value="Şahdağ" />
                      <option value="Qəbələ" />
                      <option value="Quba" />
                      <option value="Şəki" />
                      <option value="Şamaxı" />
                      <option value="Lənkəran" />
                      <option value="Naftalan" />
                    </>
                  )}
                </datalist>
              </div>
            </div>

            <div className="web-search-divider"></div>

            <div className="web-search-field-group">
              <div className="web-search-icon-field"><Calendar size={20} /></div>
              <div className="web-search-text-fields">
                <label>
                  {searchTab === 'FOREIGN' ? 'Uçuş Tarixi' : 'Çıxış Tarixi'}
                </label>
                <input 
                  type="date" 
                  min={new Date().toISOString().split('T')[0]}
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
              </div>
            </div>

            <div className="web-search-divider"></div>

            <div className="web-search-field-group">
              <div className="web-search-icon-field"><Users size={20} /></div>
              <div className="web-search-text-fields">
                <label>
                  Sərnişin Sayı
                </label>
                <select 
                  value={searchPax}
                  onChange={(e) => setSearchPax(e.target.value)}
                >
                  <option value="1">1 nəfər (Fərdi)</option>
                  <option value="2">2 nəfər (Cütlük)</option>
                  <option value="3">3 nəfər</option>
                  <option value="4">4 nəfər (Ailə)</option>
                  <option value="5">5+ nəfər (Qrup)</option>
                </select>
              </div>
            </div>

            <button className="web-btn-search-execute" onClick={handleSearch}>
              <Search size={18} />
              <span>Axtar</span>
            </button>
          </div>
        </div>
      </section>

      {/* 1.5 TRUST & AFFORDABILITY STRIP */}
      <section className="web-trust-strip" aria-label="Platforma Üstünlükləri">
        <div className="web-trust-strip-item">
          <div className="web-trust-strip-icon">
            <ShieldCheck size={18} strokeWidth={1.75} />
          </div>
          <div className="web-trust-strip-text">
            <strong>Dövlət Lisenziyalı Agentliklər</strong>
            <span>Yalnız rəsmi qeydiyyatlı şirkətlər</span>
          </div>
        </div>
        <div className="web-trust-strip-item">
          <div className="web-trust-strip-icon">
            <BadgePercent size={18} strokeWidth={1.75} />
          </div>
          <div className="web-trust-strip-text">
            <strong>Ən Sərfəli Birbaşa Qiymət</strong>
            <span>Əlavə komissiyasız şəffaf tariflər</span>
          </div>
        </div>
        <div className="web-trust-strip-item">
          <div className="web-trust-strip-icon">
            <CreditCard size={18} strokeWidth={1.75} />
          </div>
          <div className="web-trust-strip-text">
            <strong>30% İlkin Ödəniş &amp; 0% Taksit</strong>
            <span>Büdcəni yormadan rahat bron</span>
          </div>
        </div>
        <div className="web-trust-strip-item">
          <div className="web-trust-strip-icon">
            <TicketCheck size={18} strokeWidth={1.75} />
          </div>
          <div className="web-trust-strip-text">
            <strong>Canlı Oturacaq &amp; QR Vauçer</strong>
            <span>Dərhal təsdiqlənən rəsmi bilet</span>
          </div>
        </div>
      </section>

      {/* 2. VIP TOURS CAROUSEL (Corporate Featured Packages) */}
      <section className="web-vip-carousel-section">
        <div className="web-section-header-flex">
          <div>
            <div className="web-vip-section-tag"><Crown size={14} strokeWidth={1.75} /> Seçilmiş Paketlər</div>
            <h2 className="web-section-main-title">VIP Səyahət Paketləri</h2>
            <p className="web-section-sub-title">5 ulduzlu otellər, VIP transferlər və tam fərdi yanaşma ilə təşkil olunmuş xüsusi turlar.</p>
          </div>
          <Link to="/tours" className="web-btn-view-all-links-vip">Hamısına bax <ArrowRight size={16} /></Link>
        </div>
        <div className="web-tours-carousel">
          {loading 
            ? [1, 2, 3, 4].map(renderSkeletonCard)
            : finalVipTours.map(tour => <TourCard key={tour.id} tour={tour} />)
          }
        </div>
      </section>

      {/* 3. TRENDING DESTINATIONS (Dynamic Database-Driven Bento Grid) */}
      <section className="web-destinations-section">
        <div className="web-section-header">
          <h2 className="web-section-main-title">Populyar İstiqamətlər</h2>
          <p className="web-section-sub-title">İstifadəçilərimizin ən çox üstünlük verdiyi şəhərlər və təbiət qoynunda məkanlar.</p>
        </div>
        <div className="web-destinations-grid">
          {trendingDestinations.map((dest) => (
            <Link to={dest.link} key={dest.id} className="web-destination-card">
              <img src={resolveMediaUrl(dest.image)} alt={dest.name} className="web-dest-image" loading="lazy" />
              <div className="web-dest-overlay">
                <h3 className="web-dest-name">{dest.name}</h3>
                <span className="web-dest-count">{dest.count}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. DAXİLİ TURLAR CAROUSEL */}
      <section className="web-carousel-section">
        <div className="web-section-header-flex">
          <div>
            <h2 className="web-section-main-title">Bu Həftəsonu Daxili Turlar</h2>
            <p className="web-section-sub-title">Azərbaycanın hər qarışını kəşf edin. Rahat avtobuslar və peşəkar bələdçilərlə.</p>
          </div>
          <Link to="/tours?category=DOMESTIC" className="web-btn-view-all-links">Hamısına bax <ArrowRight size={16} /></Link>
        </div>
        <div className="web-tours-carousel">
          {loading 
            ? [1, 2, 3, 4].map(renderSkeletonCard)
            : finalDomesticTours.map(tour => <TourCard key={tour.id} tour={tour} />)
          }
        </div>
      </section>

      {/* 4.5 SEÇİLMİŞ OTELLƏR VƏ REZORTLAR (Hotels & Resorts Showcase) */}
      {featuredHotels.length > 0 && (
        <section className="web-hotels-carousel-section">
          <div className="web-section-header-flex">
            <div>
              <div className="web-hotel-section-tag"><Building2 size={16} /> Premium Yerləşmə</div>
              <h2 className="web-section-main-title">Seçilmiş Otellər və Rezortlar</h2>
              <p className="web-section-sub-title">Lüks dağ kurortları, sağlamlıq mərkəzləri və 4-5 ulduzlu otellərdə birbaşa rezervasiya.</p>
            </div>
            <Link to="/hotels" className="web-btn-view-all-links">Bütün Otellər <ArrowRight size={16} /></Link>
          </div>
          <div className="web-tours-carousel">
            {featuredHotels.map(hotel => {
              const hotelImage = resolveMediaUrl(hotel.featuredImage) || extractImageList(hotel.images, ['https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=800'])[0];
              const minPrice = hotel.minPrice || 120;
              return (
                <div 
                  key={hotel.id} 
                  className="web-tour-product-card web-hotel-product-card"
                  onClick={() => navigate(`/hotels/${hotel.id}`)}
                >
                  <div className="web-tour-thumbnail-wrapper">
                    <img src={hotelImage} alt={hotel.name} className="web-tour-img" loading="lazy" />
                    <span className="web-floating-card-badge hotel-star">
                      <Star size={11} fill="#f59e0b" color="#f59e0b" /> {hotel.starRating || 5} Ulduzlu Otel
                    </span>
                    <div className="web-hotel-city-badge">
                      <MapPin size={11} /> {hotel.city || 'Azərbaycan'}
                    </div>
                  </div>

                  <div className="web-tour-product-meta-body">
                    <div className="web-operator-row">
                      <span className="web-hotel-category-tag">{hotel.category?.replace(/_/g, ' ') || 'LUXURY RESORT'}</span>
                      <div className="web-rating-info-group">
                        <Star size={14} className="web-star-rating-icon" />
                        <span>{(hotel.rating || 4.9).toFixed(1)}</span>
                      </div>
                    </div>

                    <h3 className="web-tour-title-heading">{hotel.name}</h3>

                    <div className="web-fintech-row">
                      {hotel.allowInstallments && (
                        <span className="web-fintech-tag installment">
                          <CreditCard size={11} /> 12 ay 0% Taksit
                        </span>
                      )}
                      {hotel.allowDeposit && (
                        <span className="web-fintech-tag deposit">
                          <Percent size={11} /> 30% Depozit
                        </span>
                      )}
                    </div>

                    <div className="web-tour-price-row">
                      <div className="web-price-meta-block">
                        <span>1 Gecəlik Qiymət</span>
                        <h4>{formatPrice(minPrice)}</h4>
                      </div>
                      <button className="web-btn-product-redirect">
                        Otaq Seç
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. PARTNER TOURISM AGENCIES & COMPANIES SHOWCASE */}
      {companies.length > 0 && (
        <section className="web-companies-section">
          <div className="web-section-header-flex">
            <div>
              <div className="web-vip-section-tag"><Building2 size={16} /> Rəsmi Tərəfdaşlar</div>
              <h2 className="web-section-main-title">Lisenziyalı Turizm Şirkətləri</h2>
              <p className="web-section-sub-title">Dövlət reyestrindən keçmiş, yüksək müştəri məmnuniyyətinə sahib partnyor agentliklər.</p>
            </div>
            <Link to="/tours" className="web-btn-view-all-links">Bütün Agentliklər <ArrowRight size={16} /></Link>
          </div>
          <div className="web-companies-grid">
            {companies.map((company) => (
              <Link 
                to={`/tours?companyId=${company.id}`} 
                key={company.id} 
                className="web-company-card"
              >
                <div className="web-company-avatar-box">
                  {company.logoUrl ? (
                    <img src={resolveMediaUrl(company.logoUrl)} alt={company.name} className="web-company-avatar-img" />
                  ) : (
                    <Building2 size={30} color="#1d4ed8" strokeWidth={1.75} />
                  )}
                </div>

                <div className="web-company-name-row">
                  <span className="web-company-name">{company.name}</span>
                  <ShieldCheck size={16} className="web-verified-icon" />
                </div>

                <span className="web-company-city">
                  <MapPin size={12} /> {company.city || 'Bakı, Azərbaycan'}
                </span>

                <div className="web-company-meta-bar">
                  <div className="web-company-rating-box">
                    <Star size={14} fill="#b45309" color="#b45309" />
                    <span>{Number(company.rating) > 0 ? Number(company.rating).toFixed(1) : 'Yeni'}</span>
                  </div>
                  <span className="web-company-tours-count">
                    {company.activeTourCount ? `${company.activeTourCount} Aktiv Tur` : 'Dövlət Lisenziyalı'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 5.5 CUSTOM TOUR BUILDER & B2B TENDER PROMO BANNER */}
      <section className="web-custom-tour-promo-section">
        <div className="web-custom-tour-promo-card">
          <div className="web-custom-tour-promo-content">
            <div className="web-custom-tour-tag">
              <Sparkles size={16} /> Fərdi & Korporativ Səyahət
            </div>
            <h2 className="web-custom-tour-title">Standart turlar sizi qane etmir? Öz fərdi marşrutunuzu qurun!</h2>
            <p className="web-custom-tour-desc">
              İstiqamətləri, nəqliyyat növünü, otel dərəcəsini və büdcənizi seçin. Tərəfdaş turizm agentlikləri sorğunuz üzrə tenderdə yarışaraq sizə ən sərfəli fərdi təkliflərini göndərsin.
            </p>
            <div className="web-custom-tour-features">
              <div className="web-ct-feat"><Check size={16} color="#10b981" /> Canlı qiymət kalkulyatoru</div>
              <div className="web-ct-feat"><Check size={16} color="#10b981" /> Agentliklərin birbaşa təklifləri</div>
              <div className="web-ct-feat"><Check size={16} color="#10b981" /> 30% ilkin depozit və hissə-hissə ödəniş</div>
            </div>
            <Link to="/custom-tour" className="web-btn-create-custom-tour">
              <span>Turunu Quraşdırmağa Başla</span>
              <ArrowRight size={18} />
            </Link>
          </div>
          <div className="web-custom-tour-visual">
            <div className="web-custom-tour-preview-card">
              <div className="web-ct-badge">Canlı Tender Rejimi</div>
              <h4>Bakı — Şəki — Qax Marşrutu</h4>
              <p className="web-ct-preview-sub">Mercedes Vito (7 nəfərlik) • 4 Ulduz • Bələdçi daxil</p>
              <div className="web-ct-bids-pill">
                <span className="web-ct-bid-count">5 Agentlik Təklif Etdi</span>
                <span className="web-ct-bid-price">1,250 AZN-dən</span>
              </div>
              <div className="web-ct-preview-stats">
                <div>
                  <strong>3 Gün / 2 Gecə</strong>
                  <span>Müddət</span>
                </div>
                <div>
                  <strong>100% Sığortalı</strong>
                  <span>Lisenziyalı</span>
                </div>
                <div>
                  <strong>30% Depozit</strong>
                  <span>İlkin ödəniş</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. DYNAMIC CAMPAIGN BANNER WITH 1-CLICK PROMO CODE COPY */}
      <section className="web-campaign-section">
        <div className="web-campaign-container">
          <div className="web-campaign-icon-box"><Percent size={28} /></div>
          <div className="web-campaign-body">
            <h4>
              {activeCampaign 
                ? `${activeCampaign.discountType === 'FIXED' ? `${activeCampaign.discountValue} AZN` : `${activeCampaign.discountValue}%`} Endirim — ${activeCampaign.promoCode}` 
                : 'Xarici Səyahətlərdə Erkən Rezervasiya (Early Bird)'}
            </h4>
            <p>
              {activeCampaign?.description || 'İlkin 20% ödəniş etməklə yerinizi sabitləyib qalan məbləği turun başlamasına 10 gün qalmış tamamlayın.'}
            </p>
            {activeCampaign?.promoCode && (
              <div className="web-promo-code-container">
                <span className="web-promo-code-text">{activeCampaign.promoCode}</span>
                <button 
                  className="web-btn-copy-promo" 
                  onClick={(e) => handleCopyPromo(activeCampaign.promoCode, e)}
                  title="Promo kodu kopyala"
                >
                  {copiedCode ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  <span>{copiedCode ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
                </button>
              </div>
            )}
          </div>
          <Link to="/campaigns" className="web-btn-campaign-action">
            Bütün Kampaniyalar <ChevronRight size={16} />
          </Link>
        </div>
      </section>

      {/* 7. XARİCİ TURLAR CAROUSEL */}
      <section className="web-carousel-section">
        <div className="web-section-header-flex">
          <div>
            <h2 className="web-section-main-title">Beynəlxalq Səyahətlər</h2>
            <p className="web-section-sub-title">Uçuş və otel daxil tam paketlər. Viza dəstəyi və lüks xidmət təminatı ilə.</p>
          </div>
          <Link to="/tours?category=FOREIGN" className="web-btn-view-all-links">Hamısına bax <ArrowRight size={16} /></Link>
        </div>
        <div className="web-tours-carousel">
          {loading 
            ? [1, 2, 3, 4].map(renderSkeletonCard)
            : finalForeignTours.map(tour => <TourCard key={tour.id} tour={tour} />)
          }
        </div>
      </section>

      {/* 8. LOYALTY & REWARDS ECOSYSTEM (Apple Wallet Style) */}
      <section className="web-rewards-ecosystem-section">
        <div className="web-rewards-layout-split">
          <div className="web-rewards-text-details">
            <div className="web-badge-promo">
              <Sparkles size={14} /> İstifadəçi Sadiqliyi
            </div>
            <h2 className="web-rewards-main-title">Səyahət etdikcə qazandıran xal ekosistemi</h2>
            <p className="web-rewards-paragraph">
              Biz hər rezervasiyada sizə rəqəmsal şəbəkəmizdə keçərli olan <strong>Səyahət Xalları (Travel Points)</strong> təqdim edirik. Bu xalları yalnız platforma daxilində eksklüziv hədiyyələrə xərcləyə bilərsiniz.
            </p>

            <div className="web-rewards-feature-grid">
              <div className="web-reward-feature-item">
                <div className="web-reward-icon-wrapper"><Coffee size={20} /></div>
                <div>
                  <h5>Kafe & Restoran Kuponları</h5>
                  <p>Yığılan 100 xal şəhərin populyar kafe şəbəkələrində pulsuz kofe və ya desert kuponuna çevrilir.</p>
                </div>
              </div>
              <div className="web-reward-feature-item">
                <div className="web-reward-icon-wrapper-blue"><Umbrella size={20} /></div>
                <div>
                  <h5>Səyahət Sığortası Zəmanəti</h5>
                  <p>200 xala malik olan istifadəçilər növbəti beynəlxalq səyahətlərində pulsuz sığorta paketi qazanırlar.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Virtual Loyalty Card */}
          <div className="web-rewards-visual-card-box">
            <Link to="/account/loyalty" className="web-virtual-loyalty-card">
              <div className="web-vcard-header">
                <div className="web-vcard-brand">
                  <Gift size={16} /> TOURSALES
                </div>
                <ShieldCheck size={20} className="web-vcard-shield" />
              </div>
              
              <div className="web-vcard-body">
                <span className="web-vcard-label">
                  {isAuthenticated ? 'İstifadə edilə bilən balansınız' : 'Xoşgəldin Hədiyyəsi'}
                </span>
                <div className="web-vcard-points-wrap">
                  <h2 className="web-vcard-points">
                    {isAuthenticated ? (user?.loyaltyPoints ?? 0).toLocaleString() : '+100'}
                  </h2>
                  <span className="web-vcard-currency">XAL</span>
                </div>
              </div>

              <div className="web-vcard-footer">
                <div className="web-vcard-user">
                  <span className="web-vcard-name">
                    {isAuthenticated ? (user?.name || 'Hörmətli İstifadəçi') : 'Qonaq İstifadəçi'}
                  </span>
                  <span className="web-vcard-member-since">
                    {isAuthenticated ? 'Aktiv Üzv' : 'Qeydiyyatdan keç və qazan'}
                  </span>
                </div>
              </div>

              {/* Decorator Circles */}
              <div className="web-circle1"></div>
              <div className="web-circle2"></div>
              <div className="web-card-glare"></div>
            </Link>
          </div>
        </div>
      </section>

      {/* 9. TRUST FACTOR & MERCHANT ASSURANCE */}
      <section className="web-assurance-section">
        <div className="web-section-header-centered">
          <h2 className="web-assurance-main-title">Tam Təhlükəsiz Rezervasiya Modulu</h2>
          <p className="web-assurance-sub-title">Müştəri məmnuniyyətini qoruyan və maliyyə itkilərini sıfırlayan təhlükəsizlik alətləri.</p>
        </div>

        <div className="web-assurance-grid">
          <div className="web-assurance-item-card">
            <div className="web-assurance-icon-frame"><CheckCircle2 size={22} strokeWidth={1.75} /></div>
            <h4>Yoxlanılmış Lisenziya (Verified)</h4>
            <p>Sistemə yalnız rəsmi dövlət reyestrindən keçmiş, hüquqi şəxs statuslu lisenziyalı agentliklər daxil ola bilər.</p>
          </div>
          <div className="web-assurance-item-card">
            <div className="web-assurance-icon-frame"><Award size={22} strokeWidth={1.75} /></div>
            <h4>Avtomatlaşdırılmış Rəylər (NPS)</h4>
            <p>Turlar bitdikdən tam 2 saat sonra müştərilərə gedən rəy sorğuları keyfiyyətsiz şirkətləri sistemdən avtomatik uzaqlaşdırır.</p>
          </div>
          <div className="web-assurance-item-card">
            <div className="web-assurance-icon-frame"><Headphones size={22} strokeWidth={1.75} /></div>
            <h4>7/24 Hüquqi Dəstək</h4>
            <p>Həm agentlik panelinə, həm də müştəri checkout mərhələsinə inteqrasiya edilmiş fasiləsiz texniki dəstək mərkəzi.</p>
          </div>
        </div>
      </section>
      
    </div>
  );
};
