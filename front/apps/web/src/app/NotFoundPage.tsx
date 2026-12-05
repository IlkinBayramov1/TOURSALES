import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, ArrowRight } from 'lucide-react';
import './NotFoundPage.css';

export const NotFoundPage: React.FC = () => {
  return (
    <section className="web-not-found-page">
      <div className="web-not-found-card">
        <div className="web-not-found-badge">
          <Compass size={28} strokeWidth={1.75} />
        </div>
        <span className="web-not-found-code">404</span>
        <h1 className="web-not-found-title">Səhifə tapılmadı</h1>
        <p className="web-not-found-desc">
          Axtardığınız səhifə silinmiş, ünvanı dəyişdirilmiş və ya müvəqqəti olaraq əlçatmaz ola bilər.
        </p>
        <div className="web-not-found-actions">
          <Link to="/" className="web-not-found-btn primary">
            <Home size={16} strokeWidth={1.75} />
            <span>Ana səhifə</span>
          </Link>
          <Link to="/tours" className="web-not-found-btn secondary">
            <span>Turlara bax</span>
            <ArrowRight size={16} strokeWidth={1.75} />
          </Link>
        </div>
      </div>
    </section>
  );
};
