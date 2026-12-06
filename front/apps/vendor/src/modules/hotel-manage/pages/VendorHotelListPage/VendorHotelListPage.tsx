import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Building,
  Plus,
  Calendar,
  Settings,
  MapPin,
  Star,
  Zap,
  CreditCard,
  Percent,
  Loader2,
  BedDouble,
  TrendingUp,
  Search,
  Users,
  DollarSign,
  Sparkles,
  Eye,
  CheckCircle2
} from 'lucide-react';
import { resolveMediaUrl, extractImageList } from '@toursales/ui';
import { vendorHotelApi } from '../../api/vendorHotelApi';
import { Hotel, HotelBooking } from '@toursales/types';
import './VendorHotelListPage.css';

export const VendorHotelListPage: React.FC = () => {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [bookings, setBookings] = useState<HotelBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [hotelList, bookingList] = await Promise.all([
          vendorHotelApi.getHotels(),
          vendorHotelApi.getHotelBookings().catch(() => [])
        ]);
        setHotels(hotelList);
        setBookings(bookingList);
      } catch (err: any) {
        console.error('Failed to load vendor hotels:', err);
        setError('Otellər yüklənərkən xəta baş verdi.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Lodging KPIs Calculations
  const kpis = useMemo(() => {
    const totalHotelsCount = hotels.length;
    const totalRoomTypesCount = hotels.reduce((sum, h) => {
      const roomTypes = h.rooms ? h.rooms.length : (h.roomTypesCount || 0);
      return sum + roomTypes;
    }, 0);

    const activeBookingsCount = bookings.length;
    const totalRevenue = bookings.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);
    const paidRevenue = bookings.reduce((sum, b) => sum + (Number(b.paidAmount) || 0), 0);
    const totalNights = bookings.reduce((acc, b) => acc + (b.nightsCount || 1), 0);

    const adr = totalNights > 0 ? Math.round(totalRevenue / totalNights) : 0;

    return {
      totalHotelsCount,
      totalRoomTypesCount,
      adr,
      activeBookingsCount,
      totalRevenue,
      paidRevenue
    };
  }, [hotels, bookings]);

  // Filtered hotels list
  const filteredHotels = useMemo(() => {
    return hotels.filter((hotel) => {
      const matchesSearch =
        hotel.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        hotel.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (hotel.region && hotel.region.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory =
        categoryFilter === 'ALL' ||
        hotel.category === categoryFilter ||
        (categoryFilter === '5_STAR' && hotel.starRating === 5);

      return matchesSearch && matchesCategory;
    });
  }, [hotels, searchQuery, categoryFilter]);

  if (loading) {
    return (
      <div className="vendor-hotel-page" style={{ alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
        <Loader2 size={40} className="animate-spin" color="#2563eb" />
        <span style={{ marginTop: 12, color: '#64748b', fontWeight: 600 }}>Otel və otaq fondu yüklənir...</span>
      </div>
    );
  }

  return (
    <div className="vendor-hotel-page">
      {/* 1. Header Section */}
      <div className="vendor-hotel-header">
        <div className="vendor-hotel-title-wrap">
          <h1>Otellər və Otaq Fondu İdarəsi</h1>
          <p>
            Qonaqlama obyektləri, otaq kateqoriyaları, 30 günlük inventar təqvimi və Smart Yield dinamik qiymətləndirmə
          </p>
        </div>

        <div className="vendor-hotel-header-actions">
          <Link to="/hotels/bookings" className="vendor-hotel-btn-secondary" style={{ padding: '12px 18px' }}>
            <Users size={16} />
            <span>Otel Rezervasiyaları ({bookings.length})</span>
          </Link>
          <Link to="/hotels/create" className="vendor-hotel-btn-primary">
            <Plus size={18} />
            <span>Yeni Otel Əlavə Et</span>
          </Link>
        </div>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: 16, borderRadius: 12 }}>
          {error}
        </div>
      )}

      {/* 2. Executive Hospitality KPI Analytics Bar */}
      <div className="vendor-hotel-kpi-grid">
        <div className="vendor-hotel-kpi-card">
          <div className="vendor-hotel-kpi-top">
            <div className="vendor-hotel-kpi-label">Aktiv Qonaqlama Obyekti</div>
            <div className="vendor-hotel-kpi-icon">
              <Building size={15} strokeWidth={1.75} />
            </div>
          </div>
          <div className="vendor-hotel-kpi-value">{kpis.totalHotelsCount} Otel</div>
          <div className="vendor-hotel-kpi-badge">
            {kpis.totalRoomTypesCount} Otaq Növü
          </div>
        </div>

        <div className="vendor-hotel-kpi-card">
          <div className="vendor-hotel-kpi-top">
            <div className="vendor-hotel-kpi-label">Otel Rezervasiyaları</div>
            <div className="vendor-hotel-kpi-icon">
              <TrendingUp size={15} strokeWidth={1.75} />
            </div>
          </div>
          <div className="vendor-hotel-kpi-value">{kpis.activeBookingsCount}</div>
          <div className="vendor-hotel-kpi-badge">
            Aktiv Sifarişlər
          </div>
        </div>

        <div className="vendor-hotel-kpi-card">
          <div className="vendor-hotel-kpi-top">
            <div className="vendor-hotel-kpi-label">Orta Günlük Qiymət (ADR)</div>
            <div className="vendor-hotel-kpi-icon">
              <BedDouble size={15} strokeWidth={1.75} />
            </div>
          </div>
          <div className="vendor-hotel-kpi-value">{kpis.adr > 0 ? `${kpis.adr} ₼` : '—'}</div>
          <div className="vendor-hotel-kpi-badge">
            Faktiki Göstərici
          </div>
        </div>

        <div className="vendor-hotel-kpi-card">
          <div className="vendor-hotel-kpi-top">
            <div className="vendor-hotel-kpi-label">Cari Rezervasiya Dövriyyəsi</div>
            <div className="vendor-hotel-kpi-icon">
              <DollarSign size={15} strokeWidth={1.75} />
            </div>
          </div>
          <div className="vendor-hotel-kpi-value">{kpis.totalRevenue.toLocaleString()} ₼</div>
          <div className="vendor-hotel-kpi-badge">
            {kpis.paidRevenue.toLocaleString()} ₼ Ödənilib
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="vendor-hotel-filter-bar">
        <div className="vendor-hotel-search-box">
          <Search size={18} color="#94a3b8" />
          <input
            type="text"
            placeholder="Otel adı, şəhər və ya bölgə üzrə axtar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="vendor-hotel-category-tabs">
          {[
            { id: 'ALL', label: 'Bütün Otellər' },
            { id: 'RESORT', label: 'Resort' },
            { id: 'BOUTIQUE', label: 'Butik' },
            { id: 'LUXURY', label: 'Lüks' },
            { id: 'SPA', label: 'SPA' },
            { id: 'BUSINESS', label: 'Biznes' },
            { id: 'BUDGET', label: 'Büdcə' },
            { id: '5_STAR', label: '5 Ulduzlu' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`vendor-hotel-tab-btn ${categoryFilter === tab.id ? 'active' : ''}`}
              onClick={() => setCategoryFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Hotel Cards Grid */}
      {filteredHotels.length === 0 ? (
        <div className="vendor-hotel-empty-state">
          <Building size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
          <h3>Axtarışa uyğun otel tapılmadı</h3>
          <p>
            {hotels.length === 0
              ? 'Turlarınız üçün qonaqlama təklif etmək və birbaşa otaq satışı həyata keçirmək üçün ilk otelinizi əlavə edin.'
              : 'Seçilmiş axtarış və kateqoriya filtri üzrə heç bir obyekt qeydiyyatda deyil.'}
          </p>
          <Link to="/hotels/create" className="vendor-hotel-btn-primary">
            <Plus size={18} />
            <span>Yeni Otel Əlavə Et</span>
          </Link>
        </div>
      ) : (
        <div className="vendor-hotel-grid">
          {filteredHotels.map((hotel) => {
            const fallbackHotelImg =
              'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
            const hotelImages = extractImageList(hotel.images);
            const featured = (hotel as Hotel & { featuredImage?: string | null }).featuredImage;
            const mainImg = hotelImages[0] || resolveMediaUrl(featured, fallbackHotelImg);

            const roomCount = hotel.rooms ? hotel.rooms.length : (hotel.roomTypesCount || 0);
            const categoryLabelMap: Record<string, string> = {
              RESORT: 'Resort',
              BOUTIQUE: 'Butik Otel',
              LUXURY: 'Lüks Otel',
              SPA: 'SPA & Sağlamlıq',
              BUSINESS: 'Biznes Otel',
              BUDGET: 'Büdcə Oteli',
            };
            const categoryLabel = categoryLabelMap[hotel.category] || 'Şəhər Oteli';

            return (
              <div key={hotel.id} className="vendor-hotel-card">
                <div className="vendor-hotel-card-media">
                  <img src={mainImg} alt={hotel.name} className="vendor-hotel-card-img" />
                  
                  <div className="vendor-hotel-badge-row">
                    <span className="vendor-hotel-badge-stars">
                      <Star size={13} fill="#facc15" color="#facc15" />
                      {hotel.starRating} Ulduz
                    </span>
                    <span className="vendor-hotel-badge-category">
                      {categoryLabel}
                    </span>
                  </div>

                  {hotel.isFeatured && (
                    <div className="vendor-hotel-badge-featured">
                      <Sparkles size={12} />
                      <span>Seçilmiş</span>
                    </div>
                  )}
                </div>

                <div className="vendor-hotel-card-body">
                  <div className="vendor-hotel-card-header">
                    <h3 className="vendor-hotel-card-title">{hotel.name}</h3>
                    <div className="vendor-hotel-card-location">
                      <MapPin size={14} color="#2563eb" />
                      <span>{hotel.city}, {hotel.region || 'Azərbaycan'}</span>
                    </div>
                  </div>

                  {/* Highlights Bar */}
                  <div className="vendor-hotel-metrics-strip">
                    <div className="vendor-hotel-metric-item">
                      <BedDouble size={14} color="#64748b" />
                      <span><strong>{roomCount}</strong> Otaq Növü</span>
                    </div>
                    <div className="vendor-hotel-metric-item">
                      <TrendingUp size={14} color="#16a34a" />
                      <span>
                        {hotel.minPrice ? (
                          <>Gecəsi <strong>{hotel.minPrice} ₼</strong>-dən</>
                        ) : (
                          'Qiymət təyin edilməyib'
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Feature Chips */}
                  <div className="vendor-hotel-features-list">
                    <span className={`vendor-hotel-feature-chip ${hotel.dynamicPricingActive ? 'active' : ''}`}>
                      <Zap size={12} />
                      {hotel.dynamicPricingActive ? 'Yield Engine Aktiv' : 'Statik Qiymət'}
                    </span>

                    <span className={`vendor-hotel-feature-chip ${hotel.allowDeposit ? 'active' : ''}`}>
                      <Percent size={12} />
                      {hotel.allowDeposit ? '30% Depozit Dəstəyi' : 'Tam Ödəniş'}
                    </span>

                    <span className={`vendor-hotel-feature-chip ${hotel.allowInstallments ? 'active' : ''}`}>
                      <CreditCard size={12} />
                      {hotel.allowInstallments ? 'Birkart / Tamkart' : 'Kart'}
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="vendor-hotel-card-actions">
                    <Link
                      to={`/hotels/${hotel.id}/calendar`}
                      className="vendor-hotel-btn-action-primary"
                    >
                      <Calendar size={16} />
                      <span>Otaq Fondu & Təqvim</span>
                    </Link>

                    <Link
                      to={`/hotels/edit/${hotel.id}`}
                      className="vendor-hotel-btn-action-secondary"
                      title="Otel məlumatlarına düzəliş et"
                    >
                      <Settings size={16} />
                      <span>Düzəliş</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
