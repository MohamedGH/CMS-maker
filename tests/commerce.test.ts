import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';

import {
  computeServerOrderQuote,
  createCommerceRouter,
  isValidOrderTransition,
  signOrderQuote,
  verifyStripeWebhookSignature,
} from '../src/lib/commerceService';
import {
  isPrivateOrLoopbackIp,
  isSafeOutboundWebhookUrl,
} from '../src/lib/contactService';
import type { PublicProduct, ShopModule } from '../src/types';

const sampleCatalog: PublicProduct[] = [
  {
    id: 'prod_1',
    siteId: 'main',
    ownerUid: 'owner_1',
    name: 'Côte de Bœuf Maturée',
    sku: 'COTE-01',
    category: 'Bœuf',
    description: 'Pièce maturée sur os',
    price: 42.5,
    availability: 'in_stock',
    publicStock: 8,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: true,
    variants: [
      { id: 'v_1kg', label: '1 kg', skuSuffix: '1KG', priceDelta: 0, stock: 5 },
      { id: 'v_15kg', label: '1.5 kg', skuSuffix: '15KG', priceDelta: 18.5, stock: 3 },
      { id: 'v_zero', label: '2 kg', skuSuffix: '2KG', priceDelta: 35, stock: 0 },
    ],
  },
  {
    id: 'prod_out',
    siteId: 'main',
    ownerUid: 'owner_1',
    name: 'Ris de veau',
    sku: 'RIS-01',
    category: 'Veau',
    description: 'Sur réservation',
    price: 34,
    availability: 'out_of_stock',
    publicStock: 0,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: false,
  },
];

const promoModule: ShopModule = {
  id: 'promotions',
  siteId: 'main',
  key: 'promotions',
  ownerUid: 'owner_1',
  name: 'Promotions & Coupons',
  category: 'ventes',
  description: 'Coupons boutique',
  enabled: true,
  promoCode: 'BIENVENUE10',
  promoDiscountPct: 10,
  coupons: [
    { id: 'c1', code: 'VIP20', discountPct: 20, minSubtotal: 80, active: true },
    { id: 'c2', code: 'EXPIRE50', discountPct: 50, minSubtotal: 0, active: false },
  ],
};

describe('1. Authoritative Server Order Quote & Anti-Tampering', () => {
  it('computes authoritative prices with variant deltas instead of trusting client prices', () => {
    const quote = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [
        { productId: 'prod_1', variantId: 'v_15kg', quantity: 2 },
      ],
      promoCode: 'vip20',
      catalog: sampleCatalog,
      promotionsModule: promoModule,
      onlineOrderingEnabled: true,
    });

    assert.equal(quote.ok, true);
    assert.equal(quote.items.length, 1);
    assert.equal(quote.items[0].unitPrice, 61);
    assert.equal(quote.subtotal, 122);
    assert.equal(quote.promoCodeApplied, 'VIP20');
    assert.equal(quote.discountAmount, 24.4);
    assert.equal(quote.total, 97.6);
    assert.ok(quote.signature && quote.signature.length === 64);

    const { signature, ...withoutSig } = quote;
    assert.equal(signOrderQuote(withoutSig), signature);
  });

  it('rejects coupon below minSubtotal and ignores inactive coupons', () => {
    const lowSub = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [{ productId: 'prod_1', variantId: 'v_1kg', quantity: 1 }],
      promoCode: 'VIP20',
      catalog: sampleCatalog,
      promotionsModule: promoModule,
    });
    assert.equal(lowSub.ok, true);
    assert.equal(lowSub.promoCodeApplied, '');
    assert.equal(lowSub.discountAmount, 0);

    const inactive = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [{ productId: 'prod_1', variantId: 'v_1kg', quantity: 1 }],
      promoCode: 'EXPIRE50',
      catalog: sampleCatalog,
      promotionsModule: promoModule,
    });
    assert.equal(inactive.ok, true);
    assert.equal(inactive.promoCodeApplied, '');
  });

  it('prevents overselling, out-of-stock orders, and disabled ordering', () => {
    const outRes = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [{ productId: 'prod_out', quantity: 1 }],
      catalog: sampleCatalog,
    });
    assert.equal(outRes.ok, false);

    const oversellVar = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [{ productId: 'prod_1', variantId: 'v_15kg', quantity: 4 }],
      catalog: sampleCatalog,
    });
    assert.equal(oversellVar.ok, false);

    const disabled = computeServerOrderQuote({
      siteId: 'main',
      requestedItems: [{ productId: 'prod_1', quantity: 1 }],
      catalog: sampleCatalog,
      onlineOrderingEnabled: false,
    });
    assert.equal(disabled.ok, false);
  });
});

