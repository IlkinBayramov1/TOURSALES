import { Prisma } from '@prisma/client';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';

const REQUIRED_ACCOUNT_DEFINITIONS = [
  { type: 'ASSET', name: 'Customer Receivable / Clearing' },
  { type: 'REVENUE', name: 'Platform Commission Revenue' },
  { type: 'LIABILITY', name: 'Vendor Payable Account' }
];

const toDecimal4 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw ApiError.badRequest('Keçərsiz maliyyə məbləği.');
  }
  return new Prisma.Decimal(num.toFixed(4));
};

const generateDistinctId = async (prefix, modelName, usedIds = new Set()) => {
  let id = await generateUniqueId(prefix, modelName);
  while (usedIds.has(id)) {
    id = await generateUniqueId(prefix, modelName);
  }
  usedIds.add(id);
  return id;
};

class LedgerService {
  // Şirkət üçün 3 ayrı standart maliyyə hesabının yaradılması (ASSET, REVENUE, LIABILITY)
  async getOrCreateCompanyAccounts(companyId, tx = prisma) {
    const existingAccounts = await tx.ledgerAccount.findMany({
      where: { companyId }
    });

    const accountsByType = new Map(existingAccounts.map((acc) => [acc.type, acc]));
    const usedIds = new Set(existingAccounts.map((acc) => acc.id));

    for (const def of REQUIRED_ACCOUNT_DEFINITIONS) {
      if (!accountsByType.has(def.type)) {
        const accountId = await generateDistinctId('LA', 'ledgerAccount', usedIds);
        const created = await tx.ledgerAccount.create({
          data: {
            id: accountId,
            companyId,
            type: def.type,
            name: def.name,
            currency: 'AZN'
          }
        });
        accountsByType.set(def.type, created);
        existingAccounts.push(created);
      }
    }

    return existingAccounts;
  }

  // Atomik İkiqat Yazılış (Double-Entry Posting) with Decimal(19, 4) Precision
  async recordBookingSale({ bookingId, companyId, totalAmount, commissionAmount, netAmount, description }, tx = prisma) {
    const usedEntryIds = new Set();
    const journalId = await generateDistinctId('JRN', 'ledgerEntry', usedEntryIds);

    const totalDec = toDecimal4(totalAmount);
    const commDec = toDecimal4(commissionAmount);
    let netDec = toDecimal4(netAmount);

    // Integer-cent / 4-decimal tolerance check (prevents IEEE-754 float mismatch false 400s)
    const diff = totalDec.sub(commDec.add(netDec)).abs();
    if (diff.gt(new Prisma.Decimal('0.0100'))) {
      throw ApiError.badRequest('Ledger balans uyğunsuzluğu: Toplam Debit Kreditə bərabər deyil.');
    }
    if (!diff.isZero()) {
      netDec = toDecimal4(totalDec.sub(commDec).toString());
    }

    const companyAccounts = await this.getOrCreateCompanyAccounts(companyId, tx);
    const assetAccount = companyAccounts.find((a) => a.type === 'ASSET');
    const revenueAccount = companyAccounts.find((a) => a.type === 'REVENUE');
    const liabilityAccount = companyAccounts.find((a) => a.type === 'LIABILITY');

    const zero = new Prisma.Decimal('0.0000');

    // 1. ASSET: Customer Receivable / Clearing (DEBIT +TotalAmount)
    const entry1Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
    await tx.ledgerEntry.create({
      data: {
        id: entry1Id,
        journalId,
        accountId: assetAccount.id,
        bookingId,
        entryType: 'DEBIT',
        debit: totalDec,
        credit: zero,
        currency: 'AZN',
        referenceType: 'BOOKING_SALE',
        referenceId: bookingId,
        description: description || `Bilet satışı: Total ${totalDec.toFixed(2)} AZN`
      }
    });

    // 2. REVENUE: Platform Commission Revenue (CREDIT +CommissionAmount)
    const entry2Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
    await tx.ledgerEntry.create({
      data: {
        id: entry2Id,
        journalId,
        accountId: revenueAccount.id,
        bookingId,
        entryType: 'CREDIT',
        debit: zero,
        credit: commDec,
        currency: 'AZN',
        referenceType: 'PLATFORM_COMMISSION',
        referenceId: bookingId,
        description: `Platforma komissiyası: ${commDec.toFixed(2)} AZN`
      }
    });

    // 3. LIABILITY: Vendor Payable Account (CREDIT +NetAmount)
    const entry3Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
    await tx.ledgerEntry.create({
      data: {
        id: entry3Id,
        journalId,
        accountId: liabilityAccount.id,
        bookingId,
        entryType: 'CREDIT',
        debit: zero,
        credit: netDec,
        currency: 'AZN',
        referenceType: 'VENDOR_PAYABLE',
        referenceId: bookingId,
        description: `Vendor xalis gəliri: ${netDec.toFixed(2)} AZN`
      }
    });

    return { journalId, status: 'POSTED' };
  }

