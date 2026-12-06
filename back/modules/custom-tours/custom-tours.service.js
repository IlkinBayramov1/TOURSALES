import prisma from '../../config/db.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { resolveCompanyPlan, getCommissionRateForTour, getPlanEntitlements } from '../subscriptions/plan.helper.js';

const ATTRACTION_PRICES = {
  'Tufandağ Kanat': 22,
  'Şahdağ Roller Coaster': 25,
  'Şəki Xan Sarayı': 9,
  'Qəbələ Atçılıq': 20,
  'Nohurgöl Qayıq': 15,
  'Atəşgah & Yanardağ': 18,
  'Qəbələnd Əyləncə': 16,
  'Qobustan Qoruğu': 10,
  'Lənkəran Çay Plantasiyası': 12,
  'Şuşa Cıdır Düzü Ekskursiyası': 25,
};

const SAFE_COMPANY_SELECT = {
  id: true,
  name: true,
  logoUrl: true,
  rating: true,
  phoneNumber: true,
};

const safeJsonArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const formatBudgetFields = (r) => {
  const budgetMin = r.budgetMin !== null && r.budgetMin !== undefined ? Number(r.budgetMin) : null;
  const budgetMax = r.budgetMax !== null && r.budgetMax !== undefined ? Number(r.budgetMax) : null;
  return {
    budgetMin,
    budgetMax,
    budget: budgetMax ?? budgetMin ?? null,
  };
};

const anonymizeBidsForCustomer = (bids, requestStatus) => {
  if (!Array.isArray(bids) || requestStatus === 'PAID_CONFIRMED') {
    return bids;
  }
  const ascBids = [...bids].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const indexMap = new Map(ascBids.map((b, idx) => [b.id, idx + 1]));

  return bids.map((b) => {
    if (!b.company) return b;
    const labelIndex = indexMap.get(b.id) || 1;
    return {
      ...b,
      company: {
        ...b.company,
        name: `Tərəfdaş Agentlik #${labelIndex}`,
        logoUrl: null,
      },
    };
  });
};

