import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import ledgerService from '../finance/ledger.service.js';
import whatsappProvider from '../notifications/whatsapp.provider.js';
import {
  StripeAdapter,
  BirBankAdapter,
  KapitalAdapter,
  EManatAdapter,
  MilliONAdapter,
  TamKartAdapter,
  BolkartAdapter,
  AlbaliAdapter
} from './payment.provider.js';

const AMOUNT_TOLERANCE = 0.02;

class PaymentOrchestrator {
  constructor() {
    this.providers = new Map();
    this.registerProvider(new StripeAdapter());
    this.registerProvider(new BirBankAdapter());
    this.registerProvider(new KapitalAdapter());
    this.registerProvider(new EManatAdapter());
    this.registerProvider(new MilliONAdapter());
    this.registerProvider(new TamKartAdapter());
    this.registerProvider(new BolkartAdapter());
    this.registerProvider(new AlbaliAdapter());
  }

  registerProvider(adapter) {
    this.providers.set(adapter.name.toUpperCase(), adapter);
  }

  getProvider(providerName) {
    const adapter = this.providers.get((providerName || '').toUpperCase());
    if (!adapter) {
      throw ApiError.badRequest(`Dəstəklənməyən ödəniş provayderi: ${providerName}`);
    }
    return adapter;
  }

  computeExpectedAmount(booking, paymentType) {
    const totalAmount = Number(booking.totalAmount);
    const remainingAmount = Number(booking.remainingAmount);

    if (paymentType === 'DEPOSIT') {
      const depositPercent = Number(booking.tour?.depositPercentage || 30);
      return Number(((totalAmount * depositPercent) / 100).toFixed(2));
    }
    if (paymentType === 'BALANCE') {
      return Number(remainingAmount.toFixed(2));
    }
    return Number((remainingAmount > 0 ? remainingAmount : totalAmount).toFixed(2));
  }