  // Reversal Posting for Refunds or Adjustments (Strictly Immutable Ledger)
  async recordReversalEntry(
    { originalJournalId = null, bookingId, companyId, refundAmount, refundNet, refundCommission, reason },
    tx = prisma
  ) {
    const usedEntryIds = new Set();
    const journalId = await generateDistinctId('JRN', 'ledgerEntry', usedEntryIds);

    const totalRefund = Math.abs(Number(refundAmount || 0));
    const hasSplit = refundNet !== undefined && refundNet !== null;
    const netVal = hasSplit ? Math.abs(Number(refundNet)) : totalRefund;
    const commVal = hasSplit
      ? (refundCommission !== undefined && refundCommission !== null
          ? Math.abs(Number(refundCommission))
          : Math.max(0, totalRefund - netVal))
      : 0;

    const totalDec = toDecimal4(totalRefund);
    const commDec = toDecimal4(commVal);
    let netDec = toDecimal4(netVal);

    const diff = totalDec.sub(commDec.add(netDec)).abs();
    if (diff.gt(new Prisma.Decimal('0.0100'))) {
      throw ApiError.badRequest('Ledger geri qaytarılma balans uyğunsuzluğu: Debet Kreditə bərabər deyil.');
    }
    if (!diff.isZero()) {
      netDec = toDecimal4(totalDec.sub(commDec).toString());
    }

    const zero = new Prisma.Decimal('0.0000');

    const companyAccounts = await this.getOrCreateCompanyAccounts(companyId, tx);
    const assetAccount = companyAccounts.find((a) => a.type === 'ASSET');
    const revenueAccount = companyAccounts.find((a) => a.type === 'REVENUE');
    const liabilityAccount = companyAccounts.find((a) => a.type === 'LIABILITY');
    const refId = originalJournalId || bookingId || null;

    // 1. LIABILITY: Debit Vendor Payable Liability (reduce payable by net)
    if (netDec.gt(zero)) {
      const entry1Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
      await tx.ledgerEntry.create({
        data: {
          id: entry1Id,
          journalId,
          accountId: liabilityAccount.id,
          bookingId,
          entryType: 'DEBIT',
          debit: netDec,
          credit: zero,
          currency: 'AZN',
          referenceType: 'REFUND_REVERSAL',
          referenceId: refId,
          description: reason || `Geri qaytarılma (Vendor xalis): ${netDec.toFixed(2)} AZN`
        }
      });
    }

    // 2. REVENUE: Debit Platform Commission Revenue (reverse commission if split provided)
    if (commDec.gt(zero)) {
      const entry2Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
      await tx.ledgerEntry.create({
        data: {
          id: entry2Id,
          journalId,
          accountId: revenueAccount.id,
          bookingId,
          entryType: 'DEBIT',
          debit: commDec,
          credit: zero,
          currency: 'AZN',
          referenceType: 'COMMISSION_REVERSAL',
          referenceId: refId,
          description: reason || `Komissiya geri qaytarılması: ${commDec.toFixed(2)} AZN`
        }
      });
    }

    // 3. ASSET: Credit Customer Receivable / Clearing (cash outflow = total refund)
    if (totalDec.gt(zero)) {
      const entry3Id = await generateDistinctId('LE', 'ledgerEntry', usedEntryIds);
      await tx.ledgerEntry.create({
        data: {
          id: entry3Id,
          journalId,
          accountId: assetAccount.id,
          bookingId,
          entryType: 'CREDIT',
          debit: zero,
          credit: totalDec,
          currency: 'AZN',
          referenceType: 'REFUND_EXECUTION',
          referenceId: refId,
          description: `Müştəriyə qaytarılan məbləğ: ${totalDec.toFixed(2)} AZN`
        }
      });
    }

    return { journalId, status: 'REVERSED' };
  }

  // Ledger üzrə maliyyə audit tarixçəsi
  async getAuditEntries(companyId = null) {
    const where = {};
    if (companyId) {
      where.account = { companyId };
    }

    return prisma.ledgerEntry.findMany({
      where,
      include: {
        account: {
          select: { name: true, type: true, companyId: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  // Admin Paneli üçün filter və səhifələməli Ledger siyahısı
  async getLedgerEntries(filters = {}) {
    const { companyId, accountType, referenceType, startDate, endDate, search } = filters;
    const page = Math.max(1, parseInt(filters.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(filters.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const where = {};
    if (companyId || accountType) {
      where.account = {};
      if (companyId) where.account.companyId = companyId;
      if (accountType) where.account.type = accountType;
    }
    if (referenceType) {
      where.referenceType = referenceType;
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { id: { contains: q, mode: 'insensitive' } },
        { journalId: { contains: q, mode: 'insensitive' } },
        { bookingId: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } }
      ];
    }

    const [entries, total] = await Promise.all([
      prisma.ledgerEntry.findMany({
        where,
        include: {
          account: {
            select: {
              id: true,
              name: true,
              type: true,
              companyId: true,
              company: { select: { name: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.ledgerEntry.count({ where })
    ]);

    const items = entries.map((e) => ({
      id: e.id,
      journalId: e.journalId,
      accountId: e.accountId,
      account: e.account?.name || e.referenceType || 'LEDGER',
      accountType: e.account?.type || null,
      companyId: e.account?.companyId || null,
      companyName: e.account?.company?.name || null,
      bookingId: e.bookingId || null,
      payoutId: e.payoutId || null,
      entryType: e.entryType,
      debit: Number(e.debit || 0),
      credit: Number(e.credit || 0),
      currency: e.currency || 'AZN',
      referenceType: e.referenceType || null,
      referenceId: e.referenceId || null,
      description: e.description || '',
      createdAt: e.createdAt.toISOString()
    }));

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  async checkLedgerBalance() {
    const agg = await prisma.ledgerEntry.aggregate({
      _sum: { debit: true, credit: true }
    });
    const totalDebit = Number(agg._sum.debit || 0);
    const totalCredit = Number(agg._sum.credit || 0);
    return {
      totalDebit,
      totalCredit,
      isBalanced: Math.abs(totalDebit - totalCredit) <= 0.01
    };
  }
}

export const ledgerService = new LedgerService();
export default ledgerService;