describe('2. Order State Transitions & Stripe Webhook Signatures', () => {
  it('allows only valid order status state machine transitions', () => {
    assert.equal(isValidOrderTransition('pending', 'confirmed'), true);
    assert.equal(isValidOrderTransition('pending', 'cancelled'), true);
    assert.equal(isValidOrderTransition('pending', 'shipped'), false);
    assert.equal(isValidOrderTransition('confirmed', 'shipped'), true);
    assert.equal(isValidOrderTransition('confirmed', 'cancelled'), true);
    assert.equal(isValidOrderTransition('shipped', 'cancelled'), false);
    assert.equal(isValidOrderTransition('cancelled', 'confirmed'), false);
  });

  it('verifies valid Stripe HMAC-SHA256 webhook signatures and rejects forged or stale payloads', () => {
    const secret = 'whsec_test_secret_123';
    const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
    const nowSec = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${nowSec}.${payload}`)
      .digest('hex');

    assert.equal(
      verifyStripeWebhookSignature({
        rawBody: payload,
        signatureHeader: `t=${nowSec},v1=${sig}`,
        webhookSecret: secret,
      }),
      true,
    );

    assert.equal(
      verifyStripeWebhookSignature({
        rawBody: payload,
        signatureHeader: `t=${nowSec},v1=${'0'.repeat(64)}`,
        webhookSecret: secret,
      }),
      false,
    );

    const oldSec = nowSec - 1000;
    const oldSig = crypto
      .createHmac('sha256', secret)
      .update(`${oldSec}.${payload}`)
      .digest('hex');
    assert.equal(
      verifyStripeWebhookSignature({
        rawBody: payload,
        signatureHeader: `t=${oldSec},v1=${oldSig}`,
        webhookSecret: secret,
      }),
      false,
    );
  });
});

describe('3. SSRF Guards & Checkout Session Honest Fallback', () => {
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const app = express();
  app.use('/api/checkout', createCommerceRouter());
  const server = http.createServer(app);
  let baseUrl = '';

  after(async () => {
    if (prevStripeKey !== undefined) {
      process.env.STRIPE_SECRET_KEY = prevStripeKey;
    } else {
      delete process.env.STRIPE_SECRET_KEY;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('blocks private, loopback, and metadata IP addresses against SSRF', async () => {
    assert.equal(isPrivateOrLoopbackIp('127.0.0.1'), true);
    assert.equal(isPrivateOrLoopbackIp('10.0.0.5'), true);
    assert.equal(isPrivateOrLoopbackIp('172.16.0.1'), true);
    assert.equal(isPrivateOrLoopbackIp('192.168.1.10'), true);
    assert.equal(isPrivateOrLoopbackIp('169.254.169.254'), true);
    assert.equal(isPrivateOrLoopbackIp('::1'), true);
    assert.equal(isPrivateOrLoopbackIp('93.184.216.34'), false);

    assert.equal(await isSafeOutboundWebhookUrl('http://example.com/hook'), false);
    assert.equal(await isSafeOutboundWebhookUrl('https://localhost/hook'), false);
    assert.equal(await isSafeOutboundWebhookUrl('https://127.0.0.1/hook'), false);
    assert.equal(await isSafeOutboundWebhookUrl('https://metadata.google.internal/'), false);
  });

  it('never simulates Stripe payment success on /api/checkout/create-session when unconfigured or invalid', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }

    const emptyRes = await fetch(`${baseUrl}/api/checkout/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId: 'main', items: [] }),
    });
    assert.ok(emptyRes.status === 400 || emptyRes.status === 502);

    const sessionRes = await fetch(`${baseUrl}/api/checkout/create-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId: 'main', items: [] }),
    });
    const sessionJson = (await sessionRes.json()) as Record<string, unknown>;
    assert.notEqual(sessionRes.status, 200);
    assert.equal(sessionJson.ok, false);
  });
});