  // 1. Ödəniş başlatma (Payment Initiation via Adapter)
  async initiatePayment(data) {
    const {
      bookingId,
      amount,
      currency = 'AZN',
      provider = 'BIRBANK',
      returnUrl,
      cancelUrl,
      installmentMonths = 1,
      paymentType = 'FULL' // 'FULL', 'DEPOSIT', 'BALANCE'
    } = data;

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true }
    });

    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');

    const adapter = this.getProvider(provider);
    const paymentId = await generateUniqueId('PAY', 'transaction');

    const paymentResult = await adapter.createPayment({
      bookingId,
      amount,
      currency,
      returnUrl,
      cancelUrl,
      installmentMonths
    });

    return {
      paymentId,
      bookingId,
      amount,
      currency,
      provider: adapter.name,
      paymentType,
      installmentMonths,
      providerTransactionId: paymentResult.providerTransactionId,
      status: 'PENDING',
      paymentUrl: paymentResult.paymentUrl,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000)
    };
  }

  // 2. Webhook İdarəçiliyi və Atomik DB-based Idempotency Layer
  async handleWebhook({ provider, idempotencyKey, headers = {}, payload = {}, rawBody = null }) {
    const adapter = this.getProvider(provider);

    // Verify provider-specific HMAC-SHA256 signature
    adapter.verifyWebhook(headers, payload, rawBody);

    // Fast-path replay check before opening transaction
    const existingLog = await prisma.webhookLog.findUnique({
      where: { idempotencyKey }
    });

    if (existingLog) {
      console.log(`[Webhook Warning] Təkrar webhook alındı (Idempotency Key: ${idempotencyKey}). Əməliyyat rədd edildi.`);
      return { status: 'SKIPPED_DUPLICATE', idempotencyKey };
    }

    const { bookingId, amount, status, paymentType = 'FULL' } = payload || {};
    let notificationContext = null;
    let processingStatus = 'PROCESSED';

    try {
      await prisma.$transaction(async (tx) => {
        // Atomic idempotency reservation inside transaction (unique constraint protects against race conditions)
        const whlId = await generateUniqueId('WHL', 'webhookLog');
        await tx.webhookLog.create({
          data: {
            id: whlId,
            provider: adapter.name,
            idempotencyKey,
            payload: JSON.stringify(payload || {}),
            status: 'PROCESSING'
          }
        });

        if (status === 'SUCCESS' || status === 'PAID') {
          const booking = await tx.booking.findFirst({
            where: { id: bookingId, deletedAt: null },
            include: { tour: { include: { company: { include: { plan: true } } } } }
          });

          if (!booking) {
            processingStatus = 'BOOKING_NOT_FOUND';
          } else if (booking.paymentStatus === 'PAID' && Number(booking.remainingAmount) <= 0) {
            processingStatus = 'SKIPPED_ALREADY_PAID';
          } else {
            const expectedAmount = this.computeExpectedAmount(booking, paymentType);
            let paidTxAmount = expectedAmount;

            if (amount !== undefined && amount !== null && amount !== '') {
              const numericAmount = Number(amount);
              if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
                throw ApiError.badRequest('Webhook ödəniş məbləği etibarsızdır.');
              }
              if (Math.abs(numericAmount - expectedAmount) > AMOUNT_TOLERANCE) {
                throw ApiError.badRequest(
                  `Ödəniş məbləği gözlənilən məbləğlə uyğun gəlmir (Gözlənilən: ${expectedAmount.toFixed(2)}, Alınan: ${numericAmount.toFixed(2)}).`
                );
              }
              paidTxAmount = numericAmount;
            }

            const tour = booking.tour;
            const plan = tour?.company?.plan;
            const commissionRate = plan
              ? Number(tour.type === 'DOMESTIC' ? plan.domesticCommission : plan.foreignCommission)
              : 10.0;

            const totalDec = new Prisma.Decimal(paidTxAmount.toFixed(2));
            const commDec = totalDec.mul(new Prisma.Decimal(commissionRate)).div(100).toDecimalPlaces(4);
            const netDec = totalDec.sub(commDec);

            let updatedPaymentStatus = 'PAID';
            let updatedPaidAmount = Number(booking.totalAmount);
            let updatedRemainingAmount = 0.0;
            let depositPaidAt = booking.depositPaidAt;
            let balancePaidAt = booking.balancePaidAt;

            if (paymentType === 'DEPOSIT') {
              updatedPaymentStatus = 'PARTIALLY_PAID';
              updatedPaidAmount = Number((Number(booking.paidAmount) + paidTxAmount).toFixed(2));
              updatedRemainingAmount = Math.max(0, Number((Number(booking.totalAmount) - updatedPaidAmount).toFixed(2)));
              depositPaidAt = new Date();
            } else if (paymentType === 'BALANCE') {
              updatedPaymentStatus = 'PAID';
              updatedPaidAmount = Number(booking.totalAmount);
              updatedRemainingAmount = 0.0;
              balancePaidAt = new Date();
            }

            // Booking statusunu yeniləmək
            await tx.booking.update({
              where: { id: bookingId },
              data: {
                status: 'CONFIRMED',
                paymentStatus: updatedPaymentStatus,
                paidAmount: updatedPaidAmount,
                remainingAmount: updatedRemainingAmount,
                depositPaidAt,
                balancePaidAt
              }
            });

            // Transaction qeydinin yaradılması
            const txId = await generateUniqueId('TX', 'transaction');
            const txType =
              paymentType === 'DEPOSIT'
                ? 'TICKET_SALE_DEPOSIT'
                : paymentType === 'BALANCE'
                  ? 'TICKET_SALE_BALANCE'
                  : 'TICKET_SALE';

            await tx.transaction.create({
              data: {
                id: txId,
                companyId: booking.companyId,
                bookingId: booking.id,
                type: txType,
                amount: totalDec,
                commission: commDec,
                netAmount: netDec,
                status: 'Completed',
                description: `${adapter.name} ${paymentType} ödənişi (${tour?.title || booking.id})`
              }
            });

            // Şirkətin əlçatan balansının artırılması
            await tx.company.update({
              where: { id: booking.companyId },
              data: {
                availableBalance: { increment: netDec }
              }
            });

            // Ledger İkiqat yazılışı
            await ledgerService.recordBookingSale({
              bookingId,
              companyId: booking.companyId,
              totalAmount: totalDec,
              commissionAmount: commDec,
              netAmount: netDec,
              description: `${adapter.name} ${paymentType} Ödənişi Webhook İdempotent Təsdiqi`
            }, tx);

            notificationContext = { booking, tour, paidTxAmount, paymentType };
          }
        }

        await tx.webhookLog.update({
          where: { id: whlId },
          data: { status: processingStatus }
        });
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        console.log(`[Webhook Warning] Təkrar webhook alındı (Idempotency Key: ${idempotencyKey}).`);
        return { status: 'SKIPPED_DUPLICATE', idempotencyKey };
      }
      throw err;
    }

    // WhatsApp Bildirişi Göndərmə (Tranzaksiyadan kənarda - uğursuzluq ödənişi geri qaytarmır)
    if (notificationContext) {
      const { booking, tour, paidTxAmount, paymentType: confirmedType } = notificationContext;
      const frontendUrl = (env.FRONTEND_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');

      try {
        if (confirmedType === 'DEPOSIT') {
          const balancePaymentUrl = `${frontendUrl}/pay/balance/${booking.id}?token=${booking.balanceToken}`;
          const remainingAfterDeposit = Math.max(0, Number((Number(booking.totalAmount) - paidTxAmount).toFixed(2)));
          await whatsappProvider.sendWhatsAppMessage({
            to: booking.contactNumber,
            templateName: 'deposit_confirmation',
            bodyText: `Hörmətli ${booking.passengerName}, ${tour.title} turu üçün ${paidTxAmount} AZN məbləğində depozit ödənişiniz qəbul edildi. Qalan ${remainingAfterDeposit} AZN məbləğin son ödəniş tarixi: ${booking.depositDueDate ? new Date(booking.depositDueDate).toLocaleDateString('az-AZ') : 'Turdan 5 gün əvvəl'}. Qalıq ödəniş linkiniz: ${balancePaymentUrl}`,
            bookingId: booking.id
          });
        } else {
          await whatsappProvider.sendBookingConfirmationTemplate({
            booking,
            tour,
            voucherUrl: `${frontendUrl}/voucher/${booking.id}`
          });
        }
      } catch (notifErr) {
        console.error('[Payment Notification Error]:', notifErr.message);
      }
    }

    return { status: processingStatus, idempotencyKey };
  }

  // 3. Test və Simulyasiya: Dərhal Uğurlu Ödənişi Təsdiqləmək (Yalnız qeyri-production mühitlərdə)
  async simulatePaymentSuccess({ bookingId, paymentType = 'FULL', amount }) {
    if (env.NODE_ENV === 'production') {
      throw ApiError.forbidden('Ödəniş simulyasiyası production mühitində qadağandır.');
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: { include: { company: true } } }
    });

    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');

    const txAmount =
      amount !== undefined
        ? Number(amount)
        : this.computeExpectedAmount(booking, paymentType);

    const idempotencyKey = `sim_${bookingId}_${paymentType}_${crypto.randomBytes(6).toString('hex')}`;
    return this.handleWebhook({
      provider: 'BIRBANK',
      idempotencyKey,
      payload: {
        bookingId,
        amount: txAmount,
        status: 'PAID',
        paymentType
      }
    });
  }
}

export const paymentOrchestrator = new PaymentOrchestrator();
export default paymentOrchestrator;
