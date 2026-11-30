import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, Router } from 'express';
import type {
  CheckoutSessionResult,
  OrderItem,
  OrderQuoteItemInput,
  OrderQuoteResult,
  OrderStatus,
  ProductVariant,
  PublicProduct,
  ShopModule,
} from '../types.ts';
import {
  fetchModulesForSite,
  fetchPublicProductsForSite,
} from './firestorePublicRest.ts';

const ORDER_SIGNING_SECRET =
  process.env.ORDER_SIGNING_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

const VALID_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};

export function isValidOrderTransition(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
): boolean {
  return VALID_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false;
}

export function signOrderQuote(quote: Omit<OrderQuoteResult, 'signature'>): string {
  const canonical = JSON.stringify({
    siteId: quote.siteId,
    subtotal: quote.subtotal,
    discountAmount: quote.discountAmount,
    total: quote.total,
    promoCodeApplied: quote.promoCodeApplied,
    items: quote.items.map((it) => ({
      productId: it.productId,
      variantId: it.variantId || '',
      quantity: it.quantity,
      unitPrice: it.unitPrice,
    })),
  });
  return crypto
    .createHmac('sha256', ORDER_SIGNING_SECRET)
    .update(canonical)
    .digest('hex');
}

export function computeServerOrderQuote(params: {
  siteId: string;
  requestedItems: OrderQuoteItemInput[];
  promoCode?: string;
  catalog: Array<
    Pick<
      PublicProduct,
      'id' | 'name' | 'sku' | 'category' | 'price' | 'active' | 'availability' | 'publicStock' | 'variants'
    >
  >;
  promotionsModule?: ShopModule;
  onlineOrderingEnabled?: boolean;
}): OrderQuoteResult {
  const {
    siteId,
    requestedItems,
    promoCode,
    catalog,
    promotionsModule,
    onlineOrderingEnabled = true,
  } = params;

  if (!onlineOrderingEnabled) {
    return {
      ok: false,
      siteId,
      items: [],
      subtotal: 0,
      discountAmount: 0,
      total: 0,
      promoCodeApplied: '',
      currency: 'EUR',
      error: 'La commande en ligne est désactivée pour cette boutique.',
    };
  }

  if (!Array.isArray(requestedItems) || requestedItems.length === 0 || requestedItems.length > 20) {
    return {
      ok: false,
      siteId,
      items: [],
      subtotal: 0,
      discountAmount: 0,
      total: 0,
      promoCodeApplied: '',
      currency: 'EUR',
      error: 'Panier invalide ou vide.',
    };
  }

  const catalogById = new Map(catalog.map((p) => [p.id, p]));
  const computedItems: OrderItem[] = [];
  let subtotal = 0;

  for (const line of requestedItems) {
    if (!line || typeof line.productId !== 'string') {
      return {
        ok: false,
        siteId,
        items: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        promoCodeApplied: '',
        currency: 'EUR',
        error: 'Article manquant dans la demande.',
      };
    }

    const qty = Math.round(Number(line.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 100) {
      return {
        ok: false,
        siteId,
        items: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        promoCodeApplied: '',
        currency: 'EUR',
        error: 'Quantité invalide.',
      };
    }

    const product = catalogById.get(line.productId);
    if (!product || !product.active) {
      return {
        ok: false,
        siteId,
        items: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        promoCodeApplied: '',
        currency: 'EUR',
        error: `Article indisponible (${line.productId}).`,
      };
    }

    if (product.availability === 'out_of_stock') {
      return {
        ok: false,
        siteId,
        items: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        promoCodeApplied: '',
        currency: 'EUR',
        error: `Rupture de stock pour « ${product.name} ».`,
      };
    }

    let unitPrice = Math.max(0, Number(product.price) || 0);
    let sku = product.sku;
    let variantId: string | undefined;
    let variantLabel: string | undefined;
    let availableStock =
      typeof product.publicStock === 'number' ? product.publicStock : null;

    if (line.variantId && Array.isArray(product.variants)) {
      const variant: ProductVariant | undefined = product.variants.find(
        (v) => v.id === line.variantId,
      );
      if (!variant) {
        return {
          ok: false,
          siteId,
          items: [],
          subtotal: 0,
          discountAmount: 0,
          total: 0,
          promoCodeApplied: '',
          currency: 'EUR',
          error: `Variante introuvable pour « ${product.name} ».`,
        };
      }
      unitPrice = Math.max(0, Number((unitPrice + variant.priceDelta).toFixed(2)));
      sku = `${product.sku}-${variant.skuSuffix}`.slice(0, 40);
      variantId = variant.id;
      variantLabel = variant.label;
      if (typeof product.publicStock === 'number') {
        availableStock = variant.stock;
      } else if (variant.stock <= 0) {
        availableStock = 0;
      }
    }

    if (availableStock !== null && qty > availableStock) {
      return {
        ok: false,
        siteId,
        items: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        promoCodeApplied: '',
        currency: 'EUR',
        error: `Stock insuffisant pour « ${product.name} » (${availableStock} restant${availableStock > 1 ? 's' : ''}).`,
      };
    }

    const lineTotal = unitPrice * qty;
    subtotal = Number((subtotal + lineTotal).toFixed(2));
    computedItems.push({
      productId: product.id,
      productName: product.name,
      sku,
      category: product.category,
      ...(variantId ? { variantId, variantLabel } : {}),
      quantity: qty,
      unitPrice,
    });
  }

  let promoCodeApplied = '';
  let discountPct = 0;
  const normalizedCode = (promoCode || '').trim().toUpperCase();

  if (normalizedCode && promotionsModule?.enabled) {
    const activeCoupons = (promotionsModule.coupons || []).filter((c) => c.active);
    const matchedCoupon = activeCoupons.find(
      (c) => c.code.trim().toUpperCase() === normalizedCode,
    );
    if (matchedCoupon) {
      const minSub = matchedCoupon.minSubtotal ?? 0;
      if (subtotal >= minSub) {
        promoCodeApplied = matchedCoupon.code.trim().toUpperCase();
        discountPct = Math.min(90, Math.max(0, matchedCoupon.discountPct));
      }
    } else if (
      promotionsModule.promoCode &&
      promotionsModule.promoCode.trim().toUpperCase() === normalizedCode &&
      (promotionsModule.promoDiscountPct ?? 0) > 0
    ) {
      promoCodeApplied = promotionsModule.promoCode.trim().toUpperCase();
      discountPct = Math.min(90, Math.max(0, promotionsModule.promoDiscountPct || 0));
    }
  }

  const discountAmount =
    discountPct > 0 ? Number(((subtotal * discountPct) / 100).toFixed(2)) : 0;
  const total = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

  const baseQuote: Omit<OrderQuoteResult, 'signature'> = {
    ok: true,
    siteId,
    items: computedItems,
    subtotal,
    discountAmount,
    total,
    promoCodeApplied,
    currency: 'EUR',
  };

  return {
    ...baseQuote,
    signature: signOrderQuote(baseQuote),
  };
}

export function verifyStripeWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | undefined;
  webhookSecret: string;
  toleranceSeconds?: number;
}): boolean {
  const { rawBody, signatureHeader, webhookSecret, toleranceSeconds = 300 } = params;
  if (!signatureHeader || !webhookSecret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!Number.isFinite(timestamp) || !signature) return false;
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (ageSeconds > toleranceSeconds) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function getValidatedOrigin(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  const proto = req.protocol === 'https' ? 'https' : 'http';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createCommerceRouter(): Router {
  const router = express.Router();

  router.post('/quote', express.json({ limit: '32kb' }), async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        siteId?: string;
        items?: OrderQuoteItemInput[];
        promoCode?: string;
      };
      const siteId =
        typeof body.siteId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(body.siteId)
          ? body.siteId
          : 'main';

      const [catalog, modules] = await Promise.all([
        fetchPublicProductsForSite(siteId),
        fetchModulesForSite(siteId),
      ]);

      const orderingMod = modules.find((m) => m.key === 'online_ordering');
      const promoMod = modules.find((m) => m.key === 'promotions');
      const quote = computeServerOrderQuote({
        siteId,
        requestedItems: body.items || [],
        promoCode: body.promoCode,
        catalog,
        promotionsModule: promoMod,
        onlineOrderingEnabled: orderingMod ? orderingMod.enabled : true,
      });

      res.status(quote.ok ? 200 : 400).json(quote);
    } catch (error) {
      console.error('Server quote error:', error);
      res.status(502).json({
        ok: false,
        error: 'Impossible de vérifier les tarifs auprès du catalogue serveur.',
      });
    }
  });

  router.post('/create-session', express.json({ limit: '32kb' }), async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        siteId?: string;
        items?: OrderQuoteItemInput[];
        promoCode?: string;
        customerEmail?: string;
      };
      const siteId =
        typeof body.siteId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(body.siteId)
          ? body.siteId
          : 'main';

      const [catalog, modules] = await Promise.all([
        fetchPublicProductsForSite(siteId),
        fetchModulesForSite(siteId),
      ]);
      const orderingMod = modules.find((m) => m.key === 'online_ordering');
      const promoMod = modules.find((m) => m.key === 'promotions');
      const quote = computeServerOrderQuote({
        siteId,
        requestedItems: body.items || [],
        promoCode: body.promoCode,
        catalog,
        promotionsModule: promoMod,
        onlineOrderingEnabled: orderingMod ? orderingMod.enabled : true,
      });

      if (!quote.ok) {
        res.status(400).json({
          ok: false,
          configured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
          mode: 'manual',
          quote,
          error: quote.error,
        } satisfies CheckoutSessionResult);
        return;
      }

      const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeSecretKey) {
        res.status(503).json({
          ok: false,
          configured: false,
          mode: 'manual',
          quote,
          error:
            'Paiement Stripe non configuré côté serveur (STRIPE_SECRET_KEY absent).',
        } satisfies CheckoutSessionResult);
        return;
      }

      const origin = getValidatedOrigin(req);
      const returnPrefix = siteId === 'main' ? '' : `/s/${siteId}`;
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('success_url', `${origin}${returnPrefix}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
      form.set('cancel_url', `${origin}${returnPrefix}/?checkout=cancelled`);
      if (typeof body.customerEmail === 'string' && body.customerEmail.includes('@')) {
        form.set('customer_email', body.customerEmail.trim().slice(0, 120));
      }
      form.set('metadata[siteId]', siteId);
      form.set('metadata[quoteSignature]', quote.signature || '');

      const discountFactor =
        quote.subtotal > 0 ? quote.total / quote.subtotal : 1;

      quote.items.forEach((item, idx) => {
        const unitAmountCents = Math.max(
          50,
          Math.round(item.unitPrice * discountFactor * 100),
        );
        form.set(`line_items[${idx}][quantity]`, String(item.quantity));
        form.set(`line_items[${idx}][price_data][currency]`, 'eur');
        form.set(`line_items[${idx}][price_data][unit_amount]`, String(unitAmountCents));
        form.set(
          `line_items[${idx}][price_data][product_data][name]`,
          item.variantLabel
            ? `${item.productName} (${item.variantLabel})`
            : item.productName,
        );
      });

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const stripeJson = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeJson.id || !stripeJson.url) {
        res.status(502).json({
          ok: false,
          configured: true,
          mode: 'stripe',
          quote,
          error: stripeJson.error?.message || 'Erreur lors de l’initialisation Stripe.',
        } satisfies CheckoutSessionResult);
        return;
      }

      res.status(200).json({
        ok: true,
        configured: true,
        mode: 'stripe',
        sessionId: stripeJson.id,
        checkoutUrl: stripeJson.url,
        quote,
      } satisfies CheckoutSessionResult);
    } catch (error) {
      console.error('Checkout session error:', error);
      res.status(500).json({
        ok: false,
        configured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
        mode: 'manual',
        error: 'Erreur interne lors du calcul de commande.',
      } satisfies CheckoutSessionResult);
    }
  });

  router.post(
    '/stripe-webhook',
    express.raw({ type: 'application/json', limit: '64kb' }),
    (req: Request, res: Response) => {
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      if (!webhookSecret) {
        res.status(503).json({ ok: false, error: 'Webhook secret not configured.' });
        return;
      }
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : typeof req.body === 'string'
          ? req.body
          : '';
      const valid = verifyStripeWebhookSignature({
        rawBody,
        signatureHeader: req.header('stripe-signature'),
        webhookSecret,
      });
      if (!valid) {
        res.status(400).json({ ok: false, error: 'Invalid Stripe signature.' });
        return;
      }
      res.status(200).json({ received: true });
    },
  );

  return router;
}
