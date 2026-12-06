import crypto from 'crypto';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';

class LoyaltyService {
  async getOffers() {
    const now = new Date();
    const offers = await prisma.loyaltyOffer.findMany({
      where: {
        AND: [
          {
            OR: [
              { startDate: null },
              { startDate: { lte: now } }
            ]
          },
          {
            OR: [
              { endDate: null },
              { endDate: { gte: now } }
            ]
          }
        ]
      },
      orderBy: { requiredPoints: 'asc' }
    });

    return offers.filter((offer) => offer.maxUsage === 0 || offer.usedCount < offer.maxUsage);
  }

  async createOffer(data) {
    const id = await generateUniqueId('LYO', 'loyaltyOffer');
    return prisma.loyaltyOffer.create({
      data: {
        id,
        partnerName: data.partnerName,
        offerName: data.offerName,
        description: data.description,
        requiredPoints: parseInt(data.requiredPoints, 10),
        maxUsage: parseInt(data.maxUsage || 0, 10),
        category: data.category || 'TRAVEL',
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null
      }
    });
  }

  // Müştərinin loyalty təklifindən xal ilə yararlanması
  async redeemOffer(userId, offerId) {
    const historyId = await generateUniqueId('LYH', 'loyaltyHistory');
    const voucherCode = `RW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    // Atomik tranzaksiya (bütün yoxlamalar və yeniləmələr tranzaksiya daxilində)
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const offer = await tx.loyaltyOffer.findUnique({ where: { id: offerId } });
      if (!offer) throw ApiError.notFound('Təklif tapılmadı.');

      if (offer.startDate && offer.startDate > now) {
        throw ApiError.badRequest('Bu təklif hələ aktiv deyil.');
      }
      if (offer.endDate && offer.endDate < now) {
        throw ApiError.badRequest('Bu təklifin müddəti bitib.');
      }

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, loyaltyPoints: true }
      });
      if (!user) throw ApiError.notFound('İstifadəçi tapılmadı.');

      if (user.loyaltyPoints < offer.requiredPoints) {
        throw ApiError.badRequest(`Kifayət qədər xalınız yoxdur. Lazım olan: ${offer.requiredPoints}, Sizdə olan: ${user.loyaltyPoints}`);
      }

      // 1. Atomik xal çıxımı (yarış vəziyyətinə qarşı şərtli updateMany)
      const userDebit = await tx.user.updateMany({
        where: {
          id: userId,
          loyaltyPoints: { gte: offer.requiredPoints }
        },
        data: {
          loyaltyPoints: { decrement: offer.requiredPoints }
        }
      });
      if (userDebit.count === 0) {
        throw ApiError.badRequest('Kifayət qədər xalınız yoxdur.');
      }

      // 2. Təklifin istifadə sayını atomik artırırıq (maxUsage > 0 olduqda limit yoxlanır)
      if (offer.maxUsage > 0) {
        const offerUpdate = await tx.loyaltyOffer.updateMany({
          where: {
            id: offerId,
            usedCount: { lt: offer.maxUsage }
          },
          data: {
            usedCount: { increment: 1 }
          }
        });
        if (offerUpdate.count === 0) {
          throw ApiError.badRequest('Bu təklifin limiti dolub.');
        }
      } else {
        await tx.loyaltyOffer.update({
          where: { id: offerId },
          data: {
            usedCount: { increment: 1 }
          }
        });
      }

      // 3. Xal tarixçəsi loqu yazırıq
      const log = await tx.loyaltyHistory.create({
        data: {
          id: historyId,
          userId,
          actionType: 'SPENT',
          points: offer.requiredPoints,
          description: `${offer.partnerName} - ${offer.offerName} təklifi üçün xal xərcləndi (Kupon: ${voucherCode}).`
        }
      });

      return {
        id: log.id,
        voucherCode,
        offerName: offer.offerName,
        partnerName: offer.partnerName,
        pointsSpent: offer.requiredPoints,
        remainingPoints: Math.max(0, user.loyaltyPoints - offer.requiredPoints),
        createdAt: log.createdAt
      };
    });
  }

  async getPointsHistory(userId) {
    return prisma.loyaltyHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getAllHistory() {
    return prisma.loyaltyHistory.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' }
    });
  }
}

export const loyaltyService = new LoyaltyService();
export default loyaltyService;
