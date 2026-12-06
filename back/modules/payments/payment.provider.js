import crypto from 'crypto';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';

const timingSafeHexEqual = (providedHex, expectedHex) => {
  if (typeof providedHex !== 'string' || typeof expectedHex !== 'string') return false;
  const cleanProvided = providedHex.trim().toLowerCase();
  const cleanExpected = expectedHex.trim().toLowerCase();
  if (cleanProvided.length !== cleanExpected.length) return false;
  if (!/^[0-9a-f]+$/.test(cleanProvided)) return false;

  const bufA = Buffer.from(cleanProvided, 'hex');
  const bufB = Buffer.from(cleanExpected, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const getLowercaseHeader = (headers = {}, headerNames = []) => {
  const normalized = {};
  for (const [k, v] of Object.entries(headers || {})) {
    normalized[k.toLowerCase()] = v;
  }
  for (const name of headerNames) {
    const val = normalized[name.toLowerCase()];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
};

export class PaymentProvider {
  constructor(name, signatureHeaders = ['x-webhook-signature']) {
    this.name = name;
    this.signatureHeaders = signatureHeaders;
  }

  getWebhookSecret() {
    const providerSpecific = process.env[`${this.name}_WEBHOOK_SECRET`];
    return (providerSpecific && providerSpecific.trim()) || (env.PAYMENT_WEBHOOK_SECRET && env.PAYMENT_WEBHOOK_SECRET.trim()) || '';
  }

  async createPayment(data) {
    throw new Error('createPayment metodu tətbiq olunmalıdır');
  }

  async getPaymentStatus(providerTransactionId) {
    throw new Error('getPaymentStatus metodu tətbiq olunmalıdır');
  }

  async refund(providerTransactionId, amount) {
    throw new Error('refund metodu tətbiq olunmalıdır');
  }

  verifyHmacSignature(headers, payload, rawBody = null, options = {}) {
    const secret = this.getWebhookSecret();
    const signatureHeader = getLowercaseHeader(headers, this.signatureHeaders);
    const isProduction = env.NODE_ENV === 'production';

    if (!secret) {
      if (isProduction) {
        throw ApiError.internal(`${this.name} webhook gizli açarı konfiqurasiya edilməyib.`);
      }
      console.warn(`[PaymentProvider Warning] ${this.name} webhook secret not set; skipping HMAC verification in ${env.NODE_ENV} mode.`);
      return true;
    }

    if (!signatureHeader) {
      if (isProduction) {
        throw ApiError.unauthorized(`${this.name} webhook imza başlığı əskikdir.`);
      }
      console.warn(`[PaymentProvider Warning] ${this.name} webhook signature header missing; bypassed in ${env.NODE_ENV} mode.`);
      return true;
    }

    const bodyBuffer = Buffer.isBuffer(rawBody)
      ? rawBody
      : Buffer.from(typeof rawBody === 'string' ? rawBody : JSON.stringify(payload || {}), 'utf8');

    // Stripe-style "t=timestamp,v1=hexDigest" support
    if (options.stripeFormat && signatureHeader.includes('v1=')) {
      const parts = signatureHeader.split(',').reduce((acc, part) => {
        const [k, v] = part.split('=');
        if (k && v) acc[k.trim()] = v.trim();
        return acc;
      }, {});

      if (!parts.t || !parts.v1) {
        throw ApiError.unauthorized(`${this.name} webhook imza formatı etibarsızdır.`);
      }

      const signedPayload = `${parts.t}.${bodyBuffer.toString('utf8')}`;
      const expectedHex = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');

      if (!timingSafeHexEqual(parts.v1, expectedHex)) {
        throw ApiError.unauthorized(`${this.name} webhook HMAC imzası etibarsızdır.`);
      }
      return true;
    }

    const providedHex = signatureHeader.startsWith('sha256=')
      ? signatureHeader.slice(7).trim()
      : signatureHeader.trim();

    const expectedHex = crypto.createHmac('sha256', secret).update(bodyBuffer).digest('hex');

    if (!timingSafeHexEqual(providedHex, expectedHex)) {
      throw ApiError.unauthorized(`${this.name} webhook HMAC imzası etibarsızdır.`);
    }

    return true;
  }

  verifyWebhook(headers, payload, rawBody = null) {
    return this.verifyHmacSignature(headers, payload, rawBody);
  }
}

export class StripeAdapter extends PaymentProvider {
  constructor() {
    super('STRIPE', ['stripe-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, currency = 'AZN' }) {
    const providerTransactionId = `STRIPE_${bookingId}_${Date.now()}`;
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://checkout.stripe.com/pay/${providerTransactionId}?amount=${amount}&currency=${currency}`,
      status: 'PENDING'
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `re_${Date.now()}` };
  }

  verifyWebhook(headers, payload, rawBody = null) {
    return this.verifyHmacSignature(headers, payload, rawBody, { stripeFormat: true });
  }
}

export class BirBankAdapter extends PaymentProvider {
  constructor() {
    super('BIRBANK', ['x-birbank-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, installmentMonths = 1 }) {
    const providerTransactionId = `BIRBANK_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `&installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://checkout.birbank.az/pay?token=${providerTransactionId}&amount=${amount}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `bb_ref_${Date.now()}` };
  }
}

export class KapitalAdapter extends PaymentProvider {
  constructor() {
    super('KAPITAL', ['x-kapital-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, installmentMonths = 1 }) {
    const providerTransactionId = `KAPITAL_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `?installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://e-commerce.kapitalbank.az/pay/${providerTransactionId}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `kb_ref_${Date.now()}` };
  }
}

export class EManatAdapter extends PaymentProvider {
  constructor() {
    super('EMANAT', ['x-emanat-checksum', 'x-webhook-signature']);
  }

  async createPayment({ bookingId }) {
    const providerTransactionId = `EMANAT_${bookingId}_${Date.now()}`;
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://emanat.az/pay?code=${bookingId}`,
      status: 'PENDING'
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `em_ref_${Date.now()}` };
  }
}

export class MilliONAdapter extends PaymentProvider {
  constructor() {
    super('MILLION', ['x-million-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId }) {
    const providerTransactionId = `MILLION_${bookingId}_${Date.now()}`;
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://million.az/pay?code=${bookingId}`,
      status: 'PENDING'
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `ml_ref_${Date.now()}` };
  }
}

export class TamKartAdapter extends PaymentProvider {
  constructor() {
    super('TAMKART', ['x-tamkart-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, installmentMonths = 1 }) {
    const providerTransactionId = `TAMKART_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `&installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://e-commerce.ibar.az/pay?token=${providerTransactionId}&amount=${amount}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `tk_ref_${Date.now()}` };
  }
}

export class BolkartAdapter extends PaymentProvider {
  constructor() {
    super('BOLKART', ['x-bolkart-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, installmentMonths = 1 }) {
    const providerTransactionId = `BOLKART_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `&installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://bolkart.az/gateway/pay?token=${providerTransactionId}&amount=${amount}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `bk_ref_${Date.now()}` };
  }
}

export class AlbaliAdapter extends PaymentProvider {
  constructor() {
    super('ALBALI', ['x-albali-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, installmentMonths = 1 }) {
    const providerTransactionId = `ALBALI_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `&installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://unibank.az/cards/gateway/pay?token=${providerTransactionId}&amount=${amount}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `ab_ref_${Date.now()}` };
  }
}

export class CardAdapter extends PaymentProvider {
  constructor() {
    super('CARD', ['x-card-signature', 'x-webhook-signature']);
  }

  async createPayment({ bookingId, amount, currency = 'AZN', installmentMonths = 1 }) {
    const providerTransactionId = `CARD_${bookingId}_${Date.now()}`;
    const installmentQuery = installmentMonths > 1 ? `&installments=${installmentMonths}` : '';
    return {
      provider: this.name,
      providerTransactionId,
      paymentUrl: `https://pay.toursales.az/card/${providerTransactionId}?amount=${amount}&currency=${currency}${installmentQuery}`,
      status: 'PENDING',
      installmentMonths
    };
  }

  async getPaymentStatus(providerTransactionId) {
    return { status: 'PAID', providerTransactionId };
  }

  async refund() {
    return { success: true, refundId: `card_ref_${Date.now()}` };
  }
}
