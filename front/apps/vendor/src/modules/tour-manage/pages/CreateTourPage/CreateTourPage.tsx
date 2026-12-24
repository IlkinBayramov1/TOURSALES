import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { formatLocalYmd, parseLocalYmd } from '@toursales/ui';

import { TourFormWizard, TourWizardSubmitPayload } from '../../components/TourFormWizard/TourFormWizard';
import { tourManageApi } from '../../api/tourManageApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './CreateTourPage.css';

export const CreateTourPage: React.FC = () => {
  const [submitting, setSubmitting] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useVendorToast();

  const rawStartDate = searchParams.get('startDate') || '';
  const initialStartDate = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawStartDate)) return undefined;
    const parsed = parseLocalYmd(rawStartDate);
    if (!parsed) return undefined;
    const todayYmd = formatLocalYmd(new Date());
    return rawStartDate >= todayYmd ? rawStartDate : todayYmd;
  }, [rawStartDate]);

  const initialData = useMemo(
    () =>
      initialStartDate
        ? {
            startDate: initialStartDate,
            endDate: initialStartDate,
          }
        : undefined,
    [initialStartDate]
  );

  const handleCreate = async (payload: TourWizardSubmitPayload) => {
    try {
      setSubmitting(true);
      if (Array.isArray(payload.departureDates) && payload.departureDates.length > 0) {
        const res = await tourManageApi.createToursBatch({
          ...payload,
          departureDates: payload.departureDates,
        });
        const createdCount = res.data?.length || payload.departureDates.length;
        toast.success(`${createdCount} tarix üçün tur yaradıldı`);
      } else {
        await tourManageApi.createTour(payload);
        toast.success('Tur uğurla yaradıldı və satışa çıxarıldı!');
      }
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
          <TourFormWizard
            initialData={initialData}
            onSubmit={handleCreate}
            isLoading={submitting}
          />
        </div>
      </div>
    </div>
  );
};
