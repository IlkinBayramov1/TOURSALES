import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, RotateCcw, PlusCircle } from 'lucide-react';
import './DomesticEmptyState.css';

interface DomesticEmptyStateProps {
  onReset: () => void;
  selectedRegion?: string;
  searchQuery?: string;
}

export const DomesticEmptyState: React.FC<DomesticEmptyStateProps> = ({
  onReset,
  selectedRegion,
  searchQuery,
}) => {
  return (
    <div className="web-domestic-empty-state">
      <div className="web-domestic-empty-icon-box">
        <Compass size={44} />
      </div>

      <h3 className="web-domestic-empty-title">
        {selectedRegion || searchQuery
          ? 'Axtarışınıza Uyğun Daxili Tur Tapılmadı'
          : 'Hazırda Aktiv Daxili Tur Yoxdur'}
      </h3>

      <p className="web-domestic-empty-desc">
        {selectedRegion || searchQuery
          ? `Seçdiyiniz ${selectedRegion ? `"${selectedRegion}" bölgəsi` : ''} ${searchQuery ? `və "${searchQuery}" axtarışı` : ''} üzrə hazırda aktiv tur mövcud deyil. Süzgəcləri sıfırlayaraq bütün istiqamətlərə baxa və ya istədiyiniz bölgə üçün fərdi tur sifarişi yerləşdirə bilərsiniz.`
          : 'Daxili turlar vitrini yenilənir. Tezliklə yeni həftəsonu və bölgə turları əlavə olunacaq.'}
      </p>

      <div className="web-domestic-empty-actions">
        <button
          type="button"
          onClick={onReset}
          className="web-domestic-empty-reset-btn"
        >
          <RotateCcw size={15} />
          <span>Bütün Filtrləri Sıfırla</span>
        </button>

        <Link to="/custom-tour" className="web-domestic-empty-custom-btn">
          <PlusCircle size={15} />
          <span>Fərdi Tur Tələbi Yarat</span>
        </Link>
      </div>
    </div>
  );
};
