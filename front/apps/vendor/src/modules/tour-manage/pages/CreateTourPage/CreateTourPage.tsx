import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { TourFormWizard } from '../../components/TourFormWizard/TourFormWizard';
import { tourManageApi, CreateTourPayload } from '../../api/tourManageApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './CreateTourPage.css';

export const CreateTourPage: React.FC = () => {
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useVendorToast();

  const handleCreate = async (payload: CreateTourPayload) => {
    try {
      setSubmitting(true);
      await tourManageApi.createTour(payload);
      toast.success('Tur uğurla yaradıldı və satışa çıxarıldı!');
      navigate('/tours');
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Tur yaradılarkən xəta baş verdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vendor-create-tour-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Yeni Tur Yarat</h1>
          <p className="vendor-page-subtitle">Avtobus oturacaq planı və marşrut qrafiki ilə yeni tur tərtib edin</p>
        </div>
      </div>

      <div className="vendor-page-content">
        <div className="vendor-form-back-bar">
          <Link to="/tours" className="vendor-back-link">
            <ArrowLeft size={16} />
            <span>Turların Siyahısına Qayıt</span>
          </Link>
        </div>

        <div className="vendor-wizard-container">
          <TourFormWizard onSubmit={handleCreate} isLoading={submitting} />
        </div>
      </div>
    </div>
  );
};
