import { Prisma } from '@prisma/client';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import { ledgerService } from './ledger.service.js';
import { resolveCompanyPlan, getCommissionRateForTour } from '../subscriptions/plan.helper.js';

const SALES_TYPES = ['TICKET_SALE', 'TICKET_SALE_DEPOSIT', 'TICKET_SALE_BALANCE', 'HOTEL_SALE', 'CUSTOM_TOUR_SALE', 'WALLET_TOPUP'];

const generateDistinctLedgerId = async (prefix, modelName, usedIds = new Set()) => {
  let id = await generateUniqueId(prefix, modelName);
  while (usedIds.has(id)) {
    id = await generateUniqueId(prefix, modelName);
  }
  usedIds.add(id);
  return id;
};

class FinanceService {
  async getBalances(companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { availableBalance: true, pendingBalance: true, frozenBalance: true, frozenReason: true, deletedAt: true }
    });
    if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');
    return {
      availableBalance: Number(company.availableBalance || 0),
      pendingBalance: Number(company.pendingBalance || 0),
      frozenBalance: Number(company.frozenBalance || 0),
      frozenReason: company.frozenReason || null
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

      try {
        const accounts = await ledgerService.getOrCreateCompanyAccounts(companyId, tx);
        const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
        if (liabilityAccount) {
          const usedIds = new Set();
          const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);
          const entryId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const zero = new Prisma.Decimal('0.0000');
          await tx.ledgerEntry.create({
            data: {
              id: entryId,
              journalId,
              accountId: liabilityAccount.id,
              payoutId,
              entryType: 'DEBIT',
              debit: zero,
              credit: zero,
              currency: 'AZN',
              referenceType: 'PAYOUT_REQUEST',
              referenceId: payoutId,
              description: `Çıxarış sorğusu açıldı: ${requestedAmount.toFixed(2)} AZN (${cleanIban})`
            }
          });
        }
      } catch (ledgerErr) {
        console.warn('[Ledger] Payout request qeydi yazıla bilmədi:', ledgerErr?.message || ledgerErr);
      }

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
          description: { contains: payoutId, mode: 'insensitive' }
        }
      });

      if (relatedTx) {
        await tx.transaction.update({
          where: { id: relatedTx.id },
          data: { status: 'Cancelled' }
        });
      }

      try {
        const accounts = await ledgerService.getOrCreateCompanyAccounts(companyId, tx);
        const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
        if (liabilityAccount) {
          const usedIds = new Set();
          const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);
          const entryId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const zero = new Prisma.Decimal('0.0000');
          await tx.ledgerEntry.create({
            data: {
              id: entryId,
              journalId,
              accountId: liabilityAccount.id,
              payoutId,
              entryType: 'CREDIT',
              debit: zero,
              credit: zero,
              currency: 'AZN',
              referenceType: 'PAYOUT_CANCELLED',
              referenceId: payoutId,
              description: `Çıxarış sorğusu ləğv edildi: ${refundAmount.toFixed(2)} AZN`
            }
          });
        }
      } catch (ledgerErr) {
        console.warn('[Ledger] Payout cancel qeydi yazıla bilmədi:', ledgerErr?.message || ledgerErr);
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
        where: { description: { contains: payoutId, mode: 'insensitive' }, type: 'PAYOUT' }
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

      try {
        const accounts = await ledgerService.getOrCreateCompanyAccounts(payout.companyId, tx);
        const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
        const assetAccount = accounts.find((a) => a.type === 'ASSET');
        const payoutAmtDec = new Prisma.Decimal(Number(payout.amount || 0).toFixed(4));
        const zero = new Prisma.Decimal('0.0000');
        const usedIds = new Set();
        const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);

        if (mappedStatus === 'Completed' && liabilityAccount && assetAccount && payoutAmtDec.gt(zero)) {
          const debitId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const creditId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          await tx.ledgerEntry.create({
            data: {
              id: debitId,
              journalId,
              accountId: liabilityAccount.id,
              payoutId,
              entryType: 'DEBIT',
              debit: payoutAmtDec,
              credit: zero,
              currency: 'AZN',
              referenceType: 'PAYOUT_EXECUTION',
              referenceId: payoutId,
              description: `Vendor ödənişi icra edildi (Liability azaldı): ${payoutAmtDec.toFixed(2)} AZN`
            }
          });
          await tx.ledgerEntry.create({
            data: {
              id: creditId,
              journalId,
              accountId: assetAccount.id,
              payoutId,
              entryType: 'CREDIT',
              debit: zero,
              credit: payoutAmtDec,
              currency: 'AZN',
              referenceType: 'PAYOUT_EXECUTION',
              referenceId: payoutId,
              description: `Vendor bank hesabına köçürmə (Asset azaldı): ${payoutAmtDec.toFixed(2)} AZN`
            }
          });
        } else if (mappedStatus === 'Failed' && liabilityAccount) {
          const entryId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          await tx.ledgerEntry.create({
            data: {
              id: entryId,
              journalId,
              accountId: liabilityAccount.id,
              payoutId,
              entryType: 'CREDIT',
              debit: zero,
              credit: zero,
              currency: 'AZN',
              referenceType: 'PAYOUT_FAILED',
              referenceId: payoutId,
              description: `Çıxarış sorğusu rədd edildi: ${payoutAmtDec.toFixed(2)} AZN${reason ? ` (${String(reason).trim()})` : ''}`
            }
          });
        }
      } catch (ledgerErr) {
        console.warn('[Ledger] Payout process qeydi yazıla bilmədi:', ledgerErr?.message || ledgerErr);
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

  // Köhnə gözləmədə qalmış escrow vəsaitlərini tur bitməsini gözləmədən dərhal əsas balansa keçirir
  async releaseCompletedTourEscrow(companyId = null) {
    const companiesWithPending = await prisma.company.findMany({
      where: {
        deletedAt: null,
        pendingBalance: { gt: 0 },
        ...(companyId ? { id: companyId } : {})
      },
      select: { id: true, pendingBalance: true }
    });

    if (companiesWithPending.length === 0) {
      return { releasedCount: 0, totalReleased: 0 };
    }

    let releasedCount = 0;
    let totalReleased = 0;

    for (const target of companiesWithPending) {
      await prisma.$transaction(async (tx) => {
        const fresh = await tx.company.findUnique({
          where: { id: target.id },
          select: { id: true, pendingBalance: true, deletedAt: true }
        });
        if (!fresh || fresh.deletedAt) return;

        const releaseAmount = Number(Number(fresh.pendingBalance || 0).toFixed(4));
        if (releaseAmount <= 0) return;

        const updated = await tx.company.updateMany({
          where: {
            id: target.id,
            deletedAt: null,
            pendingBalance: { gte: releaseAmount }
          },
          data: {
            pendingBalance: { decrement: releaseAmount },
            availableBalance: { increment: releaseAmount }
          }
        });

        if (updated.count === 0) return;

        releasedCount++;
        totalReleased = Number((totalReleased + releaseAmount).toFixed(4));

        const accounts = await ledgerService.getOrCreateCompanyAccounts(target.id, tx);
        const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
        if (liabilityAccount) {
          const usedIds = new Set();
          const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);
          const entryId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const zero = new Prisma.Decimal('0.0000');
          await tx.ledgerEntry.create({
            data: {
              id: entryId,
              journalId,
              accountId: liabilityAccount.id,
              entryType: 'DEBIT',
              debit: zero,
              credit: zero,
              currency: 'AZN',
              referenceType: 'ESCROW_RELEASE',
              referenceId: `ESCROW_CLEAR:${target.id}:${Date.now()}`,
              description: `Gözləmədəki balans dərhal əsas balansa keçirildi: ${releaseAmount.toFixed(2)} AZN`
            }
          });
        }
      });
    }

    return {
      releasedCount,
      totalReleased: Number(totalReleased.toFixed(2))
    };
  }

  async getVendorOverview(companyId) {
    await this.releaseCompletedTourEscrow(companyId);

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        availableBalance: true,
        pendingBalance: true,
        frozenBalance: true,
        frozenReason: true,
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
    const pendingBalance = Number(Number(company.pendingBalance || 0).toFixed(2));
    const frozenBalance = Number(Number(company.frozenBalance || 0).toFixed(2));

    return {
      availableBalance: Number(company.availableBalance || 0),
      pendingBalance,
      frozenBalance,
      frozenReason: company.frozenReason || null,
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
        { description: { contains: search.trim(), mode: 'insensitive' } },
        { id: { contains: search.trim(), mode: 'insensitive' } },
        { booking: { passengerName: { contains: search.trim(), mode: 'insensitive' } } },
        { booking: { passengerSurname: { contains: search.trim(), mode: 'insensitive' } } }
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
      else if (t.type === 'TICKET_SALE_BALANCE') accountName = 'Qalıq Ödənişi';
      else if (t.type === 'HOTEL_SALE') accountName = 'Otel Otaq Satışı';
      else if (t.type === 'CUSTOM_TOUR_SALE') accountName = 'Fərdi Tur Tenderi';
      else if (t.type === 'WALLET_TOPUP') accountName = 'Balans Artımı (Top-up)';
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

  // Müştəri ödənişləri artıq dərhal əsas balansa düşdüyü üçün gözləmədə escrow qeydi saxlanılmır
  async getVendorEscrowDetails(companyId) {
    await this.releaseCompletedTourEscrow(companyId);
    return [];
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

  getPlatformBankDetails() {
    return {
      bankName: process.env.PLATFORM_BANK_NAME || 'Kapital Bank ASC',
      bankVoen: process.env.PLATFORM_BANK_VOEN || '9900003611',
      iban: process.env.PLATFORM_BANK_IBAN || process.env.PLATFORM_IBAN || 'AZ00AIIB00000000000000000000',
      swift: process.env.PLATFORM_BANK_SWIFT || 'AIIBAZ2X',
      recipientName: process.env.PLATFORM_LEGAL_NAME || 'TOURSALES MMC',
      recipientVoen: process.env.PLATFORM_VOEN || '1405987121',
      currency: 'AZN',
      supportNote:
        process.env.PLATFORM_BANK_NOTE ||
        'Köçürmə təyinatında faktura nömrəsini (INV-...) mütləq qeyd edin.'
    };
  }

  async topUpWallet(companyId, payload = {}) {
    const rawAmount = Number(payload?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 10 || rawAmount > 50000) {
      throw ApiError.badRequest('Balans artımı məbləği 10 AZN ilə 50,000 AZN arasında olmalıdır.');
    }
    const amount = Number(rawAmount.toFixed(2));

    const paymentMethod = String(payload?.paymentMethod || 'CARD').trim().toUpperCase();
    if (!['CARD', 'BANK_TRANSFER'].includes(paymentMethod)) {
      throw ApiError.badRequest('Keçərsiz ödəniş üsulu. Yalnız CARD və ya BANK_TRANSFER dəstəklənir.');
    }

    let cardLast4 = payload?.cardLast4 ? String(payload.cardLast4).replace(/\D/g, '') : null;
    if (paymentMethod === 'CARD') {
      if (payload?.cardNumber) {
        const digits = String(payload.cardNumber).replace(/\D/g, '');
        if (digits.length < 12 || digits.length > 19) {
          throw ApiError.badRequest('Kart nömrəsi düzgün formatda deyil.');
        }
        cardLast4 = digits.slice(-4);
      } else if (cardLast4 && cardLast4.length !== 4) {
        throw ApiError.badRequest('Kartın son 4 rəqəmi düzgün formatda deyil.');
      }
    }

    const paymentId = await generateUniqueId('SPY', 'subscriptionPayment');
    const invoiceNumber = `INV-${paymentId.replace('SPY-', '')}`;
    const txId = await generateUniqueId('TX', 'transaction');
    const now = new Date();
    const dueDate = paymentMethod === 'CARD' ? now : new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const proofUrl = payload?.proofUrl ? String(payload.proofUrl).trim() : null;
    const paymentReference = payload?.paymentReference
      ? String(payload.paymentReference).trim()
      : paymentMethod === 'CARD' && cardLast4
        ? `CARD-****${cardLast4}`
        : null;

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.findUnique({
        where: { id: companyId },
        select: { id: true, availableBalance: true, deletedAt: true }
      });
      if (!company || company.deletedAt) {
        throw ApiError.notFound('Şirkət tapılmadı.');
      }

      if (paymentMethod === 'CARD') {
        const updatedCompany = await tx.company.update({
          where: { id: companyId },
          data: {
            availableBalance: { increment: amount }
          },
          select: { availableBalance: true }
        });

        await tx.subscriptionPayment.create({
          data: {
            id: paymentId,
            companyId,
            type: 'WALLET_TOPUP',
            planId: null,
            amount,
            paymentMethod: 'CARD',
            billingCycle: 'MONTHLY',
            invoiceNumber,
            paymentReference,
            status: 'Paid',
            paymentDate: now,
            dueDate
          }
        });

        await tx.transaction.create({
          data: {
            id: txId,
            companyId,
            type: 'WALLET_TOPUP',
            amount,
            commission: 0,
            netAmount: amount,
            status: 'Completed',
            description: `Balans artımı - Onlayn Kart${cardLast4 ? ` *${cardLast4}` : ''} (${invoiceNumber}, ${paymentId})`
          }
        });

        const accounts = await ledgerService.getOrCreateCompanyAccounts(companyId, tx);
        const assetAccount = accounts.find((a) => a.type === 'ASSET');
        const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
        if (assetAccount && liabilityAccount) {
          const usedIds = new Set();
          const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);
          const debitId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const creditId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
          const amtDec = new Prisma.Decimal(amount.toFixed(4));
          const zero = new Prisma.Decimal('0.0000');

          await tx.ledgerEntry.create({
            data: {
              id: debitId,
              journalId,
              accountId: assetAccount.id,
              entryType: 'DEBIT',
              debit: amtDec,
              credit: zero,
              currency: 'AZN',
              referenceType: 'WALLET_TOPUP',
              referenceId: paymentId,
              description: `Vendor balans artımı kart ödənişi (Asset): ${amtDec.toFixed(2)} AZN (${invoiceNumber})`
            }
          });
          await tx.ledgerEntry.create({
            data: {
              id: creditId,
              journalId,
              accountId: liabilityAccount.id,
              entryType: 'CREDIT',
              debit: zero,
              credit: amtDec,
              currency: 'AZN',
              referenceType: 'WALLET_TOPUP',
              referenceId: paymentId,
              description: `Vendor əlçatan balans artırıldı (Liability): ${amtDec.toFixed(2)} AZN (${invoiceNumber})`
            }
          });
        }

        return {
          status: 'Paid',
          balanceCredited: true,
          availableBalance: Number(updatedCompany.availableBalance || 0)
        };
      }

      // BANK_TRANSFER -> Pending invoice
      await tx.subscriptionPayment.create({
        data: {
          id: paymentId,
          companyId,
          type: 'WALLET_TOPUP',
          planId: null,
          amount,
          paymentMethod: 'BANK_TRANSFER',
          billingCycle: 'MONTHLY',
          invoiceNumber,
          proofUrl,
          paymentReference,
          status: 'Pending',
          paymentDate: now,
          dueDate
        }
      });

      await tx.transaction.create({
        data: {
          id: txId,
          companyId,
          type: 'WALLET_TOPUP',
          amount,
          commission: 0,
          netAmount: 0,
          status: 'Pending',
          description: `Balans artımı sorğusu - Bank Köçürməsi (${invoiceNumber}, ${paymentId}) - Təsdiq gözlənilir`
        }
      });

      return {
        status: 'Pending',
        balanceCredited: false,
        availableBalance: Number(company.availableBalance || 0)
      };
    });

    return {
      success: true,
      paymentId,
      invoiceNumber,
      status: result.status,
      balanceCredited: result.balanceCredited,
      availableBalance: result.availableBalance,
      message: result.balanceCredited
        ? `Balansınıza ${amount.toFixed(2)} AZN uğurla əlavə edildi.`
        : `#${invoiceNumber} nömrəli balans artımı fakturası yaradıldı. Ödəniş təsdiqləndikdən sonra balansınız artırılacaq.`
    };
  }
}

export const financeService = new FinanceService();
export default financeService;