export const customToursService = {
  /**
   * Real-time Price Estimation Calculator
   */
  calculateEstimate: async (payload) => {
    const {
      startDate,
      endDate,
      adultsCount = 2,
      childrenCount = 0,
      vehicleType = 'MINIVAN_MERCEDES_VITO_7',
      hotelPreference = 'HOTEL_4_STAR',
      mealPreference = 'BREAKFAST_ONLY',
      guideRequired = false,
      guideLanguage = 'AZ',
      attractions = [],
    } = payload || {};

    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate ? new Date(endDate) : new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const diffMs = Math.max(0, end.getTime() - start.getTime());
    const durationDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const nights = Math.max(0, durationDays - 1);
    const totalPassengers = Math.max(1, Number(adultsCount) + Number(childrenCount));
    const roomsCount = Math.max(1, Math.ceil((Number(adultsCount) + Math.ceil(Number(childrenCount) / 2)) / 2));

    let vehicleDaily = 150;
    switch (vehicleType) {
      case 'SEDAN_4':
        vehicleDaily = 80;
        break;
      case 'MINIVAN_MERCEDES_VITO_7':
        vehicleDaily = 150;
        break;
      case 'MINIBUS_MERCEDES_SPRINTER_18':
        vehicleDaily = 240;
        break;
      case 'BUS_NEOPLAN_50':
        vehicleDaily = 520;
        break;
      case 'OWN_TRANSPORT':
        vehicleDaily = 0;
        break;
      default:
        vehicleDaily = 150;
    }
    const vehicleCost = vehicleDaily * durationDays;

    let roomNightRate = 135;
    switch (hotelPreference) {
      case 'NONE':
        roomNightRate = 0;
        break;
      case 'HOTEL_3_STAR':
        roomNightRate = 75;
        break;
      case 'HOTEL_4_STAR':
        roomNightRate = 135;
        break;
      case 'HOTEL_5_STAR':
        roomNightRate = 250;
        break;
      case 'COTTAGES':
        roomNightRate = 190;
        break;
      case 'BOUTIQUE':
        roomNightRate = 150;
        break;
      default:
        roomNightRate = 135;
    }
    const hotelCost = roomNightRate * roomsCount * nights;

    let mealCostPerPersonPerDay = 0;
    switch (mealPreference) {
      case 'NONE':
      case 'BREAKFAST_ONLY':
        mealCostPerPersonPerDay = 0;
        break;
      case 'HALF_BOARD':
        mealCostPerPersonPerDay = 25;
        break;
      case 'FULL_BOARD':
        mealCostPerPersonPerDay = 45;
        break;
      case 'CORPORATE_BANQUET':
        mealCostPerPersonPerDay = 65;
        break;
      default:
        mealCostPerPersonPerDay = 0;
    }
    const mealCost = mealCostPerPersonPerDay * totalPassengers * durationDays;

    let guideCost = 0;
    if (guideRequired) {
      const isForeignLang = ['EN', 'RU', 'AR', 'TR'].includes(guideLanguage);
      const guideDaily = isForeignLang ? 110 : 80;
      guideCost = guideDaily * durationDays;
    }

    let attractionsCost = 0;
    const attractionList = safeJsonArray(attractions);
    for (const attr of attractionList) {
      const unitPrice = ATTRACTION_PRICES[attr] || 15;
      attractionsCost += unitPrice * totalPassengers;
    }

    const subtotal = vehicleCost + hotelCost + mealCost + guideCost + attractionsCost;
    const minEstimated = Math.round(subtotal * 0.9);
    const maxEstimated = Math.round(subtotal * 1.15);

    return {
      durationDays,
      nights,
      totalPassengers,
      roomsCount,
      estimatedMin: minEstimated,
      estimatedMax: maxEstimated,
      currency: 'AZN',
      breakdown: {
        vehicle: vehicleCost,
        hotel: hotelCost,
        meal: mealCost,
        guide: guideCost,
        attractions: attractionsCost,
      },
    };
  },

  /**
   * Create Custom Tour Request by Customer
   */
  createCustomRequest: async (userId, payload) => {
    const {
      type = 'FAMILY',
      title,
      destinations = [],
      startDate,
      endDate,
      adultsCount = 2,
      childrenCount = 0,
      vehicleType = 'MINIVAN_MERCEDES_VITO_7',
      hotelPreference = 'HOTEL_4_STAR',
      mealPreference = 'BREAKFAST_ONLY',
      guideRequired = false,
      guideLanguage = 'AZ',
      attractions = [],
      budgetMin,
      budgetMax,
      specialNotes,
      expiresHours = 48,
    } = payload || {};

    if (!startDate || !endDate) {
      throw ApiError.badRequest('Başlanğıc və bitiş tarixləri daxil edilməlidir.');
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
      throw ApiError.badRequest('Keçərli tarix aralığı daxil edin.');
    }

    const diffMs = Math.max(0, end.getTime() - start.getTime());
    const durationDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const adults = Math.max(1, Number(adultsCount) || 1);
    const children = Math.max(0, Number(childrenCount) || 0);
    const totalPassengers = adults + children;

    const requestId = await generateUniqueId('CTR', 'customTourRequest');
    const expiresAt = new Date(Date.now() + Math.max(1, Number(expiresHours) || 48) * 60 * 60 * 1000);
    const destArray = Array.isArray(destinations) ? destinations : safeJsonArray(destinations);
    const attrArray = Array.isArray(attractions) ? attractions : safeJsonArray(attractions);

    const record = await prisma.customTourRequest.create({
      data: {
        id: requestId,
        requestNumber: requestId,
        userId,
        type,
        title: title?.trim() || `${destArray[0] || 'Azərbaycan'} Fərdi Tur`,
        destinations: JSON.stringify(destArray),
        startDate: start,
        endDate: end,
        durationDays,
        adultsCount: adults,
        childrenCount: children,
        totalPassengers,
        vehicleType,
        hotelPreference,
        mealPreference,
        guideRequired: Boolean(guideRequired),
        guideLanguage,
        attractions: JSON.stringify(attrArray),
        budgetMin: budgetMin !== undefined && budgetMin !== null && budgetMin !== '' ? Number(budgetMin) : null,
        budgetMax: budgetMax !== undefined && budgetMax !== null && budgetMax !== '' ? Number(budgetMax) : null,
        specialNotes: specialNotes || null,
        status: 'OPEN_FOR_BIDS',
        expiresAt,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, phoneNumber: true },
        },
      },
    });

    try {
      const broadcastPayload = {
        ...record,
        user: record.user
          ? { id: record.user.id, name: record.user.name }
          : undefined,
      };
      notificationsService.broadcastTenderNewRequest(broadcastPayload);
    } catch (e) {
      console.warn('Tender WebSocket emit warning:', e.message);
    }

    return {
      ...record,
      ...formatBudgetFields(record),
      destinations: destArray,
      attractions: attrArray,
    };
  },

  /**
   * Customer: Get my requests
   */
  getMyRequests: async (userId) => {
    const requests = await prisma.customTourRequest.findMany({
      where: { userId },
      include: {
        bids: {
          include: {
            company: { select: SAFE_COMPANY_SELECT },
          },
          orderBy: { createdAt: 'desc' },
        },
        booking: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return requests.map((r) => {
      const formattedBids = r.bids.map((b) => ({
        ...b,
        offeredPrice: Number(b.offeredPrice),
        pricePerPerson: Number(b.pricePerPerson),
        includedServices: safeJsonArray(b.includedServices),
        excludedServices: safeJsonArray(b.excludedServices),
      }));

      return {
        ...r,
        ...formatBudgetFields(r),
        destinations: safeJsonArray(r.destinations),
        attractions: safeJsonArray(r.attractions),
        bids: anonymizeBidsForCustomer(formattedBids, r.status),
      };
    });
  },

  /**
   * Get single request details (strict ownership & vendor isolation)
   */
  getRequestDetails: async (requestId, currentUser) => {
    const request = await prisma.customTourRequest.findUnique({
      where: { id: requestId },
      include: {
        user: {
          select: { id: true, name: true, email: true, phoneNumber: true },
        },
        bids: {
          include: {
            company: { select: SAFE_COMPANY_SELECT },
          },
          orderBy: { offeredPrice: 'asc' },
        },
        booking: true,
      },
    });

    if (!request) return null;

    const isSuperAdmin = currentUser?.role === ROLES.SUPERADMIN;
    const isOwner = currentUser?.id && request.userId === currentUser.id;
    const isVendor = currentUser?.role === ROLES.VENDOR && Boolean(currentUser?.companyId);

    if (!isSuperAdmin && !isOwner) {
      if (!isVendor) {
        throw ApiError.forbidden('Bu fərdi tur sorğusuna baxmaq üçün icazəniz yoxdur.');
      }

      const vendorHasBid = request.bids.some((b) => b.companyId === currentUser.companyId);
      const isOpenTender = request.status === 'OPEN_FOR_BIDS' || request.status === 'BIDS_REVIEW';
      if (!isOpenTender && !vendorHasBid) {
        throw ApiError.forbidden('Bu tender sorğusuna giriş icazəniz yoxdur.');
      }
    }

    // Vendor digər agentliklərin təkliflərini görməməlidir (yalnız öz şirkətinin təkliflərini görür)
    const visibleBids =
      isSuperAdmin || isOwner
        ? request.bids
        : request.bids.filter((b) => b.companyId === currentUser.companyId);

    // Vendor müştərinin əlaqə məlumatlarını (email, phoneNumber) görməməlidir
    const safeUser =
      isSuperAdmin || isOwner
        ? request.user
        : request.user
          ? { id: request.user.id, name: request.user.name }
          : null;

    const formattedBids = visibleBids.map((b) => ({
      ...b,
      offeredPrice: Number(b.offeredPrice),
      pricePerPerson: Number(b.pricePerPerson),
      includedServices: safeJsonArray(b.includedServices),
      excludedServices: safeJsonArray(b.excludedServices),
    }));

    const finalBids =
      !isSuperAdmin && !isVendor
        ? anonymizeBidsForCustomer(formattedBids, request.status)
        : formattedBids;

    return {
      ...request,
      user: safeUser,
      ...formatBudgetFields(request),
      destinations: safeJsonArray(request.destinations),
      attractions: safeJsonArray(request.attractions),
      bids: finalBids,
    };
  },

  /**
   * Customer: Cancel request
   */
  cancelRequest: async (requestId, currentUser) => {
    const existing = await prisma.customTourRequest.findUnique({
      where: { id: requestId },
    });

    if (!existing) {
      throw ApiError.notFound('Sorğu tapılmadı.');
    }

    if (currentUser.role !== ROLES.SUPERADMIN && existing.userId !== currentUser.id) {
      throw ApiError.forbidden('Bu sorğunu ləğv etməyə icazəniz yoxdur.');
    }

    if (existing.status === 'PAID_CONFIRMED' || existing.status === 'COMPLETED') {
      throw ApiError.badRequest('Artıq təsdiqlənmiş və ödənilmiş sorğu ləğv edilə bilməz.');
    }

    return prisma.customTourRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED' },
    });
  },

  /**
   * Vendor: Get Tender Board (Open requests for agencies)
   */
  getTenderBoard: async (companyId, filters = {}) => {
    const { destination, vehicleType, status } = filters;

    const where = {};
    if (status && status !== 'ALL') {
      where.status = status;
    } else if (!status || status === 'OPEN_FOR_BIDS') {
      where.status = { in: ['OPEN_FOR_BIDS', 'BIDS_REVIEW'] };
    }

    if (vehicleType && vehicleType !== 'ALL') {
      where.vehicleType = vehicleType;
    }

    const requests = await prisma.customTourRequest.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true },
        },
        bids: {
          where: companyId ? { companyId } : undefined,
          select: { id: true, bidNumber: true, offeredPrice: true, status: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let filtered = requests;
    if (destination && String(destination).trim()) {
      const q = String(destination).trim().toLowerCase();
      filtered = requests.filter((r) => {
        const destStr = typeof r.destinations === 'string' ? r.destinations : JSON.stringify(r.destinations || []);
        const titleStr = r.title || '';
        return destStr.toLowerCase().includes(q) || titleStr.toLowerCase().includes(q);
      });
    }

    return filtered.map((r) => ({
      ...r,
      ...formatBudgetFields(r),
      destinations: safeJsonArray(r.destinations),
      attractions: safeJsonArray(r.attractions),
      hasMyBid: Boolean(r.bids && r.bids.length > 0),
      myBid:
        r.bids && r.bids.length > 0
          ? {
              ...r.bids[0],
              offeredPrice: Number(r.bids[0].offeredPrice),
            }
          : null,
    }));
  },

  /**
   * Vendor: Get Tender Stats KPI
   */
  getVendorTenderStats: async (companyId) => {
    const totalOpenTenders = await prisma.customTourRequest.count({
      where: { status: { in: ['OPEN_FOR_BIDS', 'BIDS_REVIEW'] } },
    });

    let mySubmittedBids = 0;
    let myWonBids = 0;
    let myPendingBids = 0;
    let myRejectedBids = 0;
    let totalWonAmount = 0;

    if (companyId) {
      const bids = await prisma.customTourBid.findMany({
        where: { companyId },
        select: { status: true, offeredPrice: true, request: { select: { status: true } } },
      });

      mySubmittedBids = bids.length;
      bids.forEach((b) => {
        if (b.status === 'ACCEPTED' || b.request?.status === 'PAID_CONFIRMED' || b.request?.status === 'ACCEPTED') {
          myWonBids++;
          totalWonAmount += Number(b.offeredPrice) || 0;
        } else if (b.status === 'PENDING') {
          myPendingBids++;
        } else if (b.status === 'REJECTED') {
          myRejectedBids++;
        }
      });
    }

    return {
      totalOpenTenders,
      mySubmittedBids,
      myWonBids,
      myPendingBids,
      myRejectedBids,
      totalWonAmount: Number(totalWonAmount.toFixed(2)),
    };
  },

  /**
   * Vendor: Update a submitted pending bid
   */
  updateBid: async (companyId, bidId, payload) => {
    const bid = await prisma.customTourBid.findUnique({
      where: { id: bidId },
      include: { request: true },
    });

    if (!bid) {
      throw ApiError.notFound('Təklif tapılmadı.');
    }

    if (bid.companyId !== companyId) {
      throw ApiError.forbidden('Bu təklifi redaktə etməyə icazəniz yoxdur.');
    }

    if (bid.status !== 'PENDING') {
      throw ApiError.badRequest('Yalnız müştəri baxışında olan (gözləmədəki) təkliflər redaktə edilə bilər.');
    }

    const {
      offeredPrice,
      itineraryProgram,
      includedServices,
      excludedServices,
      vehicleDetails,
      hotelDetails,
      vendorNotes,
      validDays,
    } = payload || {};

    const dataToUpdate = {};
    if (offeredPrice !== undefined) {
      const p = Number(offeredPrice);
      if (!Number.isFinite(p) || p <= 0) {
        throw ApiError.badRequest('Təklif qiyməti 0-dan böyük rəqəm olmalıdır.');
      }
      dataToUpdate.offeredPrice = p;
      dataToUpdate.pricePerPerson = bid.request?.totalPassengers > 0 ? p / bid.request.totalPassengers : p;
    }
    if (itineraryProgram !== undefined) dataToUpdate.itineraryProgram = itineraryProgram;
    if (includedServices !== undefined) dataToUpdate.includedServices = JSON.stringify(includedServices);
    if (excludedServices !== undefined) dataToUpdate.excludedServices = JSON.stringify(excludedServices);
    if (vehicleDetails !== undefined) dataToUpdate.vehicleDetails = vehicleDetails;
    if (hotelDetails !== undefined) dataToUpdate.hotelDetails = hotelDetails;
    if (vendorNotes !== undefined) dataToUpdate.vendorNotes = vendorNotes;
    if (validDays !== undefined) {
      dataToUpdate.validUntil = new Date(Date.now() + Math.max(1, Number(validDays) || 3) * 24 * 60 * 60 * 1000);
    }

    const updated = await prisma.customTourBid.update({
      where: { id: bidId },
      data: dataToUpdate,
      include: {
        company: { select: SAFE_COMPANY_SELECT },
      },
    });

    return {
      ...updated,
      offeredPrice: Number(updated.offeredPrice),
      pricePerPerson: Number(updated.pricePerPerson),
      includedServices: safeJsonArray(updated.includedServices),
      excludedServices: safeJsonArray(updated.excludedServices),
    };
  },

  /**
   * Vendor: Withdraw a submitted pending bid
   */
  withdrawBid: async (companyId, bidId) => {
    const bid = await prisma.customTourBid.findUnique({
      where: { id: bidId },
    });

    if (!bid) {
      throw ApiError.notFound('Təklif tapılmadı.');
    }

    if (bid.companyId !== companyId) {
      throw ApiError.forbidden('Bu təklifi geri çəkməyə icazəniz yoxdur.');
    }

    if (bid.status !== 'PENDING') {
      throw ApiError.badRequest('Artıq qəbul edilmiş və ya baxılmış təklifi geri çəkmək mümkün deyil.');
    }

    await prisma.customTourBid.delete({
      where: { id: bidId },
    });

    const req = await prisma.customTourRequest.findUnique({
      where: { id: bid.requestId },
      include: { bids: true },
    });

    if (req) {
      const remainingCount = req.bids.length;
      await prisma.customTourRequest.update({
        where: { id: bid.requestId },
        data: {
          bidsCount: remainingCount,
          status: remainingCount === 0 ? 'OPEN_FOR_BIDS' : req.status,
        },
      });
    }

    return { success: true, message: 'Təklifiniz uğurla geri çəkildi.' };
  },

  /**
   * Vendor: Submit Bid for a Request
   */
  submitBid: async (companyId, requestId, payload) => {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { plan: true },
    });
    if (!company) {
      throw ApiError.notFound('Şirkət tapılmadı.');
    }
    const plan = await resolveCompanyPlan(company);
    const { canUseTenderBoard } = getPlanEntitlements(plan);
    if (!canUseTenderBoard) {
      throw ApiError.forbidden('Tender Masasında təklif göndərmək Peşəkar (Pro) və yuxarı planlarda aktivdir.');
    }

    const request = await prisma.customTourRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      throw ApiError.notFound('Sorğu tapılmadı.');
    }

    if (request.status !== 'OPEN_FOR_BIDS' && request.status !== 'BIDS_REVIEW') {
      throw ApiError.badRequest('Bu tender artıq təklif qəbulu üçün açıq deyil.');
    }

    const {
      offeredPrice,
      itineraryProgram,
      includedServices = [],
      excludedServices = [],
      vehicleDetails,
      hotelDetails,
      vendorNotes,
      validDays = 3,
    } = payload || {};

    const priceNum = Number(offeredPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      throw ApiError.badRequest('Təklif qiyməti 0-dan böyük rəqəm olmalıdır.');
    }

    const bidId = await generateUniqueId('BID', 'customTourBid');
    const pricePerPerson = request.totalPassengers > 0 ? priceNum / request.totalPassengers : priceNum;
    const validUntil = new Date(Date.now() + Math.max(1, Number(validDays) || 3) * 24 * 60 * 60 * 1000);

    const bid = await prisma.customTourBid.create({
      data: {
        id: bidId,
        bidNumber: bidId,
        requestId,
        companyId,
        offeredPrice: priceNum,
        pricePerPerson,
        itineraryProgram: itineraryProgram || 'Tur proqramı razılaşdırılacaq.',
        includedServices: JSON.stringify(Array.isArray(includedServices) ? includedServices : []),
        excludedServices: JSON.stringify(Array.isArray(excludedServices) ? excludedServices : []),
        vehicleDetails: vehicleDetails || null,
        hotelDetails: hotelDetails || null,
        vendorNotes: vendorNotes || null,
        status: 'PENDING',
        validUntil,
      },
      include: {
        company: { select: SAFE_COMPANY_SELECT },
      },
    });

    await prisma.customTourRequest.update({
      where: { id: requestId },
      data: {
        bidsCount: { increment: 1 },
        status: 'BIDS_REVIEW',
      },
    });

    const formattedBid = {
      ...bid,
      offeredPrice: Number(bid.offeredPrice),
      pricePerPerson: Number(bid.pricePerPerson),
      includedServices: safeJsonArray(bid.includedServices),
      excludedServices: safeJsonArray(bid.excludedServices),
    };

    try {
      notificationsService.broadcastTenderNewBid(request.id, request.userId, formattedBid);
    } catch (e) {
      console.warn('Tender new bid WebSocket emit warning:', e.message);
    }

    return formattedBid;
  },

  /**
   * Vendor: Get my submitted bids
   */
  getMyBids: async (companyId) => {
    const bids = await prisma.customTourBid.findMany({
      where: { companyId },
      include: {
        request: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
        bookings: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return bids.map((b) => ({
      ...b,
      offeredPrice: Number(b.offeredPrice),
      pricePerPerson: Number(b.pricePerPerson),
      includedServices: safeJsonArray(b.includedServices),
      excludedServices: safeJsonArray(b.excludedServices),
      request: {
        ...b.request,
        ...formatBudgetFields(b.request),
        destinations: safeJsonArray(b.request.destinations),
        attractions: safeJsonArray(b.request.attractions),
      },
    }));
  },

  /**
   * Customer: Accept winning bid (strips sensitive company bank/IBAN/balance fields)
   */
  acceptBid: async (requestId, bidId, userId) => {
    const bidRecord = await prisma.customTourBid.findUnique({ where: { id: bidId } });
    if (!bidRecord) {
      throw ApiError.notFound('Seçilmiş təklif tapılmadı.');
    }

    const reqId = requestId || bidRecord.requestId;
    if (bidRecord.requestId !== reqId) {
      throw ApiError.badRequest('Təklif bu sorğuya aid deyil.');
    }

    const request = await prisma.customTourRequest.findUnique({
      where: { id: reqId },
      include: { bids: true },
    });

    if (!request) {
      throw ApiError.notFound('Sorğu tapılmadı.');
    }

    if (request.userId !== userId) {
      throw ApiError.forbidden('Bu sorğunun təklifini qəbul etməyə icazəniz yoxdur.');
    }

    if (request.status === 'PAID_CONFIRMED' || request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw ApiError.badRequest('Bu sorğu üzrə təklif qəbulu artıq bağlıdır.');
    }

    const updatedRequest = await prisma.$transaction(async (tx) => {
      await tx.customTourBid.update({
        where: { id: bidId },
        data: { status: 'ACCEPTED' },
      });

      await tx.customTourBid.updateMany({
        where: {
          requestId: reqId,
          id: { not: bidId },
        },
        data: { status: 'REJECTED' },
      });

      return tx.customTourRequest.update({
        where: { id: reqId },
        data: {
          acceptedBidId: bidId,
          status: 'ACCEPTED',
        },
        include: {
          bids: {
            include: {
              company: { select: SAFE_COMPANY_SELECT },
            },
          },
        },
      });
    });

    try {
      notificationsService.broadcastTenderBidAccepted({
        requestId: reqId,
        bidId,
        companyId: bidRecord.companyId,
        offeredPrice: Number(bidRecord.offeredPrice),
      });
    } catch (e) {
      console.warn('Tender bid accepted WebSocket emit warning:', e.message);
    }

    return {
      ...updatedRequest,
      ...formatBudgetFields(updatedRequest),
      destinations: safeJsonArray(updatedRequest.destinations),
      attractions: safeJsonArray(updatedRequest.attractions),
      bids: updatedRequest.bids.map((b) => ({
        ...b,
        offeredPrice: Number(b.offeredPrice),
        pricePerPerson: Number(b.pricePerPerson),
        includedServices: safeJsonArray(b.includedServices),
        excludedServices: safeJsonArray(b.excludedServices),
      })),
    };
  },

  /**
   * Customer / Checkout: Pay & confirm custom tour booking
   */
  checkoutBooking: async (requestId, bidId, userId, paymentPayload = {}) => {
    const {
      paymentType = 'FULL',
      paymentMethod,
      installmentMonths,
      cardLast4,
      paymentReference,
    } = paymentPayload;

    const bid = await prisma.customTourBid.findUnique({
      where: { id: bidId },
      include: { company: { include: { plan: true } } },
    });

    if (!bid) {
      throw ApiError.notFound('Təklif tapılmadı.');
    }

    const reqId = requestId || bid.requestId;
    if (bid.requestId !== reqId) {
      throw ApiError.badRequest('Təklif bu sorğuya aid deyil.');
    }

    const request = await prisma.customTourRequest.findUnique({
      where: { id: reqId },
      include: { booking: true },
    });

    if (!request) {
      throw ApiError.notFound('Sorğu tapılmadı.');
    }

    if (request.userId !== userId) {
      throw ApiError.forbidden('Bu təklif üzrə ödəniş etməyə icazəniz yoxdur.');
    }

    if (bid.status !== 'ACCEPTED') {
      throw ApiError.badRequest('Yalnız qəbul edilmiş (ACCEPTED) təklif üzrə ödəniş edilə bilər.');
    }

    if (request.booking || request.status === 'PAID_CONFIRMED') {
      throw ApiError.conflict('Bu fərdi tur sorğusu artıq bron edilib və ödənilib.');
    }

    const normalizedCardLast4 = cardLast4 ? String(cardLast4).replace(/\D/g, '').slice(-4) : '';
    const isCardCheckout =
      Boolean(normalizedCardLast4) || String(paymentMethod || '').toUpperCase() === 'CARD';

    const txId = await generateUniqueId('TX', 'transaction');
    const resolvedPaymentRef =
      paymentReference || (isCardCheckout ? `PAY-${txId.replace(/^TX-/, '')}` : null);

    // Production mühitində nə kart məlumatı, nə də təsdiqlənmiş ödəniş referansı olmadan təsdiqlənməyə icazə verilmir
    if (env.NODE_ENV === 'production' && !resolvedPaymentRef) {
      throw ApiError.badRequest(
        'Ödəniş şlüzündən təsdiqlənmiş ödəniş əməliyyatı (paymentReference) olmadan rezervasiya təsdiqlənə bilməz.'
      );
    }

    const rawPaymentType = String(paymentType || 'FULL').toUpperCase();
    const normalizedPaymentType = ['FULL', 'DEPOSIT_30', 'INSTALLMENT'].includes(rawPaymentType)
      ? rawPaymentType
      : 'FULL';

    const total = Number(bid.offeredPrice);
    let paid = total;
    let balance = 0;
    let pStatus = 'PAID';

    if (normalizedPaymentType === 'DEPOSIT_30') {
      paid = Math.round(total * 0.3 * 100) / 100;
      balance = Math.round((total - paid) * 100) / 100;
      pStatus = 'PARTIALLY_PAID';
    } else if (normalizedPaymentType === 'INSTALLMENT') {
      paid = total;
      balance = 0;
      pStatus = 'PAID';
    }

    const plan = await resolveCompanyPlan(bid.company);
    const commissionRate = getCommissionRateForTour(plan);
    const commissionAmount = Math.round(((paid * commissionRate) / 100) * 100) / 100;
    const netAmount = Math.round((paid - commissionAmount) * 100) / 100;

    const bookingId = await generateUniqueId('CTB', 'customTourBooking');
    const voucherCode = `VOUCHER-${bookingId}`;
    const isEscrow = Boolean(request.startDate && new Date(request.startDate) > new Date());

    const paymentTypeLabel =
      normalizedPaymentType === 'DEPOSIT_30'
        ? '30% Depozit'
        : normalizedPaymentType === 'INSTALLMENT'
          ? `Taksit (${Number(installmentMonths) || 1} ay)`
          : 'Tam ödəniş';

    const booking = await prisma.$transaction(async (tx) => {
      const created = await tx.customTourBooking.create({
        data: {
          id: bookingId,
          bookingNumber: bookingId,
          requestId: reqId,
          bidId,
          userId,
          companyId: bid.companyId,
          totalAmount: total,
          paidAmount: paid,
          balanceAmount: balance,
          paymentType: normalizedPaymentType,
          paymentStatus: pStatus,
          voucherCode,
          status: 'CONFIRMED',
        },
      });

      await tx.customTourRequest.update({
        where: { id: reqId },
        data: { status: 'PAID_CONFIRMED' },
      });

      await tx.transaction.create({
        data: {
          id: txId,
          companyId: bid.companyId,
          type: 'CUSTOM_TOUR_SALE',
          amount: paid,
          commission: commissionAmount,
          netAmount,
          status: 'Completed',
          description: `Fərdi Tur (${request.requestNumber}) — ${paymentTypeLabel} [${resolvedPaymentRef || bookingId}]${normalizedCardLast4 ? ` (**** ${normalizedCardLast4})` : ''}`,
        },
      });

      await tx.company.update({
        where: { id: bid.companyId },
        data: isEscrow
          ? { pendingBalance: { increment: netAmount } }
          : { availableBalance: { increment: netAmount } },
      });

      return created;
    });

    return {
      ...booking,
      totalAmount: Number(booking.totalAmount),
      paidAmount: Number(booking.paidAmount),
      balanceAmount: Number(booking.balanceAmount),
      paymentReference: resolvedPaymentRef || null,
      transactionId: txId,
    };
  },
};
