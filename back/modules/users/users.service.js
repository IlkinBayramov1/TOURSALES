import crypto from 'crypto';
import prisma from '../../config/db.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import { resolveRegionStops } from '../../config/azRegions.js';

function parseTourPackagesSafe(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  return list
    .filter((pkg) => pkg && typeof pkg === 'object' && !Array.isArray(pkg))
    .map((pkg, idx) => {
      let inclusions = [];
      const rawInc = pkg.inclusions !== undefined ? pkg.inclusions : pkg.inclusionsText;
      if (Array.isArray(rawInc)) {
        inclusions = rawInc.map((i) => String(i ?? '').trim()).filter(Boolean);
      } else if (typeof rawInc === 'string' && rawInc.trim()) {
        const trimmedInc = rawInc.trim();
        if (trimmedInc.startsWith('[')) {
          try {
            const parsedInc = JSON.parse(trimmedInc);
            if (Array.isArray(parsedInc)) {
              inclusions = parsedInc.map((i) => String(i ?? '').trim()).filter(Boolean);
            }
          } catch {
            inclusions = trimmedInc.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          }
        } else {
          inclusions = trimmedInc.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        }
      }
      const parsedPrice = Number(pkg.price);
      const parsedSort = Number(pkg.sortOrder);
      return {
        ...pkg,
        id: typeof pkg.id === 'string' ? pkg.id.trim() : String(pkg.id ?? '').trim(),
        name: typeof pkg.name === 'string' ? pkg.name.trim() : String(pkg.name ?? '').trim(),
        price: Number.isFinite(parsedPrice) ? Math.round(parsedPrice * 100) / 100 : 0,
        inclusions,
        sortOrder: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : idx,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

class UsersService {
  async getAllCustomers(filters = {}) {
    const { search, page = 1, limit = 50 } = filters;
    const take = Math.min(200, Math.max(1, Number(limit) || 50));
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;

    const where = {
      role: 'User',
      deletedAt: null
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } }
      ];
    }

    const customers = await prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' }
    });

    // Müştərilərin sifariş sayı və xərclərini dinamik hesablayırıq
    const customerStats = await Promise.all(
      customers.map(async (customer) => {
        const bookings = await prisma.booking.findMany({
          where: { contactEmail: { equals: customer.email, mode: 'insensitive' } }
        });

        const totalSpent = Number(bookings.reduce((sum, b) => sum + Number(b.paidAmount || 0), 0).toFixed(2));
        const debt = Number(bookings.reduce((sum, b) => sum + Number(b.remainingAmount || 0), 0).toFixed(2));

        return {
          id: customer.id,
          name: customer.name || 'Bilinmir',
          email: customer.email,
          role: customer.role,
          loyaltyPoints: customer.loyaltyPoints,
          createdAt: customer.createdAt,
          bookingCount: bookings.length,
          totalSpent,
          debtStatus: debt > 0 ? `Borcu var (${debt} AZN)` : 'Borcu yoxdur',
          bookings
        };
      })
    );

    return customerStats;
  }

  async getCustomerDetails(id) {
    const customer = await prisma.user.findFirst({
      where: { id, deletedAt: null }
    });

    if (!customer) return null;

    const [
      bookings,
      customTourRequests,
      hotelBookings,
      supportTickets,
      loyaltyHistory,
      conversations
    ] = await Promise.all([
      prisma.booking.findMany({
        where: { contactEmail: customer.email, deletedAt: null },
        include: { tour: { select: { id: true, title: true, startDate: true, price: true } } },
        orderBy: { createdAt: 'desc' },
        take: 30
      }),
      prisma.customTourRequest.findMany({
        where: { userId: id },
        include: {
          _count: { select: { bids: true } },
          booking: { select: { id: true, bookingNumber: true, status: true, totalAmount: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.hotelBooking.findMany({
        where: { userId: id },
        include: { hotel: { select: { id: true, name: true, city: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.supportTicket.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.loyaltyHistory.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.conversation.findMany({
        where: { userId: id },
        include: { company: { select: { id: true, name: true } } },
        orderBy: { lastMessageAt: 'desc' },
        take: 25
      })
    ]);

    const totalSpent = Number(bookings.reduce((sum, b) => sum + Number(b.paidAmount || 0), 0).toFixed(2));
    const debtAmount = Number(bookings.reduce((sum, b) => sum + Number(b.remainingAmount || 0), 0).toFixed(2));

    return {
      id: customer.id,
      name: customer.name || 'Bilinmir',
      email: customer.email,
      phoneNumber: customer.phoneNumber,
      role: customer.role,
      status: customer.status,
      loyaltyPoints: customer.loyaltyPoints,
      createdAt: customer.createdAt,
      bookingCount: bookings.length,
      totalSpent,
      debtAmount,
      debtStatus: debtAmount > 0 ? `Borcu var (${debtAmount} AZN)` : 'Borcu yoxdur',
      bookingHistory: bookings,
      customTourRequests,
      hotelBookings,
      supportTickets,
      loyaltyHistory,
      conversations
    };
  }

  async anonymizeCustomer(id) {
    const customer = await prisma.user.findUnique({
      where: { id }
    });

    if (!customer) throw ApiError.notFound('Müştəri tapılmadı.');

    // Yoxlayırıq: Əgər aktiv borcu varsa anonimləşdirməyə icazə vermirik
    const bookings = await prisma.booking.findMany({
      where: { contactEmail: customer.email }
    });
    const totalRemaining = bookings.reduce((sum, b) => sum + Number(b.remainingAmount || 0), 0);
    if (totalRemaining > 0) {
      throw ApiError.badRequest('Aktiv borcu olan müştərini anonimləşdirmək/silmək olmaz.');
    }

    const anonymizedEmail = `deleted_user_${customer.id}@anonymized.com`;

    // Müştərinin rezervasiyalardakı email-ni də güncəlləyirik ki, maliyyə hesabatlarında tutarlı qalsın
    await prisma.$transaction([
      prisma.booking.updateMany({
        where: { contactEmail: customer.email },
        data: {
          passengerName: 'Silinmiş',
          passengerSurname: 'İstifadəçi',
          passengerPassport: 'ANONYMIZED',
          contactNumber: 'ANONYMIZED',
          contactEmail: anonymizedEmail
        }
      }),
      prisma.user.update({
        where: { id },
        data: {
          name: 'Anonymized User',
          email: anonymizedEmail,
          phoneNumber: null,
          status: 'Suspended',
          deletedAt: new Date(),
          password: 'ANONYMIZED_' + crypto.randomBytes(16).toString('hex'),
          loyaltyPoints: 0,
          twoFactorEnabled: false,
          twoFactorSecret: null
        }
      }),
      // Bütün aktiv sessiyaları və refresh tokenləri sonlandırırıq
      prisma.session.deleteMany({
        where: { userId: id }
      }),
      prisma.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_ANONYMIZED' }
      })
    ]);

    return { success: true };
  }

  async exportCustomersToExcel(filters = {}) {
    const customers = await this.getAllCustomers(filters);

    const columns = [
      { header: 'İstifadəçi ID', key: 'id', width: 15 },
      { header: 'Ad Soyad', key: 'name', width: 25 },
      { header: 'Email', key: 'email', width: 25 },
      { header: 'Qoşulma Tarixi', key: 'createdAt', width: 20 },
      { header: 'Sifariş Sayı', key: 'bookingCount', width: 15 },
      { header: 'Ümumi Xərc (AZN)', key: 'totalSpent', width: 18 },
      { header: 'Loyalty Xalı', key: 'loyaltyPoints', width: 15 },
      { header: 'Borc Vəziyyəti', key: 'debtStatus', width: 25 }
    ];

    const formattedData = customers.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      createdAt: c.createdAt.toISOString().split('T')[0],
      bookingCount: c.bookingCount,
      totalSpent: c.totalSpent,
      loyaltyPoints: c.loyaltyPoints,
      debtStatus: c.debtStatus
    }));

    return generateExcel(formattedData, columns, 'Müştərilər');
  }

  async getProfile(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phoneNumber: true,
        role: true,
        status: true,
        loyaltyPoints: true,
        createdAt: true,
        updatedAt: true
      }
    });

    if (!user) {
      throw ApiError.notFound('İstifadəçi tapılmadı.');
    }

    return user;
  }

  async updateProfile(userId, data) {
    const { name, phone, phoneNumber } = data;
    const phoneToUpdate = phone !== undefined ? phone : phoneNumber;

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(name !== undefined && { name }),
        ...(phoneToUpdate !== undefined && { phoneNumber: phoneToUpdate })
      },
      select: {
        id: true,
        email: true,
        name: true,
        phoneNumber: true,
        role: true,
        status: true,
        loyaltyPoints: true,
        createdAt: true,
        updatedAt: true
      }
    });

    return user;
  }

  async changePassword(userId, { oldPassword, newPassword }, currentToken = null) {
    if (!oldPassword || !newPassword) {
      throw ApiError.badRequest('Köhnə və yeni şifrə daxil edilməlidir.');
    }

    if (newPassword.length < 6) {
      throw ApiError.badRequest('Yeni şifrə ən azı 6 simvoldan ibarət olmalıdır.');
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw ApiError.notFound('İstifadəçi tapılmadı.');
    }

    // Verify old password
    const { authService } = await import('../auth/auth.service.js');
    const isMatch = await authService.verifyPassword(user, oldPassword);
    if (!isMatch) {
      throw ApiError.badRequest('Cari şifrə yanlışdır.');
    }

    const hashedPassword = await authService.hashPassword(newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          password: hashedPassword,
          hashAlgorithm: 'BCRYPT'
        }
      }),
      prisma.session.deleteMany({
        where: {
          userId,
          ...(currentToken ? { token: { not: currentToken } } : {})
        }
      }),
      prisma.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'PASSWORD_CHANGED' }
      })
    ]);

    return { success: true };
  }

  async getLoyalty(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, loyaltyPoints: true, name: true, email: true }
    });

    if (!user) {
      throw ApiError.notFound('İstifadəçi tapılmadı.');
    }

    const points = user.loyaltyPoints || 0;
    let tier = 'BRONZE';
    let tierDiscount = 0;

    if (points >= 3000) {
      tier = 'PLATINUM';
      tierDiscount = 10;
    } else if (points >= 1500) {
      tier = 'GOLD';
      tierDiscount = 5;
    } else if (points >= 500) {
      tier = 'SILVER';
      tierDiscount = 3;
    }

    const history = await prisma.loyaltyHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });

    return {
      points,
      tier,
      tierDiscount,
      history: history.map(h => ({
        id: h.id,
        description: h.description,
        points: h.points,
        type: h.actionType === 'EARNED' ? 'EARNED' : 'REDEEMED',
        createdAt: h.createdAt.toISOString()
      }))
    };
  }

  async getFavorites(userId) {
    if (!userId) return [];

    const favRows = await prisma.userFavorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { tourId: true }
    });

    if (!favRows || favRows.length === 0) {
      return [];
    }

    const tourIds = favRows.map((r) => r.tourId);
    const tours = await prisma.tour.findMany({
      where: {
        id: { in: tourIds },
        deletedAt: null
      },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            phoneNumber: true,
            rating: true
          }
        }
      }
    });

    const tourMap = new Map(
      tours.map((t) => {
        const sortedRegions = [...(t.regions || [])].sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
        );
        const routeStops = t.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
        const regions = routeStops.length > 0
          ? routeStops.map((s) => s.code)
          : sortedRegions.map((r) => r.name).filter(Boolean);
        const primaryRegion =
          regions[0] ||
          t.destinationCountry ||
          t.hotelName ||
          (t.type === 'FOREIGN' ? 'Beynəlxalq' : 'Qarabağ');

        return [
          t.id,
          {
            ...t,
            region: primaryRegion,
            regions,
            routeStops,
            meetingPoint: t.meetingPointAddress || '',
            meetingPointAddress: t.meetingPointAddress || '',
            meetingLat: t.meetingPointLat ?? null,
            meetingLng: t.meetingPointLng ?? null,
            pricingMode: t.pricingMode || 'SINGLE',
            packages: parseTourPackagesSafe(t.packages),
          },
        ];
      })
    );
    return tourIds.map((id) => tourMap.get(id)).filter(Boolean);
  }

  async toggleFavorite(userId, tourId) {
    if (!userId || !tourId) throw ApiError.badRequest('İstifadəçi və ya Tur ID daxil edilməlidir.');
    const tour = await prisma.tour.findFirst({ where: { id: tourId, deletedAt: null } });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const existing = await prisma.userFavorite.findFirst({
      where: { userId, tourId }
    });

    let isFavorite = false;
    if (existing) {
      await prisma.userFavorite.deleteMany({
        where: { userId, tourId }
      });
      if (tour.favoriteCount > 0) {
        await prisma.tour.update({
          where: { id: tourId },
          data: { favoriteCount: { decrement: 1 } }
        }).catch(() => {});
      }
      isFavorite = false;
    } else {
      const favId = `FAV-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      await prisma.userFavorite.create({
        data: {
          id: favId,
          userId,
          tourId
        }
      });
      await prisma.tour.update({
        where: { id: tourId },
        data: { favoriteCount: { increment: 1 } }
      }).catch(() => {});
      isFavorite = true;
    }

    return { isFavorite, tourId };
  }

  async syncFavorites(userId, tourIds = []) {
    if (!userId || !Array.isArray(tourIds)) {
      return this.getFavorites(userId);
    }

    const cleanIds = [...new Set(
      tourIds
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim())
    )];

    if (cleanIds.length === 0) {
      const existingRows = await prisma.userFavorite.findMany({
        where: { userId },
        select: { tourId: true }
      });
      if (existingRows.length > 0) {
        const removedTourIds = existingRows.map((r) => r.tourId);
        await prisma.userFavorite.deleteMany({ where: { userId } });
        await prisma.tour.updateMany({
          where: {
            id: { in: removedTourIds },
            favoriteCount: { gt: 0 }
          },
          data: { favoriteCount: { decrement: 1 } }
        });
      }
      return [];
    }

    const existingRows = await prisma.userFavorite.findMany({
      where: { userId },
      select: { tourId: true }
    });
    const existingSet = new Set(existingRows.map((r) => r.tourId));
    const missingIds = cleanIds.filter((id) => !existingSet.has(id));

    if (missingIds.length > 0) {
      const validTours = await prisma.tour.findMany({
        where: { id: { in: missingIds }, deletedAt: null },
        select: { id: true }
      });
      for (const tour of validTours) {
        const favId = `FAV-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        await prisma.userFavorite.create({
          data: { id: favId, userId, tourId: tour.id }
        }).catch(() => {});
        await prisma.tour.update({
          where: { id: tour.id },
          data: { favoriteCount: { increment: 1 } }
        }).catch(() => {});
      }
    }

    return this.getFavorites(userId);
  }
}

export const usersService = new UsersService();
export default usersService;
