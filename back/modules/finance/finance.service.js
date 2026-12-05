import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import { ledgerService } from './ledger.service.js';

const SALES_TYPES = ['TICKET_SALE', 'TICKET_SALE_DEPOSIT', 'HOTEL_SALE', 'CUSTOM_TOUR_SALE'];

class FinanceService {
  async getBalances(companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { availableBalance: true, pendingBalance: true, deletedAt: true }
    });
    if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');
    return {
      availableBalance: Number(company.availableBalance || 0),
      pendingBalance: Number(company.pendingBalance || 0)
    };
  }

  async getTransactions(filters = {}, companyId = null) {
    const { type, status, startDate, endDate } = filters;

    const where = {};
    if (companyId) {
      where.companyId = companyId;
    }
    if (type) {
      where.type = type;
    }
    if (status) {
      where.status = status;
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    return prisma.transaction.findMany({
      where,
      include: {
        company: { select: { name: true } },
        booking: { select: { id: true, passengerName: true, passengerSurname: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  // SuperAdmin Platforma Maliyyə Statistikası (GET /finance/stats)
  async getPlatformStats() {
    const [salesAgg, refundRows, completedPayoutsAgg, pendingPayoutsAgg, ledgerStatus] = await Promise.all([
      prisma.transaction.aggregate({
        where: { type: { in: SALES_TYPES }, status: 'Completed' },
        _sum: { amount: true, commission: true, netAmount: true }
      }),
      prisma.transaction.findMany({
        where: { type: 'REFUND', status: 'Completed' },
        select: { amount: true }
      }),
      prisma.payout.aggregate({
        where: { status: { in: ['Completed', 'COMPLETED'] } },
        _sum: { amount: true },
        _count: { id: true }
      }),
      prisma.payout.aggregate({
        where: { status: { in: ['Pending', 'PENDING'] } },
        _sum: { amount: true },
        _count: { id: true }
      }),
      ledgerService.checkLedgerBalance()
    ]);

    const grossSales = Number(salesAgg._sum.amount || 0);
    const totalRefunds = refundRows.reduce((sum, r) => sum + Math.abs(Number(r.amount || 0)), 0);
    const totalTurnover = Math.max(0, Number((grossSales - totalRefunds).toFixed(2)));
    const totalCommissions = Number(Number(salesAgg._sum.commission || 0).toFixed(2));
    const totalPayouts = Number(Number(completedPayoutsAgg._sum.amount || 0).toFixed(2));
    const pendingPayoutsCount = pendingPayoutsAgg._count.id || 0;
    const pendingPayoutsAmount = Number(Number(pendingPayoutsAgg._sum.amount || 0).toFixed(2));

    return {
      totalTurnover,
      grossSales: Number(grossSales.toFixed(2)),
      totalRefunds: Number(totalRefunds.toFixed(2)),
      totalCommissions,
      totalCommission: totalCommissions,
      totalPayouts,
      settledPayoutsCount: completedPayoutsAgg._count.id || 0,
      settledPayoutsAmount: totalPayouts,
      pendingPayoutsCount,
      pendingPayoutsAmount,
      isLedgerBalanced: ledgerStatus.isBalanced,
      totalLedgerDebit: ledgerStatus.totalDebit,
      totalLedgerCredit: ledgerStatus.totalCredit,
      currency: 'AZN'
    };
  }

  // Vendor payout sorğusu açır (Atomik balans yoxlaması və çıxılması $transaction daxilində)
  async requestPayout(companyId, amount, bankAccount) {
    const requestedAmount = Number(parseFloat(amount).toFixed(2));
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      throw ApiError.badRequest('Məbləğ 0-dan böyük rəqəm olmalıdır.');
    }
    if (requestedAmount < 20) {
      throw ApiError.badRequest('Minimum pul çıxarışı məbləği 20 AZN təşkil edir.');
    }

    const cleanIban = String(bankAccount || '').replace(/\s+/g, '').toUpperCase();
    if (!cleanIban || cleanIban.length < 15 || !cleanIban.startsWith('AZ')) {
      throw ApiError.badRequest('Düzgün Azərbaycan bank IBAN hesabı daxil edin (məs: AZ... 28 simvol).');
    }

    const payoutId = await generateUniqueId('P', 'payout');
    const txId = await generateUniqueId('TX', 'transaction');

    // Atomik olaraq balans şərtli yoxlanılır və azaldılır (double-spend race condition qoruması)
    return prisma.$transaction(async (tx) => {
      const updated = await tx.company.updateMany({
        where: {
          id: companyId,
          deletedAt: null,
          availableBalance: { gte: requestedAmount }
        },
        data: {
          availableBalance: { decrement: requestedAmount }
        }
      });

      if (updated.count === 0) {
        const company = await tx.company.findUnique({
          where: { id: companyId },
          select: { availableBalance: true, deletedAt: true }
        });
        if (!company || company.deletedAt) {
          throw ApiError.notFound('Şirkət tapılmadı.');
        }
        const availableBal = Number(company.availableBalance || 0);
        throw ApiError.badRequest(
          `Balansda kifayət qədər vəsait yoxdur. Mövcud balans: ${availableBal.toFixed(2)} AZN, Tələb olunan: ${requestedAmount.toFixed(2)} AZN`
        );
      }

      const payout = await tx.payout.create({
        data: {
          id: payoutId,
          companyId,
          amount: requestedAmount,
          bankAccount: cleanIban,
          status: 'Pending'
        }
      });

      await tx.transaction.create({
        data: {
          id: txId,
          companyId,
          type: 'PAYOUT',
          amount: requestedAmount,
          netAmount: -requestedAmount,
          status: 'Pending',
          description: `Bank hesabına çıxarış sorğusu: ${payoutId} (${cleanIban})`
        }
      });

      return payout;
    });
  }

  // Vendor tərəfindən 'Pending' statuslu çıxarış sorğusunun ləğv edilməsi (Atomik double-refund qoruması)
  async cancelPayout(companyId, payoutId) {
    return prisma.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { id: payoutId } });
      if (!payout || payout.companyId !== companyId) {
        throw ApiError.notFound('Çıxarış sorğusu tapılmadı.');
      }

      const transition = await tx.payout.updateMany({
        where: {
          id: payoutId,
          companyId,
          status: { in: ['Pending', 'PENDING', 'pending'] }
        },
        data: { status: 'Cancelled' }
      });

      if (transition.count === 0) {
        throw ApiError.badRequest(
          `Yalnız gözləmədə olan (Pending) sorğular ləğv edilə bilər. Cari status: ${payout.status}`
        );
      }

      const refundAmount = Number(payout.amount || 0);

      // Məbləği şirkətin mövcud balansına atomik qaytarırıq
      await tx.company.update({
        where: { id: companyId },
        data: {
          availableBalance: { increment: refundAmount }
        }
      });

      // Əlaqəli Transaction statusunu 'Cancelled' edirik
      const relatedTx = await tx.transaction.findFirst({
        where: {
          companyId,
          type: 'PAYOUT',
          description: { contains: payoutId }
        }
      });

      if (relatedTx) {
        await tx.transaction.update({
          where: { id: relatedTx.id },
          data: { status: 'Cancelled' }
        });
      }

      return {
        id: payoutId,
        status: 'CANCELLED',
        refundedAmount: refundAmount,
        message: 'Çıxarış sorğusu uğurla ləğv edildi və vəsait mövcud balansa qaytarıldı.'
      };
    });
  }

  // SuperAdmin payout sorğusunu təsdiqləyir və ya rədd edir (Atomik status guard)
  async processPayout(payoutId, status, reason = null) {
    const normalizedInput = String(status || '').trim();
    const mappedStatus =
      normalizedInput.toLowerCase() === 'completed' || normalizedInput.toLowerCase() === 'approved'
        ? 'Completed'
        : normalizedInput.toLowerCase() === 'failed' || normalizedInput.toLowerCase() === 'rejected'
        ? 'Failed'
        : null;

    if (!mappedStatus) {
      throw ApiError.badRequest("Status yalnız 'Completed' və ya 'Failed' ola bilər.");
    }

    return prisma.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { id: payoutId } });
      if (!payout) {
        throw ApiError.notFound('Çıxarış sorğusu tapılmadı.');
      }

      const transition = await tx.payout.updateMany({
        where: {
          id: payoutId,
          status: { in: ['Pending', 'PENDING', 'pending'] }
        },
        data: { status: mappedStatus }
      });

      if (transition.count === 0) {
        throw ApiError.badRequest('Bu sorğu artıq emal edilib.');
      }

      // Payout-a bağlı olan transaction-ı yeniləyirik
      const transaction = await tx.transaction.findFirst({
        where: { description: { contains: payoutId }, type: 'PAYOUT' }
      });

      if (transaction) {
        const updatedDesc =
          mappedStatus === 'Failed' && reason
            ? `${transaction.description || ''} | Rədd səbəbi: ${String(reason).trim()}`.trim()
            : transaction.description;
        await tx.transaction.update({
          where: { id: transaction.id },
          data: {
            status: mappedStatus,
            description: updatedDesc
          }
        });
      }

      // Əgər payout rədd edildisə/uğursuz oldusa (Failed), pulu şirkətin mövcud balansına qaytarırıq
      if (mappedStatus === 'Failed') {
        await tx.company.update({
          where: { id: payout.companyId },
          data: {
            availableBalance: { increment: Number(payout.amount || 0) }
          }
        });
      }

      const updatedPayout = await tx.payout.findUnique({
        where: { id: payoutId },
        include: { company: { select: { name: true } } }
      });

      return {
        ...updatedPayout,
        amount: Number(updatedPayout.amount || 0),
        companyName: updatedPayout.company?.name || null
      };
    });
  }

  async getAllPayouts(filters = {}) {
    const { status } = filters;
    const where = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    const payouts = await prisma.payout.findMany({
      where,
      include: { company: { select: { name: true } } },
      orderBy: { payoutDate: 'desc' }
    });

    return payouts.map((p) => ({
      id: p.id,
      companyId: p.companyId,
      companyName: p.company?.name || 'Bilinməyən Şirkət',
      company: p.company,
      amount: Number(p.amount || 0),
      currency: 'AZN',
      bankAccount: p.bankAccount,
      status: p.status.toUpperCase(),
      rawStatus: p.status,
      payoutDate: p.payoutDate,
      requestedAt: p.payoutDate.toISOString(),
      processedAt: p.status.toLowerCase() !== 'pending' ? p.payoutDate.toISOString() : null
    }));
  }

  async exportTransactionsToExcel(filters = {}, companyId = null) {
    const txs = await this.getTransactions(filters, companyId);

    const columns = [
      { header: 'Tranzaksiya ID', key: 'id', width: 16 },
      { header: 'Şirkət Adı', key: 'companyName', width: 24 },
      { header: 'Növü', key: 'type', width: 16 },
      { header: 'Məbləğ (AZN)', key: 'amount', width: 15 },
      { header: 'Komissiya (AZN)', key: 'commission', width: 16 },
      { header: 'Xalis Gəlir (AZN)', key: 'netAmount', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Rezervasiya / Müştəri', key: 'customer', width: 26 },
      { header: 'Tarix', key: 'createdAt', width: 20 },
      { header: 'Təsvir', key: 'description', width: 36 }
    ];

    const formattedData = txs.map((t) => ({
      id: t.id,
      companyName: t.company?.name || 'C-Vendor',
      type: t.type,
      amount: Number(t.amount || 0).toFixed(2),
      commission: Number(t.commission || 0).toFixed(2),
      netAmount: Number(t.netAmount || 0).toFixed(2),
      status: t.status,
      customer: t.booking ? `${t.booking.passengerName || ''} ${t.booking.passengerSurname || ''} (#${t.booking.id})`.trim() : '—',
      createdAt: t.createdAt ? t.createdAt.toISOString().replace('T', ' ').substring(0, 19) : '',
      description: t.description || ''
    }));

    return generateExcel(formattedData, columns, 'Maliyyə Tarixçəsi');
  }

  // --- VENDOR SPECIFIC FINANCE METHODS ---

  async getVendorOverview(companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        availableBalance: true,
        pendingBalance: true,
        iban: true,
        bankName: true,
        voen: true,
        bankCode: true,
        swiftBic: true,
        deletedAt: true
      }
    });

    if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');

    const [payoutsAgg, txSalesAgg, txRefundRows] = await Promise.all([
      prisma.payout.aggregate({
        where: { companyId, status: { in: ['Completed', 'COMPLETED'] } },
        _sum: { amount: true }
      }),
      prisma.transaction.aggregate({
        where: { companyId, type: { in: SALES_TYPES }, status: 'Completed' },
        _sum: { amount: true, commission: true, netAmount: true }
      }),
      prisma.transaction.findMany({
        where: { companyId, type: 'REFUND', status: 'Completed' },
        select: { amount: true }
      })
    ]);

    const totalWithdrawn = Number(payoutsAgg._sum.amount || 0);
    // Hər refund məbləğini Math.abs ilə toplayırıq ki, mənfi refund dəyərləri gəliri süni artırmasın
    const totalRefunds = txRefundRows.reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);

    const grossSales = Number(txSalesAgg._sum.amount || 0);
    const totalTurnover = Math.max(0, Number((grossSales - totalRefunds).toFixed(2)));
    const totalCommissions = Number(Number(txSalesAgg._sum.commission || 0).toFixed(2));
    const rawNetSales =
      txSalesAgg._sum.netAmount !== null && txSalesAgg._sum.netAmount !== undefined
        ? Number(txSalesAgg._sum.netAmount)
        : grossSales - totalCommissions;
    const netEarnings = Number((rawNetSales - totalRefunds).toFixed(2));

    const now = new Date();
    const upcomingBookings = await prisma.booking.findMany({
      where: {
        companyId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        deletedAt: null,
        tour: { endDate: { gte: now } }
      },
      select: { paidAmount: true, totalAmount: true }
    });
    const calculatedPending = upcomingBookings.reduce(
      (sum, b) => sum + Number(b.paidAmount || b.totalAmount || 0),
      0
    );
    const pendingBalance = Math.max(Number(company.pendingBalance || 0), calculatedPending);

    return {
      availableBalance: Number(company.availableBalance || 0),
      pendingBalance: Number(pendingBalance.toFixed(2)),
      totalWithdrawn: Number(totalWithdrawn.toFixed(2)),
      totalTurnover,
      totalCommissions,
      netEarnings,
      totalRefunds: Number(totalRefunds.toFixed(2)),
      iban: company.iban || '',
      bankName: company.bankName || '',
      voen: company.voen || '',
      bankCode: company.bankCode || '',
      swiftBic: company.swiftBic || '',
      currency: 'AZN'
    };
  }

  async getVendorTransactions(companyId, query = {}) {
    const { type, status, startDate, endDate, search } = query;
    const where = { companyId };

    if (type && type !== 'ALL') {
      where.type = type;
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }
    if (search && search.trim()) {
      where.OR = [
        { description: { contains: search.trim() } },
        { id: { contains: search.trim() } },
        { booking: { passengerName: { contains: search.trim() } } },
        { booking: { passengerSurname: { contains: search.trim() } } }
      ];
    }

    const txs = await prisma.transaction.findMany({
      where,
      include: {
        booking: {
          select: {
            id: true,
            passengerName: true,
            passengerSurname: true,
            contactNumber: true,
            passengerPassport: true,
            tour: { select: { id: true, title: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const inflowTypes = SALES_TYPES;
    const outflowTypes = ['PAYOUT', 'REFUND', 'SUBSCRIPTION', 'AD_PAYMENT', 'EXPENSE'];

    return txs.map((t) => {
      const amountNum = Math.abs(Number(t.amount || 0));
      const netAmountNum = Number(t.netAmount || t.amount || 0);

      let debit = 0;
      let credit = 0;

      if (inflowTypes.includes(t.type)) {
        credit = netAmountNum > 0 ? netAmountNum : amountNum;
        debit = 0;
      } else if (outflowTypes.includes(t.type)) {
        debit = amountNum;
        credit = 0;
      } else if (netAmountNum < 0) {
        debit = Math.abs(netAmountNum);
        credit = 0;
      } else {
        credit = netAmountNum;
        debit = 0;
      }

      let accountName = 'Maliyyə Əməliyyatı';
      if (t.type === 'TICKET_SALE') accountName = 'Tur Bilet Satışı';
      else if (t.type === 'TICKET_SALE_DEPOSIT') accountName = 'Tur Depozit Ödənişi';
      else if (t.type === 'HOTEL_SALE') accountName = 'Otel Otaq Satışı';
      else if (t.type === 'CUSTOM_TOUR_SALE') accountName = 'Fərdi Tur Tenderi';
      else if (t.type === 'PAYOUT') accountName = 'Bank Hesabına Çıxarış';
      else if (t.type === 'REFUND') accountName = 'Ləğv / Geri Qaytarılma';
      else if (t.type === 'SUBSCRIPTION') accountName = 'Abunəlik / Xidmət Haqqı';
      else if (t.type === 'AD_PAYMENT') accountName = 'Reklam Kampaniyası Ödənişi';

      return {
        id: t.id,
        companyId: t.companyId,
        transactionId: t.id,
        bookingId: t.bookingId || null,
        tourTitle: t.booking?.tour?.title || null,
        passengerName: t.booking ? `${t.booking.passengerName} ${t.booking.passengerSurname}` : null,
        passengerPhone: t.booking?.contactNumber || null,
        passengerPassport: t.booking?.passengerPassport || null,
        account: accountName,
        type: t.type,
        debit,
        credit,
        amount: amountNum,
        commission: Number(t.commission || 0),
        netAmount: netAmountNum,
        currency: 'AZN',
        status: t.status,
        description: t.description || `${accountName} (#${t.id.slice(0, 8)})`,
        createdAt: t.createdAt.toISOString()
      };
    });
  }

  async getVendorPayouts(companyId) {
    const payouts = await prisma.payout.findMany({
      where: { companyId },
      orderBy: { payoutDate: 'desc' }
    });

    return payouts.map((p) => ({
      id: p.id,
      companyId: p.companyId,
      amount: Number(p.amount || 0),
      currency: 'AZN',
      bankAccount: p.bankAccount,
      status: p.status.toUpperCase(),
      requestedAt: p.payoutDate.toISOString(),
      processedAt: p.status.toLowerCase() !== 'pending' ? p.payoutDate.toISOString() : null
    }));
  }

  // Escrow (Gözləmədəki Balans) tərkibinin detalları
  async getVendorEscrowDetails(companyId) {
    const now = new Date();
    const upcomingBookings = await prisma.booking.findMany({
      where: {
        companyId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        deletedAt: null,
        tour: { endDate: { gte: now } }
      },
      include: {
        tour: {
          select: { id: true, title: true, startDate: true, endDate: true }
        }
      },
      orderBy: { tour: { startDate: 'asc' } }
    });

    return upcomingBookings.map((b) => {
      const endDate = b.tour?.endDate ? new Date(b.tour.endDate) : new Date();
      const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

      return {
        bookingId: b.id,
        tourTitle: b.tour?.title || 'Fərdi / Paket Tur',
        tourStartDate: b.tour?.startDate || null,
        tourEndDate: b.tour?.endDate || null,
        passengerName: `${b.passengerName} ${b.passengerSurname}`,
        amount: Number(b.paidAmount || b.totalAmount || 0),
        daysLeft,
        releaseDate: endDate.toISOString().split('T')[0],
        status: 'GÖZLƏMƏDƏ (ESCROW)'
      };
    });
  }

  // Şirkətin bank rekvizitlərini yeniləmə
  async updateBankDetails(companyId, data) {
    const { iban, bankName, voen, swiftBic, bankCode, bankVoen } = data;

    const updateData = {};
    if (iban !== undefined) {
      const clean = String(iban || '').replace(/\s+/g, '').toUpperCase();
      if (clean && (!clean.startsWith('AZ') || clean.length < 15)) {
        throw ApiError.badRequest('Düzgün Azərbaycan IBAN formatı daxil edin.');
      }
      updateData.iban = clean;
    }
    if (bankName !== undefined) updateData.bankName = String(bankName).trim();
    if (voen !== undefined) updateData.voen = String(voen).trim();
    if (swiftBic !== undefined) updateData.swiftBic = String(swiftBic).trim();
    if (bankCode !== undefined) updateData.bankCode = String(bankCode).trim();
    if (bankVoen !== undefined) updateData.bankVoen = String(bankVoen).trim();

    return prisma.company.update({
      where: { id: companyId },
      data: updateData,
      select: {
        id: true,
        name: true,
        iban: true,
        bankName: true,
        voen: true,
        swiftBic: true,
        bankCode: true
      }
    });
  }
}

export const financeService = new FinanceService();
export default financeService;
