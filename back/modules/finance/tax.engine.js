import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';

const escapeXml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

class TaxEngine {
  // 1. Azərbaycan DVX e-Qaimə XML Şablonunun Yaradılması (XML injection qorumalı)
  generateEQaimeXML(data) {
    const {
      docNumber,
      vendorVoen,
      vendorName,
      buyerVoen,
      buyerName,
      totalAmount,
      vatRate = 0,
      date = new Date()
    } = data;

    const safeTotal = Number(totalAmount || 0);
    const safeVatRate = Number(vatRate || 0);
    const vatAmount = (safeTotal * safeVatRate) / 100;
    const netAmount = safeTotal - vatAmount;
    const issueDate = (date instanceof Date ? date : new Date(date)).toISOString().split('T')[0];

    const resolvedVendorVoen = vendorVoen || process.env.PLATFORM_VOEN || 'Qeyd edilməyib';
    const resolvedVendorName = vendorName || process.env.PLATFORM_LEGAL_NAME || 'TOURSALES SaaS System';
    const resolvedBuyerVoen = buyerVoen || 'Qeyd edilməyib';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<eQaimeDocument xmlns="http://taxes.gov.az/eqaime/v1">
  <Header>
    <DocNumber>${escapeXml(docNumber)}</DocNumber>
    <IssueDate>${escapeXml(issueDate)}</IssueDate>
    <DocType>COMMERCIAL_INVOICE</DocType>
  </Header>
  <Supplier>
    <VOEN>${escapeXml(resolvedVendorVoen)}</VOEN>
    <Name>${escapeXml(resolvedVendorName)}</Name>
  </Supplier>
  <Customer>
    <VOEN>${escapeXml(resolvedBuyerVoen)}</VOEN>
    <Name>${escapeXml(buyerName)}</Name>
  </Customer>
  <FinancialDetails currency="AZN">
    <NetAmount>${netAmount.toFixed(2)}</NetAmount>
    <VATRate>${safeVatRate}%</VATRate>
    <VATAmount>${vatAmount.toFixed(2)}</VATAmount>
    <TotalAmount>${safeTotal.toFixed(2)}</TotalAmount>
  </FinancialDetails>
</eQaimeDocument>`;

    return { docNumber, xml, totalAmount: safeTotal, vatAmount };
  }

  // 2. Booking üzrə Avtomatik e-Qaimə generasiyası
  async generateInvoiceForBooking(bookingId, existingBooking = null) {
    const booking = existingBooking || await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { tour: true, company: true }
    });

    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');

    const docNumber = `EQ-${booking.id}-${Date.now().toString().slice(-4)}`;

    return this.generateEQaimeXML({
      docNumber,
      vendorVoen: booking.company?.voen || process.env.PLATFORM_VOEN || 'Qeyd edilməyib',
      vendorName: booking.company?.legalName || booking.company?.name || process.env.PLATFORM_LEGAL_NAME || 'TOURSALES SaaS System',
      buyerVoen: booking.passengerPassport || 'Qeyd edilməyib',
      buyerName: `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Müştəri',
      totalAmount: Number(booking.paidAmount || booking.totalAmount || 0),
      vatRate: 0 // Turizm xidmətləri üçün 0% ƏDV güzəşti
    });
  }
}

export const taxEngine = new TaxEngine();
export default taxEngine;
