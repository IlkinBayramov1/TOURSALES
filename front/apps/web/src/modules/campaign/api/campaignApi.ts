import { axiosClient } from '../../../shared/api/axiosClient';
import { API_ENDPOINTS } from '../../../shared/api/apiEndpoints';
import { ApiResponse, Ad, CampaignPromo } from '@toursales/types';

export interface CampaignOffer {
  id: string;
  title: string;
  subtitle: string;
  discountPercentage: number;
  discountValue?: number;
  discountType?: 'PERCENTAGE' | 'FIXED';
  promoCode: string;
  imageUrl: string;
  startDate: string;
  endDate: string;
  targetCategory?: 'DOMESTIC' | 'FOREIGN' | 'HOTEL' | 'ALL';
  minOrderAmount?: number;
  terms: string[];
}

export const campaignApi = {
  getActiveAds: async (position?: string): Promise<ApiResponse<Ad[]>> => {
    const res = await axiosClient.get<ApiResponse<Ad[]>>(API_ENDPOINTS.ADS.PUBLIC, {
      params: { position },
    });
    return res.data;
  },

  getActiveCampaigns: async (): Promise<ApiResponse<CampaignPromo[]>> => {
    const res = await axiosClient.get<ApiResponse<CampaignPromo[]>>(
      API_ENDPOINTS.CAMPAIGNS.ACTIVE
    );
    return res.data;
  },

  getSpecialOffers: async (params?: { category?: string; q?: string }): Promise<ApiResponse<CampaignOffer[]>> => {
    try {
      const res = await axiosClient.get<ApiResponse<CampaignOffer[]>>(
        API_ENDPOINTS.CAMPAIGNS.ACTIVE,
        { params }
      );
      if (res.data?.data && res.data.data.length > 0) {
        const normalized = res.data.data.map((offer) => ({
          ...offer,
          terms: Array.isArray(offer.terms) && offer.terms.length > 0 ? offer.terms : [
            'Sifariş zamanı promokodu daxil edərək endirimdən yararlanın.',
            'Online sifarişlərdə keçərlidir.',
            'Bir nəfər tərəfindən maksimum 1 dəfə istifadə edilə bilər.'
          ],
          targetCategory: offer.targetCategory || 'ALL',
        }));
        return {
          ...res.data,
          data: normalized,
        };
      }
    } catch {
      // fallback to curated special offers below
    }

    return {
      success: true,
      data: [],
    };
  },

  validatePromoCode: async (code: string, amount: number, tourId?: string) => {
    const res = await axiosClient.post(API_ENDPOINTS.CAMPAIGNS.VALIDATE_PROMO, {
      promoCode: code,
      bookingAmount: amount,
      tourId,
    });
    const payload = res.data;
    const discountAmount =
      payload?.data?.discountAmount ?? payload?.discountAmount ?? 0;
    return {
      ...payload,
      success: Boolean(payload?.success || payload?.status === 'success'),
      message: payload?.msg || payload?.message,
      discountAmount,
    };
  },
};
