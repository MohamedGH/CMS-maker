import fs from 'node:fs';
import path from 'node:path';
import type { BoutiqueConfig, Page, PublicProduct, ShopModule } from '../types.ts';

interface FirebaseClientConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseClientConfig | null = null;

function loadFirebaseConfig(): FirebaseClientConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  cachedConfig = JSON.parse(raw) as FirebaseClientConfig;
  return cachedConfig;
}

export function decodeFirestoreValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = v.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arr?.values)
      ? arr.values.map((item) => decodeFirestoreValue(item))
      : [];
  }
  if ('mapValue' in v) {
    const map = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    const out: Record<string, unknown> = {};
    for (const [key, fieldVal] of Object.entries(map?.fields || {})) {
      out[key] = decodeFirestoreValue(fieldVal);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreDocument<T extends Record<string, unknown>>(doc: {
  name?: string;
  fields?: Record<string, unknown>;
}): (T & { id: string }) | null {
  if (!doc || !doc.name) return null;
  const id = doc.name.split('/').pop() || '';
  const data: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return data as T & { id: string };
}

async function queryPublicCollection<T extends Record<string, unknown>>(
  collectionName: string,
  fieldFilter?: { fieldPath: string; value: { booleanValue: boolean } | { stringValue: string } },
): Promise<Array<T & { id: string }>> {
  const cfg = loadFirebaseConfig();
  if (!cfg.projectId || cfg.projectId === 'remixed-project-id') {
    return [];
  }
  const databaseId = cfg.firestoreDatabaseId || '(default)';
  const keyParam = cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId,
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery${keyParam}`;

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: collectionName }],
    limit: 500,
  };
  if (fieldFilter) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: fieldFilter.fieldPath },
        op: 'EQUAL',
        value: fieldFilter.value,
      },
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
  });

  if (!response.ok) {
    throw new Error(`Firestore REST ${collectionName} HTTP ${response.status}`);
  }

  const rows = (await response.json()) as Array<{
    document?: { name?: string; fields?: Record<string, unknown> };
  }>;
  if (!Array.isArray(rows)) return [];

  return rows
    .map((row) => (row.document ? decodeFirestoreDocument<T>(row.document) : null))
    .filter((d): d is T & { id: string } => d !== null);
}

export async function fetchPublicProductsForSite(
  siteId: string,
): Promise<PublicProduct[]> {
  const activeProducts = await queryPublicCollection<PublicProduct & Record<string, unknown>>(
    'public_products',
    { fieldPath: 'active', value: { booleanValue: true } },
  );
  return activeProducts.filter(
    (p) => p.active === true && (p.siteId || 'main') === siteId,
  );
}

export async function fetchModulesForSite(
  siteId: string,
): Promise<ShopModule[]> {
  const all = await queryPublicCollection<ShopModule & Record<string, unknown>>('modules');
  return all.filter((m) => (m.siteId || 'main') === siteId);
}

export async function fetchPublishedPagesAllSites(): Promise<Page[]> {
  const published = await queryPublicCollection<Page & Record<string, unknown>>(
    'pages',
    { fieldPath: 'published', value: { booleanValue: true } },
  );
  return published.filter((p) => p.published === true);
}

export async function fetchPublicBoutiques(): Promise<BoutiqueConfig[]> {
  return queryPublicCollection<BoutiqueConfig & Record<string, unknown>>('boutiques');
}
