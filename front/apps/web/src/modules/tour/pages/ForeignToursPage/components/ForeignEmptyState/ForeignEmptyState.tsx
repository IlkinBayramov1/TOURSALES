import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, RotateCcw, PlusCircle } from 'lucide-react';
import './ForeignEmptyState.css';

interface ForeignEmptyStateProps {
  onReset: () => void;
  selectedCountry?: string;
  searchQuery?: string;
}

export const ForeignEmptyState: React.FC<ForeignEmptyStateProps> = ({
  onReset,
  selectedCountry,
  searchQuery,
}) => {
  return (
    <div className="web-foreign-empty-state">
      <div className="web-foreign-empty-icon-box">
        <Globe size={42} />
      </div>

      <h3 className="web-foreign-empty-title">
        {selectedCountry || searchQuery
          ? 'Axtarışınıza Uyğun Xarici Tur Tapılmadı'
          : 'Hazırda Aktiv Xarici Tur Mövcud Deyil'}
      </h3>

      <p className="web-foreign-empty-desc">
        {selectedCountry || searchQuery
          ? `Seçdiyiniz ${selectedCountry ? `"${selectedCountry}" ölkəsi` : ''} ${searchQuery ? `və "${searchQuery}" axtarışı` : ''} üzrə hazırda aktiv tur paketi tapılmadı. Süzgəcləri sıfırlayaraq bütün istiqamətlərə baxa və ya istədiyiniz ölkə və büdcə üzrə fərdi səyahət sifarişi verə bilərsiniz.`
          : 'Xarici turlar kataloqumuz yenilənir. Tezliklə yeni ölkələr və kurortlar üzrə paketlər əlavə ediləcək.'}
      </p>

      <div className="web-foreign-empty-actions">
        <button
          type="button"
          onClick={onReset}
          className="web-foreign-empty-reset-btn"
        >
          <RotateCcw size={15} />
          <span>Bütün Filtrləri Sıfırla</span>
        </button>

        <Link to="/custom-tour" className="web-foreign-empty-custom-btn">
          <PlusCircle size={15} />
          <span>Fərdi Xarici Tur Sifarişi Ver</span>
        </Link>
      </div>
    </div>
  );
};
