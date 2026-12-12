import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Spinner } from '@toursales/ui';

import { TourFormWizard } from '../../components/TourFormWizard/TourFormWizard';
import { tourManageApi, CreateTourPayload } from '../../api/tourManageApi';
import { Tour } from '@toursales/types';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './EditTourPage.css';

export const EditTourPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [tour, setTour] = useState<Tour | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useVendorToast();

  useEffect(() => {
    const fetchTour = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const res = await tourManageApi.getTourById(id);
        setTour(res.data);
      } catch (err: any) {
        toast.error(err?.response?.data?.msg || err?.message || 'Tur məlumatları tapılmadı.');
      } finally {
        setLoading(false);
      }
    };

    fetchTour();
  }, [id, toast]);

  const handleUpdate = async (payload: CreateTourPayload) => {
    if (!id) return;
    try {
      setSubmitting(true);
      await tourManageApi.updateTour(id, payload);
      toast.success('Tur məlumatları uğurla yeniləndi!');
      navigate('/tours');
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Tur yenilənərkən xəta baş verdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vendor-edit-tour-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Turu Redaktə Et</h1>
          <p className="vendor-page-subtitle">{tour?.title ? `“${tour.title}” məlumatlarının redaktəsi` : 'Tur parametrlərinin yenilənməsi'}</p>
        </div>
      </div>

      <div className="vendor-page-content">
        <div className="vendor-form-back-bar">
          <Link to="/tours" className="vendor-back-link">
            <ArrowLeft size={16} />
            <span>Turların Siyahısına Qayıt</span>
          </Link>
        </div>

        {loading ? (
          <div className="vendor-edit-loading">
            <Spinner size="lg" />
            <p>Tur məlumatları yüklənir...</p>
          </div>
        ) : (
          <div className="vendor-wizard-container">
            <TourFormWizard
              isEditMode
              initialData={{
                title: tour?.title,
                description: tour?.description,
                type: tour?.type,
                region: tour?.region,
                destinationCountry: tour?.destinationCountry,
                basePrice: tour?.basePrice || (tour as any)?.price,
                startDate: tour?.startDate,
                endDate: tour?.endDate || (tour as any)?.endDate,
                meetingPoint: tour?.meetingPoint,
                meetingLat: tour?.meetingLat,
                meetingLng: tour?.meetingLng,
                images: tour?.images,
                capacity: tour?.capacity,
                busCapacity: tour?.busCapacity,
                busType: tour?.busType as any,
                hotelName: tour?.hotelName,
                hotelCategory: tour?.hotelCategory,
                mealPlan: (tour as any)?.mealPlan,
                flightIncluded: tour?.flightIncluded ?? tour?.hasFlight,
                passportVisaRequired: tour?.passportVisaRequired ?? tour?.hasVisaSupport,
                inclusions: tour?.inclusions,
                exclusions: tour?.exclusions,
                itinerary: tour?.itinerary,
                isKarabakh: tour?.isKarabakh,
                allowInstallments: tour?.allowInstallments,
                maxInstallmentMonths: tour?.maxInstallmentMonths,
                allowDeposit: tour?.allowDeposit,
                depositPercentage: tour?.depositPercentage,
                depositDueDaysBefore: tour?.depositDueDaysBefore,
              }}
              onSubmit={handleUpdate}
              isLoading={submitting}
            />
          </div>
        )}
      </div>
    </div>
  );
};
