import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import cacheService from '../../utils/cache.js';

class ReviewsService {
  async _recalculateRatings(tourId, companyId) {
    const tourAgg = await prisma.review.aggregate({
      where: { tourId },
      _avg: { rating: true },
      _count: { rating: true }
    });

    const tourAverageRating = tourAgg._avg.rating
      ? parseFloat(tourAgg._avg.rating.toFixed(1))
      : 0;

    let companyAverageRating = 0;
    if (companyId) {
      const companyAgg = await prisma.review.aggregate({
        where: { tour: { companyId } },
        _avg: { rating: true }
      });
      companyAverageRating = companyAgg._avg.rating
        ? parseFloat(companyAgg._avg.rating.toFixed(2))
        : 0;

      await prisma.company.update({
        where: { id: companyId },
        data: { rating: companyAverageRating }
      });
    }

    cacheService.clear();

    return {
      tourAverageRating,
      tourReviewCount: tourAgg._count.rating || 0,
      companyAverageRating
    };
  }

  async createReview(tourId, userId, data) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('İstifadəçi tapılmadı.');

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    // 1. Müştəri bu turun biletini alıbmı yoxlanışı
    const confirmedBooking = await prisma.booking.findFirst({
      where: {
        tourId,
        contactEmail: user.email,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        deletedAt: null
      }
    });

    if (!confirmedBooking) {
      throw ApiError.badRequest('Yalnız turun biletini satın almış real müştərilər rəy yaza bilərlər.');
    }

    // 2. Turun vaxtı bitibmi yoxlanışı (real təcrübədən sonra rəy)
    if (new Date(tour.startDate) > new Date()) {
      throw ApiError.badRequest('Tur hələ başlamayıb. Yalnız tur başladıqdan sonra rəy yaza bilərsiniz.');
    }

    // 3. Təkrarlanmayan rəy yoxlanışı
    const alreadyReviewed = await prisma.review.findFirst({
      where: { tourId, userId }
    });

    if (alreadyReviewed) {
      throw ApiError.badRequest('Siz artıq bu tura rəy yazmısınız.');
    }

    // 4. Reytinq və rəy mətni validasiyası
    const rating = Number(data.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw ApiError.badRequest('Reytinq 1 ilə 5 arasında tam ədəd olmalıdır.');
    }

    const comment = typeof data.comment === 'string' ? data.comment.trim() : '';
    if (!comment) {
      throw ApiError.badRequest('Rəy mətni boş ola bilməz.');
    }

    const id = await generateUniqueId('R', 'review');
    const createdReview = await prisma.review.create({
      data: {
        id,
        tourId,
        userId,
        rating,
        comment
      },
      include: {
        user: { select: { name: true } }
      }
    });

    const ratingSummary = await this._recalculateRatings(tourId, tour.companyId);

    return {
      ...createdReview,
      tourAverageRating: ratingSummary.tourAverageRating,
      companyRating: ratingSummary.companyAverageRating
    };
  }

  async deleteReview(reviewId) {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        tour: { select: { id: true, companyId: true } }
      }
    });

    if (!review) {
      throw ApiError.notFound('Rəy tapılmadı.');
    }

    await prisma.review.delete({
      where: { id: reviewId }
    });

    const ratingSummary = await this._recalculateRatings(review.tourId, review.tour?.companyId);

    return {
      success: true,
      id: reviewId,
      tourAverageRating: ratingSummary.tourAverageRating,
      companyRating: ratingSummary.companyAverageRating
    };
  }

  async getTourReviews(tourId) {
    if (!tourId) {
      throw ApiError.badRequest('Tur ID daxil edilməlidir.');
    }

    const reviews = await prisma.review.findMany({
      where: { tourId },
      include: {
        user: { select: { name: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    const averageRating = reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

    return {
      reviews,
      averageRating: parseFloat(averageRating.toFixed(1)),
      totalReviews: reviews.length
    };
  }

  async getVendorSatisfactionIndex(companyId) {
    const tours = await prisma.tour.findMany({
      where: { companyId },
      select: { id: true }
    });

    const tourIds = tours.map((t) => t.id);

    const reviews = await prisma.review.findMany({
      where: { tourId: { in: tourIds } }
    });

    const satisfactionScore = reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 20
      : 0;

    return {
      satisfactionScore: `${parseFloat(satisfactionScore.toFixed(1))}%`,
      totalReviewsReceived: reviews.length
    };
  }
}

export const reviewsService = new ReviewsService();
export default reviewsService;
