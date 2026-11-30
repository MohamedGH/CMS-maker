import express from 'express';
import type { Request, Response, Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';

export interface StoredContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  siteId: string;
  boutiqueName: string;
  pageSlug: string;
  ipHash: string;
  createdAt: string;
}

export interface ContactServiceOptions {
  storagePath?: string;
  rateLimitWindowMs?: number;
  rateLimitMax?: number;
  minElapsedMs?: number;
  maxStoredMessages?: number;
  now?: () => number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LINK_REGEX = /(https?:\/\/|www\.)/gi;

function sanitizeSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMultiline(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function hashIp(ip: string): string {
  let hash = 2166136261;
  for (let i = 0; i < ip.length; i += 1) {
    hash ^= ip.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `ip_${(hash >>> 0).toString(16)}`;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    return fwd.split(',')[0].trim();
  }
  if (Array.isArray(fwd) && fwd[0]) {
    return fwd[0].split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/, '').toLowerCase();
  if (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '0.0.0.0'
  ) {
    return true;
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 0) return true;
  }
  if (net.isIPv6(normalized)) {
    if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

async function isSafeWebhookUrl(rawUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (net.isIP(host)) {
      return !isPrivateOrLoopbackIp(host);
    }
    const resolved = await dns.lookup(host, { all: true });
    if (resolved.length === 0) return false;
    return resolved.every((entry) => !isPrivateOrLoopbackIp(entry.address));
  } catch {
    return false;
  }
}

function appendMessageAtomic(
  storagePath: string,
  entry: StoredContactMessage,
  maxStoredMessages: number,
): void {
  const dir = path.dirname(storagePath);
  fs.mkdirSync(dir, { recursive: true });

  let existing: StoredContactMessage[] = [];
  if (fs.existsSync(storagePath)) {
    try {
      const raw = fs.readFileSync(storagePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed;
      }
    } catch {
      existing = [];
    }
  }

  const next = [entry, ...existing].slice(0, maxStoredMessages);
  const tmpPath = `${storagePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpPath, storagePath);
}

export function createContactRouter(options: ContactServiceOptions = {}): Router {
  const router = express.Router();
  const storagePath =
    options.storagePath ||
    path.resolve(process.cwd(), '.data', 'contact-messages.json');
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 15 * 60 * 1000;
  const rateLimitMax = options.rateLimitMax ?? 5;
  const minElapsedMs = options.minElapsedMs ?? 1500;
  const maxStoredMessages = options.maxStoredMessages ?? 500;
  const now = options.now ?? (() => Date.now());

  const ipTimestamps = new Map<string, number[]>();

  router.post('/', express.json({ limit: '16kb' }), async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const currentNow = now();
    const clientIp = getClientIp(req);

    // 1. Sliding window per-IP rate limiting
    const recent = (ipTimestamps.get(clientIp) || []).filter(
      (ts) => currentNow - ts < rateLimitWindowMs,
    );
    if (recent.length >= rateLimitMax) {
      const oldest = recent[0] ?? currentNow;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((rateLimitWindowMs - (currentNow - oldest)) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Trop de messages envoyés depuis cette adresse. Veuillez patienter quelques minutes.',
      });
      return;
    }

    // 2. Honeypot check (bots commonly auto-fill hidden website/company fields)
    const honeypot =
      typeof body.website === 'string'
        ? body.website.trim()
        : typeof body.company === 'string'
          ? body.company.trim()
          : '';
    if (honeypot.length > 0) {
      res.status(400).json({
        ok: false,
        code: 'SPAM_HONEYPOT',
        error: 'Soumission rejetée par le filtre anti-spam.',
      });
      return;
    }

    // 3. Minimum form interaction time check
    if (body.formStartedAt !== undefined) {
      const startedAt = Number(body.formStartedAt);
      if (!Number.isFinite(startedAt) || startedAt > currentNow + 60_000) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_TIMESTAMP',
          error: 'Horodatage de formulaire invalide.',
        });
        return;
      }
      if (currentNow - startedAt < minElapsedMs) {
        res.status(400).json({
          ok: false,
          code: 'TOO_FAST',
          error: 'Envoi trop rapide détecté. Merci de vérifier votre message avant de l’envoyer.',
        });
        return;
      }
    }

    // 4. Strict field validation
    const name = sanitizeSingleLine(body.name, 100);
    const email = sanitizeSingleLine(body.email, 120).toLowerCase();
    const message = sanitizeMultiline(body.message, 2000);
    const siteId = sanitizeSingleLine(body.siteId, 60) || 'main';
    const boutiqueName = sanitizeSingleLine(body.boutiqueName, 80) || 'Boutique';
    const pageSlug = sanitizeSingleLine(body.pageSlug, 60) || 'contact';

    if (name.length < 2) {
      res.status(400).json({
        ok: false,
        code: 'VALIDATION_NAME',
        error: 'Veuillez saisir votre nom (2 caractères minimum).',
      });
      return;
    }

    if (email.length < 5 || !EMAIL_REGEX.test(email)) {
      res.status(400).json({
        ok: false,
        code: 'VALIDATION_EMAIL',
        error: 'Veuillez saisir une adresse e-mail valide.',
      });
      return;
    }

    if (message.length < 10) {
      res.status(400).json({
        ok: false,
        code: 'VALIDATION_MESSAGE',
        error: 'Votre message doit contenir au moins 10 caractères.',
      });
      return;
    }

    // 5. Link spam filter
    const linkMatches = message.match(LINK_REGEX) || [];
    if (linkMatches.length > 2) {
      res.status(400).json({
        ok: false,
        code: 'LINK_SPAM',
        error: 'Le message contient trop de liens externes.',
      });
      return;
    }

    // Record attempt for rate limiting after basic payload inspection
    recent.push(currentNow);
    ipTimestamps.set(clientIp, recent);

    const entry: StoredContactMessage = {
      id: `msg_${currentNow}_${Math.random().toString(36).slice(2, 8)}`,
      name,
      email,
      message,
      siteId,
      boutiqueName,
      pageSlug,
      ipHash: hashIp(clientIp),
      createdAt: new Date(currentNow).toISOString(),
    };

    try {
      appendMessageAtomic(storagePath, entry, maxStoredMessages);
    } catch (err) {
      console.error('Contact persistence failure:', err);
      res.status(500).json({
        ok: false,
        code: 'STORAGE_ERROR',
        error: 'Impossible d’enregistrer votre message pour le moment.',
      });
      return;
    }

    const webhookUrl = process.env.CONTACT_WEBHOOK_URL?.trim();
    if (webhookUrl && (await isSafeWebhookUrl(webhookUrl))) {
      void fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: entry.id,
          boutiqueName: entry.boutiqueName,
          siteId: entry.siteId,
          pageSlug: entry.pageSlug,
          name: entry.name,
          email: entry.email,
          message: entry.message,
          createdAt: entry.createdAt,
        }),
      }).catch((err) => {
        console.warn('Contact webhook delivery failed:', err);
      });
    }

    res.status(201).json({
      ok: true,
      id: entry.id,
      message: 'Votre message a bien été transmis à la boutique.',
    });
  });

  return router;
}
