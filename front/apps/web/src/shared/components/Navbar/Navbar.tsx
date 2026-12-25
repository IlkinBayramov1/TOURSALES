'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate, useLocation } from '@/shared/navigation';
import { 
  Globe, Menu, User, MapPin, Check, LogOut, Heart, Ticket, Compass, LifeBuoy, Briefcase, Search,
  Award, LayoutDashboard, Plane, Building2, Tag, X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useFavorites } from '../../context/FavoritesContext';
import './Navbar.css';

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const { currency, setCurrency } = useCurrency();
  const { favoritesCount } = useFavorites();
  const navigate = useNavigate();
  const location = useLocation();

  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchScrolled, setIsSearchScrolled] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const langRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // Intelligent active status across path variants and query parameters
  const isDomesticActive = 
    location.pathname === '/domestic' || 
    location.pathname === '/domestic-tours' || 
    (location.pathname === '/tours' && (location.search.includes('type=DOMESTIC') || location.search.includes('category=DOMESTIC')));

  const isForeignActive = 
    location.pathname === '/foreign' || 
    location.pathname === '/foreign-tours' || 
    (location.pathname === '/tours' && (location.search.includes('type=FOREIGN') || location.search.includes('category=FOREIGN')));

  const isHotelsActive = location.pathname.startsWith('/hotels');
  const isCampaignsActive = location.pathname === '/campaigns' || location.pathname === '/offers';
  const isCustomTourActive = location.pathname.startsWith('/custom-tour');

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
      setIsSearchScrolled(window.scrollY > 300);
    };
    window.addEventListener('scroll', handleScroll);

    const handleClickOutside = (event: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(event.target as Node)) {
        setIsLangMenuOpen(false);
      }
      if (userRef.current && !userRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
    <header className={`web-navbar ${isScrolled ? 'web-navbar-scrolled' : ''}`}>
      <div className="web-nav-container">
        
        {/* Brand Logo */}
        <Link to="/" className="web-logo-group">
          <div className="web-logo-icon">
            <MapPin size={26} strokeWidth={2.5} />
          </div>
          <span className="web-logo-text">
            TOUR<span>SALES</span>
          </span>
        </Link>

        {/* Center Pill Navigation OR Smart Compact Search Capsule */}
        {location.pathname === '/' && isSearchScrolled ? (
          <div 
            className="web-compact-search-capsule"
            onClick={() => {
              window.scrollTo({ top: 120, behavior: 'smooth' });
            }}
            role="button"
            tabIndex={0}
            title="Axtarış üçün yuxarı qayıt"
          >
            <div className="web-capsule-item">
              <span className="web-capsule-bold">Haraya?</span>
            </div>
            <span className="web-capsule-divider" />
            <div className="web-capsule-item">
              <span>İstənilən vaxt</span>
            </div>
            <span className="web-capsule-divider" />
            <div className="web-capsule-item web-capsule-pax">
              <span className="web-capsule-muted">Sərnişin sayı</span>
              <div className="web-capsule-btn-circle">
                <Search size={13} strokeWidth={2.5} />
              </div>
            </div>
          </div>
        ) : (
          <nav className="web-center-nav">
            <NavLink 
              to="/domestic" 
              className={`web-nav-pill ${isDomesticActive ? 'web-nav-pill-active' : ''}`}
            >
              Daxili Turlar
            </NavLink>
            
            <NavLink 
              to="/foreign" 
              className={`web-nav-pill ${isForeignActive ? 'web-nav-pill-active' : ''}`}
            >
              Xarici Turlar
            </NavLink>

            <NavLink 
              to="/hotels" 
              className={`web-nav-pill ${isHotelsActive ? 'web-nav-pill-active' : ''}`}
            >
              Otellər
            </NavLink>
            
            <NavLink 
              to="/campaigns" 
              className={`web-nav-pill ${isCampaignsActive ? 'web-nav-pill-active' : ''}`}
            >
              Kampaniyalar
            </NavLink>
            
            <NavLink 
              to="/custom-tour" 
              className={`web-nav-pill web-nav-pill-custom ${isCustomTourActive ? 'web-nav-pill-active' : ''}`}
            >
              <span>Öz Turunu Yarat</span>
            </NavLink>
          </nav>
        )}

        {/* Right Actions */}
        <div className="web-right-actions">

          {/* Language & Currency Dropdown */}
          <div className="web-relative-wrap" ref={langRef}>
            <button 
              className="web-btn-lang-curr"
              onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
              type="button"
            >
              <Globe size={16} />
              <span className="web-lang-text">
                {currency === 'AZN' ? 'AZN / AZ' : currency === 'USD' ? 'USD / EN' : 'EUR / EN'}
              </span>
            </button>

            {isLangMenuOpen && (
              <div className="web-dropdown-popover">
                <div className="web-dropdown-popover-header">Bölgə və Valyuta</div>
                <button 
                  className="web-dropdown-popover-item" 
                  onClick={() => { setCurrency('AZN'); setIsLangMenuOpen(false); }}
                >
                  <div className="web-dropdown-popover-content">
                    <span className="web-dropdown-item-title">Azərbaycan</span>
                    <span className="web-dropdown-item-sub">AZN - Manat</span>
                  </div>
                  {currency === 'AZN' && <Check size={16} className="web-check-green" />}
                </button>
                <button 
                  className="web-dropdown-popover-item" 
                  onClick={() => { setCurrency('USD'); setIsLangMenuOpen(false); }}
                >
                  <div className="web-dropdown-popover-content">
                    <span className="web-dropdown-item-title">English (US)</span>
                    <span className="web-dropdown-item-sub">USD - Dollar</span>
                  </div>
                  {currency === 'USD' && <Check size={16} className="web-check-green" />}
                </button>
                <button 
                  className="web-dropdown-popover-item" 
                  onClick={() => { setCurrency('EUR'); setIsLangMenuOpen(false); }}
                >
                  <div className="web-dropdown-popover-content">
                    <span className="web-dropdown-item-title">English (EU)</span>
                    <span className="web-dropdown-item-sub">EUR - Euro</span>
                  </div>
                  {currency === 'EUR' && <Check size={16} className="web-check-green" />}
                </button>
              </div>
            )}
          </div>

          {/* Loyalty Points Badge */}
          <Link to="/loyalty" className="web-loyalty-pill" title="Səyahət Xalları və Hədiyyələr">
            <Award size={15} strokeWidth={1.75} className="web-loyalty-award-icon" />
            <div className="web-loyalty-text">
              {isAuthenticated && user ? (
                <>
                  <span className="web-loyalty-amount">{(user.loyaltyPoints ?? 0).toLocaleString()}</span>
                  <span className="web-loyalty-label">XAL</span>
                </>
              ) : (
                <>
                  <span className="web-loyalty-amount">Bonus</span>
                  <span className="web-loyalty-label">Qazan</span>
                </>
              )}
            </div>
          </Link>

          {/* Favorites / Wishlist Pill */}
          <Link to="/account/favorites" className="web-favorites-pill" title="Seçilmiş Turlar" aria-label="Seçilmiş Turlar">
            <div className="web-favorites-icon-wrap">
              <Heart 
                size={18} 
                strokeWidth={1.75}
                className={favoritesCount > 0 ? "web-fav-icon-active" : "web-fav-icon"} 
                fill={favoritesCount > 0 ? "#1D4ED8" : "none"} 
                color={favoritesCount > 0 ? "#1D4ED8" : "#0F172A"} 
              />
              {favoritesCount > 0 && (
                <span className="web-favorites-badge">{favoritesCount}</span>
              )}
            </div>
          </Link>

          {/* User Menu or Login Button */}
          {isAuthenticated && user ? (
            <div className="web-relative-wrap" ref={userRef}>
              <button 
                className="web-user-menu-pill"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                type="button"
              >
                <Menu size={18} className="web-hamburger-icon" />
                <div className="web-user-avatar-circle">
                  {user.name.charAt(0).toUpperCase()}
                </div>
              </button>

              {isUserMenuOpen && (
                <div className="web-dropdown-popover-right">
                  {/* User Profile Header */}
                  <div className="web-dropdown-user-header">
                    <div className="web-dropdown-user-avatar">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="web-dropdown-user-info">
                      <span className="web-dropdown-user-name">{user.name}</span>
                      <span className="web-dropdown-user-email">{user.email}</span>
                      <div className="web-dropdown-user-badge">
                        <Award size={12} />
                        <span>
                          {user.role === 'VENDOR' 
                            ? 'Tərəfdaş / Vendor' 
                            : user.role === 'ADMIN' 
                            ? 'Administrator' 
                            : `Səyahətçi • ${user.loyaltyPoints ?? 0} Xal`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="web-dropdown-divider"></div>

                  <Link 
                    to="/account/profile" 
                    className="web-dropdown-item-user" 
                    onClick={() => setIsUserMenuOpen(false)}
                  >
                    <User size={16} className="web-dropdown-icon" />
                    <span>Şəxsi Kabinet</span>
                  </Link>
                  <Link 
                    to="/account/bookings" 
                    className="web-dropdown-item-user" 
                    onClick={() => setIsUserMenuOpen(false)}
                  >
                    <Ticket size={16} className="web-dropdown-icon" />
                    <span>Biletlərim və Səfərlər</span>
                  </Link>
                  <Link 
                    to="/account/custom-tours" 
                    className="web-dropdown-item-user" 
                    onClick={() => setIsUserMenuOpen(false)}
                  >
                    <Compass size={16} strokeWidth={1.75} className="web-dropdown-icon" />
                    <span>Fərdi Turlarım & Tenderlər</span>
                  </Link>
                  <Link 
                    to="/account/favorites" 
                    className="web-dropdown-item-user" 
                    onClick={() => setIsUserMenuOpen(false)}
                  >
                    <Heart size={16} className="web-dropdown-icon" />
                    <span className="web-dropdown-item-fav-label">
                      <span>İstək Siyahısı</span>
                      {favoritesCount > 0 && <span className="web-menu-count-badge">{favoritesCount}</span>}
                    </span>
                  </Link>
                  <Link 
                    to="/account/tickets" 
                    className="web-dropdown-item-user" 
                    onClick={() => setIsUserMenuOpen(false)}
                  >
                    <LifeBuoy size={16} className="web-dropdown-icon" />
                    <span>Dəstək Müraciətləri</span>
                  </Link>

                  {/* Vendor Panel shortcut or B2B Portal */}
                  {(user.role === 'VENDOR' || user.role === 'ADMIN') ? (
                    <a 
                      href="http://localhost:5174" 
                      target="_blank" 
                      rel="noreferrer"
                      className="web-dropdown-item-user web-dropdown-item-vendor-dash"
                      onClick={() => setIsUserMenuOpen(false)}
                    >
                      <LayoutDashboard size={16} className="web-dropdown-icon" />
                      <span>Vendor İdarəetmə Paneli</span>
                    </a>
                  ) : (
                    <a 
                      href="http://localhost:5174" 
                      target="_blank" 
                      rel="noreferrer"
                      className="web-dropdown-item-user web-dropdown-item-b2b"
                      onClick={() => setIsUserMenuOpen(false)}
                    >
                      <Briefcase size={16} className="web-dropdown-icon" />
                      <span>Agentlik Portalı (B2B)</span>
                    </a>
                  )}

                  <div className="web-dropdown-divider"></div>
                  <button 
                    className="web-dropdown-item-logout" 
                    onClick={() => { setIsUserMenuOpen(false); logout(); }}
                  >
                    <LogOut size={16} />
                    <span>Hesabdan Çıx</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button 
              className="web-btn-login-pill" 
              onClick={() => navigate('/login')}
              type="button"
            >
              <User size={16} />
              <span>Daxil ol</span>
            </button>
          )}

          {/* Mobile hamburger button */}
          <button 
            className="web-mobile-toggle-btn"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Menyunu bağla" : "Menyunu aç"}
            type="button"
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="web-mobile-drawer">
          {/* Drawer Top: User Profile card or Guest Welcome */}
          {isAuthenticated && user ? (
            <div className="web-mobile-user-card">
              <div className="web-mobile-user-avatar">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="web-mobile-user-details">
                <span className="web-mobile-user-name">{user.name}</span>
                <span className="web-mobile-user-badge">
                  {user.role === 'VENDOR' ? 'Tərəfdaş / Vendor' : user.role === 'ADMIN' ? 'Administrator' : `Səyahətçi • ${user.loyaltyPoints ?? 0} Xal`}
                </span>
              </div>
            </div>
          ) : (
            <div className="web-mobile-guest-card">
              <div className="web-mobile-guest-info">
                <span className="web-mobile-guest-title">Xoş gəlmisiniz!</span>
                <span className="web-mobile-guest-sub">Qeydiyyatdan keçin və bonus xallar qazanın</span>
              </div>
              <button 
                className="web-btn-login-pill web-mobile-login-btn"
                onClick={() => { setMobileOpen(false); navigate('/login'); }}
                type="button"
              >
                <User size={16} />
                <span>Daxil ol / Qeydiyyat</span>
              </button>
            </div>
          )}

          {/* Section 1: Main Tour Categories */}
          <div className="web-mobile-section-label">Turlar</div>
          <div className="web-mobile-links-grid">
            <NavLink to="/domestic" onClick={() => setMobileOpen(false)} className="web-mobile-nav-item">
              <Compass size={18} className="web-mobile-item-icon color-blue" />
              <span>Daxili Turlar</span>
            </NavLink>
            <NavLink to="/foreign" onClick={() => setMobileOpen(false)} className="web-mobile-nav-item">
              <Plane size={18} className="web-mobile-item-icon color-indigo" />
              <span>Xarici Turlar</span>
            </NavLink>
            <NavLink to="/hotels" onClick={() => setMobileOpen(false)} className="web-mobile-nav-item">
              <Building2 size={18} className="web-mobile-item-icon color-emerald" />
              <span>Otellər & Rezortlar</span>
            </NavLink>
            <NavLink to="/campaigns" onClick={() => setMobileOpen(false)} className="web-mobile-nav-item">
              <Tag size={18} className="web-mobile-item-icon color-rose" />
              <span>Kampaniyalar</span>
            </NavLink>
            <NavLink to="/custom-tour" onClick={() => setMobileOpen(false)} className="web-mobile-nav-item web-mobile-custom-tour">
              <Compass size={18} strokeWidth={1.75} className="web-mobile-item-icon color-blue" />
              <span>Öz Turunu Yarat</span>
            </NavLink>
          </div>

          {/* Section 2: Account & Personal Services */}
          <div className="web-mobile-section-label">Şəxsi Kabinet və Xidmətlər</div>
          <div className="web-mobile-links-list">
            <NavLink to="/account/favorites" onClick={() => setMobileOpen(false)} className="web-mobile-nav-row">
              <div className="web-mobile-row-left">
                <Heart size={18} strokeWidth={1.75} className="web-mobile-item-icon color-blue" />
                <span>Seçilmiş Turlar (İstək Siyahısı)</span>
              </div>
              {favoritesCount > 0 && <span className="web-menu-count-badge">{favoritesCount}</span>}
            </NavLink>
            <NavLink to="/loyalty" onClick={() => setMobileOpen(false)} className="web-mobile-nav-row">
              <div className="web-mobile-row-left">
                <Award size={18} strokeWidth={1.75} className="web-mobile-item-icon color-amber" />
                <span>Səyahət Xalları və Hədiyyələr</span>
              </div>
              <span className="web-mobile-points-badge">
                {isAuthenticated && user ? `${user.loyaltyPoints ?? 0} Xal` : '+50 Bonus'}
              </span>
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/account/bookings" onClick={() => setMobileOpen(false)} className="web-mobile-nav-row">
                  <div className="web-mobile-row-left">
                    <Ticket size={18} className="web-mobile-item-icon color-blue" />
                    <span>Biletlərim və Vauçerlər</span>
                  </div>
                </NavLink>
                <NavLink to="/account/custom-tours" onClick={() => setMobileOpen(false)} className="web-mobile-nav-row">
                  <div className="web-mobile-row-left">
                    <Compass size={18} strokeWidth={1.75} className="web-mobile-item-icon color-blue" />
                    <span>Fərdi Tur Sorğularım</span>
                  </div>
                </NavLink>
                <NavLink to="/account/tickets" onClick={() => setMobileOpen(false)} className="web-mobile-nav-row">
                  <div className="web-mobile-row-left">
                    <LifeBuoy size={18} className="web-mobile-item-icon color-indigo" />
                    <span>Dəstək Müraciətləri</span>
                  </div>
                </NavLink>
                {(user?.role === 'VENDOR' || user?.role === 'ADMIN') && (
                  <a 
                    href="http://localhost:5174" 
                    target="_blank" 
                    rel="noreferrer" 
                    className="web-mobile-nav-row web-mobile-vendor-row"
                  >
                    <div className="web-mobile-row-left">
                      <LayoutDashboard size={18} className="web-mobile-item-icon color-indigo" />
                      <span>Vendor İdarəetmə Paneli</span>
                    </div>
                  </a>
                )}
              </>
            )}
          </div>

          {/* Section 3: Bottom Utilities (B2B, Logout) */}
          <div className="web-mobile-divider" />
          <div className="web-mobile-utilities">
            <a 
              href="http://localhost:5174" 
              target="_blank" 
              rel="noreferrer"
              className="web-mobile-util-btn web-mobile-b2b"
            >
              <Briefcase size={16} />
              <span>Agentlik Portalı (B2B)</span>
            </a>
            {isAuthenticated && (
              <button 
                className="web-mobile-util-btn web-mobile-logout"
                onClick={() => { setMobileOpen(false); logout(); }}
                type="button"
              >
                <LogOut size={16} />
                <span>Çıxış</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
