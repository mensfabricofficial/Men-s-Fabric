import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const DIST_INDEX_PATH = path.join(DIST_DIR, 'index.html');
const DEV_INDEX_PATH = path.join(ROOT_DIR, 'index.html');

const resolveActiveFirebaseProjectId = (): string => {
  try {
    const configPath = path.join(ROOT_DIR, 'src', 'lib', 'firebaseConfig.ts');
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf-8');
      const match = content.match(/projectId\s*:\s*["']([^"']+)["']/);
      if (match?.[1]) return match[1].trim();
    }
  } catch {
    // ignore read errors
  }
  return process.env.FIREBASE_PROJECT_ID || 'selvee-life-style';
};

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_PROJECT_ID = resolveActiveFirebaseProjectId();
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents`;

const isDev = process.env.NODE_ENV === 'development' || !fs.existsSync(DIST_INDEX_PATH);

interface ServerProduct {
  id: string;
  name: string;
  slug?: string;
  sku?: string;
  description?: string;
  category?: string;
  fabric?: string;
  price: number;
  salePrice?: number;
  totalStock?: number;
  thumbnail?: string;
  images?: string[];
  active?: boolean;
  approvalStatus?: string;
  variants?: Array<{ sku?: string }>;
}

interface ServerCategory {
  id: string;
  name: string;
  slug?: string;
  image?: string;
  active?: boolean;
}

interface OgImageEntry {
  buffer: Buffer;
  width: number;
  height: number;
  hash: string;
}

const PRODUCT_CACHE_TTL_MS = 60_000;
const FORCE_REFRESH_COOLDOWN_MS = 3_000;
const MAX_IMAGE_CACHE_ENTRIES = 120;

let cachedProducts: ServerProduct[] = [];
let productsFetchedAt = 0;
let lastForcedProductRefreshAt = 0;
let inflightProductsFetch: Promise<ServerProduct[]> | null = null;

let cachedCategories: ServerCategory[] = [];
let categoriesFetchedAt = 0;
let inflightCategoriesFetch: Promise<ServerCategory[]> | null = null;

const ogImageCache = new Map<string, OgImageEntry>();

const slugifyProductPart = (text: string): string =>
  (text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const getProductUrlSlug = (product: {
  id?: string;
  name?: string;
  sku?: string;
  slug?: string;
  variants?: Array<{ sku?: string }>;
}): string => {
  const nameSlug = slugifyProductPart(product.name || '');
  const rawCode = (product.sku || product.variants?.[0]?.sku || '').trim();
  const codeSlug = slugifyProductPart(rawCode);
  if (nameSlug && codeSlug) {
    return nameSlug.endsWith(`-${codeSlug}`) || nameSlug === codeSlug
      ? nameSlug
      : `${nameSlug}-${codeSlug}`;
  }
  if (nameSlug) return nameSlug;
  if (codeSlug) return codeSlug;
  if (product.slug) return slugifyProductPart(product.slug) || product.slug;
  return product.id || 'product';
};

const decodeFirestoreValue = (val: any): any => {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
};

const decodeFirestoreDocument = (doc: any): Record<string, any> | null => {
  if (!doc || typeof doc.name !== 'string') return null;
  const id = doc.name.split('/').pop() || '';
  const fields = doc.fields || {};
  const decoded: Record<string, any> = { id };
  for (const [k, v] of Object.entries(fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
};

const isVisibleStorefrontProduct = (p: ServerProduct): boolean =>
  p.active !== false &&
  p.approvalStatus !== 'pending_purchase' &&
  p.approvalStatus !== 'pending_stock' &&
  p.approvalStatus !== 'rejected';

const PRODUCT_MASK_FIELDS = [
  'name',
  'slug',
  'sku',
  'description',
  'category',
  'fabric',
  'price',
  'salePrice',
  'totalStock',
  'thumbnail',
  'active',
  'approvalStatus',
  'variants',
];

const PRODUCT_MASK_QUERY = PRODUCT_MASK_FIELDS.map(
  (f) => `mask.fieldPaths=${encodeURIComponent(f)}`
).join('&');

const fetchSingleProductById = async (docId: string): Promise<ServerProduct | null> => {
  if (!docId) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${FIRESTORE_BASE_URL}/products/${encodeURIComponent(docId)}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const docData: any = await res.json();
    const item = decodeFirestoreDocument(docData) as ServerProduct | null;
    if (item && item.id && item.name && isVisibleStorefrontProduct(item)) {
      return item;
    }
    return null;
  } catch (err) {
    console.warn('Firestore single product lookup error:', (err as Error)?.message || err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

const fetchProductsFromFirestore = async (forceRefresh = false): Promise<ServerProduct[]> => {
  const now = Date.now();
  if (!forceRefresh && cachedProducts.length > 0 && now - productsFetchedAt < PRODUCT_CACHE_TTL_MS) {
    return cachedProducts;
  }
  if (forceRefresh && now - lastForcedProductRefreshAt < FORCE_REFRESH_COOLDOWN_MS && cachedProducts.length > 0) {
    return cachedProducts;
  }
  if (inflightProductsFetch) return inflightProductsFetch;

  if (forceRefresh) lastForcedProductRefreshAt = now;

  inflightProductsFetch = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(
        `${FIRESTORE_BASE_URL}/products?pageSize=300&${PRODUCT_MASK_QUERY}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        console.warn('Firestore products fetch status:', res.status);
        return cachedProducts;
      }
      const data: any = await res.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      const parsed: ServerProduct[] = [];
      for (const doc of docs) {
        const item = decodeFirestoreDocument(doc) as ServerProduct | null;
        if (item && item.id && item.name && isVisibleStorefrontProduct(item)) {
          parsed.push(item);
        }
      }
      cachedProducts = parsed;
      productsFetchedAt = Date.now();
      return parsed;
    } catch (err) {
      console.warn('Firestore products fetch error:', (err as Error)?.message || err);
      return cachedProducts;
    } finally {
      clearTimeout(timeout);
      inflightProductsFetch = null;
    }
  })();

  return inflightProductsFetch;
};

const fetchCategoriesFromFirestore = async (): Promise<ServerCategory[]> => {
  const now = Date.now();
  if (cachedCategories.length > 0 && now - categoriesFetchedAt < PRODUCT_CACHE_TTL_MS) {
    return cachedCategories;
  }
  if (inflightCategoriesFetch) return inflightCategoriesFetch;

  inflightCategoriesFetch = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(
        `${FIRESTORE_BASE_URL}/categories?pageSize=100&mask.fieldPaths=name&mask.fieldPaths=slug&mask.fieldPaths=active`,
        { signal: controller.signal }
      );
      if (!res.ok) return cachedCategories;
      const data: any = await res.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      const parsed: ServerCategory[] = [];
      for (const doc of docs) {
        const item = decodeFirestoreDocument(doc) as ServerCategory | null;
        if (item && item.id && item.name && item.active !== false) {
          parsed.push(item);
        }
      }
      cachedCategories = parsed;
      categoriesFetchedAt = Date.now();
      return parsed;
    } catch {
      return cachedCategories;
    } finally {
      clearTimeout(timeout);
      inflightCategoriesFetch = null;
    }
  })();

  return inflightCategoriesFetch;
};

const matchProductByParam = (list: ServerProduct[], rawParam: string): ServerProduct | null => {
  let cleanParam = '';
  try {
    cleanParam = decodeURIComponent(rawParam).trim().replace(/^\/+|\/+$/g, '');
  } catch {
    cleanParam = rawParam.trim().replace(/^\/+|\/+$/g, '');
  }
  if (!cleanParam) return null;
  const lowerParam = cleanParam.toLowerCase();

  return (
    list.find(
      (p) =>
        p.id === cleanParam ||
        getProductUrlSlug(p) === lowerParam ||
        p.slug === cleanParam ||
        (p.slug && p.slug.toLowerCase().trim() === lowerParam) ||
        (p.sku && p.sku.toLowerCase().trim() === lowerParam) ||
        (p.name && p.name.toLowerCase().trim() === lowerParam) ||
        (p.name && slugifyProductPart(p.name) === lowerParam)
    ) || null
  );
};

const findProductByParam = async (rawParam: string): Promise<ServerProduct | null> => {
  const initialList = await fetchProductsFromFirestore(false);
  const directMatch = matchProductByParam(initialList, rawParam);
  if (directMatch) {
    if (!getPrimaryProductImageSource(directMatch)) {
      const fullDoc = await fetchSingleProductById(directMatch.id);
      if (fullDoc) return fullDoc;
    }
    return directMatch;
  }

  // Direct Firestore doc ID lookup if param matches an ID
  const cleanId = rawParam.trim().replace(/^\/+|\/+$/g, '');
  if (cleanId && !cleanId.includes('/')) {
    const byId = await fetchSingleProductById(cleanId);
    if (byId) return byId;
  }

  // Refresh catalog once if product was newly added since last cache tick
  const refreshedList = await fetchProductsFromFirestore(true);
  const refreshedMatch = matchProductByParam(refreshedList, rawParam);
  if (refreshedMatch && !getPrimaryProductImageSource(refreshedMatch)) {
    const fullDoc = await fetchSingleProductById(refreshedMatch.id);
    if (fullDoc) return fullDoc;
  }
  return refreshedMatch;
};

const getPrimaryProductImageSource = (product: ServerProduct): string => {
  if (typeof product.thumbnail === 'string' && product.thumbnail.trim()) {
    return product.thumbnail.trim();
  }
  if (Array.isArray(product.images)) {
    const first = product.images.find((u) => typeof u === 'string' && u.trim());
    if (first) return first.trim();
  }
  return '';
};

const computeShortHash = (input: string): string =>
  crypto.createHash('sha1').update(input).digest('hex').slice(0, 10);

const setCachedOgImage = (key: string, entry: OgImageEntry) => {
  if (ogImageCache.size >= MAX_IMAGE_CACHE_ENTRIES) {
    const oldestKey = ogImageCache.keys().next().value;
    if (oldestKey) ogImageCache.delete(oldestKey);
  }
  ogImageCache.set(key, entry);
};

const loadSourceImageBuffer = async (src: string): Promise<Buffer | null> => {
  if (!src) return null;

  if (src.startsWith('data:image/')) {
    const commaIdx = src.indexOf(',');
    if (commaIdx === -1) return null;
    const header = src.slice(0, commaIdx);
    const payload = src.slice(commaIdx + 1);
    if (!header.includes(';base64')) return null;
    return Buffer.from(payload, 'base64');
  }

  if (src.startsWith('http://') || src.startsWith('https://')) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(src, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return Buffer.from(arr);
    } catch {
      clearTimeout(timeout);
      return null;
    }
  }

  const normalizedRel = src.replace(/^\/+/, '');
  const candidates = [
    path.resolve(PUBLIC_DIR, normalizedRel),
    path.resolve(DIST_DIR, normalizedRel),
  ];
  for (const candidate of candidates) {
    if (
      (candidate.startsWith(PUBLIC_DIR) || candidate.startsWith(DIST_DIR)) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      return fs.readFileSync(candidate);
    }
  }

  return null;
};

const getConvertedOgImage = async (
  cacheKeyPrefix: string,
  src: string
): Promise<OgImageEntry | null> => {
  const effectiveSrc = src || '/assets/aistudio/selvee1_8ff37f5b.jpg';
  const hash = computeShortHash(effectiveSrc);
  const fullCacheKey = `${cacheKeyPrefix}:${hash}`;
  const existing = ogImageCache.get(fullCacheKey);
  if (existing) return existing;

  try {
    let rawBuffer = await loadSourceImageBuffer(effectiveSrc);
    if (!rawBuffer && effectiveSrc !== '/assets/aistudio/selvee1_8ff37f5b.jpg') {
      rawBuffer = await loadSourceImageBuffer('/assets/aistudio/selvee1_8ff37f5b.jpg');
    }
    if (!rawBuffer) return null;

    const { data, info } = await sharp(rawBuffer)
      .rotate()
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    const entry: OgImageEntry = {
      buffer: data,
      width: info.width || 1200,
      height: info.height || 1200,
      hash,
    };
    setCachedOgImage(fullCacheKey, entry);
    return entry;
  } catch {
    return null;
  }
};

const escapeHtml = (value: string): string =>
  (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeMetaText = (value: string, maxLen = 160): string => {
  const singleLine = (value || '').replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLen) return singleLine;
  return `${singleLine.slice(0, maxLen - 1).trimEnd()}…`;
};

const getPublicOrigin = (req: Request): string => {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`)
    .split(',')[0]
    .trim();
  const safeHost = rawHost.replace(/[^a-zA-Z0-9.\-:]/g, '');
  const isLocal =
    safeHost.startsWith('localhost') ||
    safeHost.startsWith('127.0.0.1') ||
    safeHost.startsWith('0.0.0.0');
  const forwardedProto = (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const proto = isLocal ? (forwardedProto === 'https' ? 'https' : 'http') : 'https';
  return `${proto}://${safeHost}`;
};

const buildSeoMetaBlock = (opts: {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageWidth?: number;
  imageHeight?: number;
  imageAlt?: string;
  ogType?: 'website' | 'product';
  priceAmount?: number;
  availability?: 'in stock' | 'out of stock';
  jsonLd?: Record<string, any>;
}): string => {
  const lines = [
    `<title>${escapeHtml(opts.title)}</title>`,
    `<meta name="description" content="${escapeHtml(opts.description)}" />`,
    `<link rel="canonical" href="${escapeHtml(opts.url)}" />`,
    `<meta property="og:site_name" content="Selvee" />`,
    `<meta property="og:type" content="${opts.ogType || 'website'}" />`,
    `<meta property="og:url" content="${escapeHtml(opts.url)}" />`,
    `<meta property="og:title" content="${escapeHtml(opts.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(opts.description)}" />`,
    `<meta property="og:image" content="${escapeHtml(opts.imageUrl)}" />`,
    `<meta property="og:image:secure_url" content="${escapeHtml(opts.imageUrl)}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
  ];

  if (opts.imageWidth && opts.imageHeight) {
    lines.push(`<meta property="og:image:width" content="${opts.imageWidth}" />`);
    lines.push(`<meta property="og:image:height" content="${opts.imageHeight}" />`);
  }
  if (opts.imageAlt) {
    lines.push(`<meta property="og:image:alt" content="${escapeHtml(opts.imageAlt)}" />`);
  }
  if (opts.ogType === 'product' && typeof opts.priceAmount === 'number') {
    lines.push(`<meta property="product:price:amount" content="${opts.priceAmount}" />`);
    lines.push(`<meta property="product:price:currency" content="BDT" />`);
    if (opts.availability) {
      lines.push(`<meta property="product:availability" content="${opts.availability}" />`);
    }
  }

  lines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  lines.push(`<meta name="twitter:title" content="${escapeHtml(opts.title)}" />`);
  lines.push(`<meta name="twitter:description" content="${escapeHtml(opts.description)}" />`);
  lines.push(`<meta name="twitter:image" content="${escapeHtml(opts.imageUrl)}" />`);

  if (opts.jsonLd) {
    const safeJson = JSON.stringify(opts.jsonLd).replace(/</g, '\\u003c');
    lines.push(`<script type="application/ld+json">${safeJson}</script>`);
  }

  return lines.join('\n    ');
};

const injectSeoIntoHtml = (html: string, metaBlock: string): string => {
  const markerRegex = /<!--\s*SEO_META_START\s*-->[\s\S]*?<!--\s*SEO_META_END\s*-->/;
  if (markerRegex.test(html)) {
    return html.replace(
      markerRegex,
      `<!-- SEO_META_START -->\n    ${metaBlock}\n    <!-- SEO_META_END -->`
    );
  }
  return html.replace('</head>', `    ${metaBlock}\n  </head>`);
};

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  // Serve JPEG-normalized OpenGraph images for social crawlers (Facebook, Messenger, WhatsApp, X)
  app.get('/api/og-image/:idOrSlug', async (req: Request, res: Response) => {
    try {
      const raw = (req.params.idOrSlug || '').replace(/\.(jpe?g|webp|png)$/i, '');
      if (!raw || raw === 'default') {
        const defaultEntry = await getConvertedOgImage(
          'default',
          '/assets/aistudio/selvee1_8ff37f5b.jpg'
        );
        if (!defaultEntry) {
          res.status(404).end();
          return;
        }
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(defaultEntry.buffer.length));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(defaultEntry.buffer);
        return;
      }

      const product = await findProductByParam(raw);
      const src = product ? getPrimaryProductImageSource(product) : '';
      const cachePrefix = product ? `prod:${product.id}` : 'default';
      const entry = await getConvertedOgImage(cachePrefix, src);

      if (!entry) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Length', String(entry.buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(entry.buffer);
    } catch {
      res.status(500).end();
    }
  });

  let vite: any = null;
  if (isDev) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(DIST_DIR, {
        index: false,
        maxAge: '1d',
      })
    );
  }

  // Dynamic HTML serving with server-injected OpenGraph & Schema.org metadata
  app.use('*', async (req: Request, res: Response) => {
    try {
      const origin = getPublicOrigin(req);
      const reqPath = (req.originalUrl || '/').split('?')[0];
      const fullUrl = `${origin}${reqPath === '/' ? '' : reqPath}`;

      let title = 'Selvee | Premium Clothing Brand';
      let description =
        'Discover premium menswear, panjabi, formal & casual shirts, and lifestyle fashion at Selvee. Fast delivery across Bangladesh with Cash on Delivery.';
      let imageUrl = `${origin}/api/og-image/default.jpg`;
      let imageWidth = 1200;
      let imageHeight = 1200;
      let imageAlt = 'Selvee | Premium Clothing Brand';
      let ogType: 'website' | 'product' = 'website';
      let priceAmount: number | undefined;
      let availability: 'in stock' | 'out of stock' | undefined;
      let jsonLd: Record<string, any> = {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: 'Selvee',
        url: origin,
        description,
      };

      if (reqPath.startsWith('/product/')) {
        const param = reqPath.replace(/^\/product\/?/, '').replace(/\/+$/, '');
        const product = param ? await findProductByParam(param) : null;

        if (product) {
          const regularPrice = Math.max(0, Number(product.price) || 0);
          const saleVal =
            typeof product.salePrice === 'number' && product.salePrice > 0
              ? product.salePrice
              : 0;
          const isSale = saleVal > 0 && saleVal < regularPrice;
          const currentPrice = isSale ? saleVal : regularPrice;
          const isInStock = (Number(product.totalStock) || 0) > 0;
          const canonicalSlug = getProductUrlSlug(product);
          const canonicalUrl = `${origin}/product/${canonicalSlug}`;
          const imgSrc = getPrimaryProductImageSource(product);
          const ogEntry = await getConvertedOgImage(`prod:${product.id}`, imgSrc);

          if (ogEntry) {
            imageUrl = `${origin}/api/og-image/${encodeURIComponent(product.id)}.jpg?v=${ogEntry.hash}`;
            imageWidth = ogEntry.width;
            imageHeight = ogEntry.height;
          } else {
            const defaultOg = await getConvertedOgImage(
              'default',
              '/assets/aistudio/selvee1_8ff37f5b.jpg'
            );
            if (defaultOg) {
              imageWidth = defaultOg.width;
              imageHeight = defaultOg.height;
            }
          }

          title = `${product.name} — BDT ${currentPrice.toLocaleString('en-BD')} | Selvee`;
          description = sanitizeMetaText(
            product.description ||
              `Shop ${product.name} for BDT ${currentPrice.toLocaleString('en-BD')} at Selvee. Premium Bangladeshi menswear with fast nationwide Cash on Delivery.`,
            155
          );
          imageAlt = product.name;
          ogType = 'product';
          priceAmount = currentPrice;
          availability = isInStock ? 'in stock' : 'out of stock';

          jsonLd = {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            image: [imageUrl],
            description,
            sku: product.sku || product.id,
            brand: {
              '@type': 'Brand',
              name: 'Selvee',
            },
            offers: {
              '@type': 'Offer',
              url: canonicalUrl,
              priceCurrency: 'BDT',
              price: String(currentPrice),
              availability: isInStock
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            },
          };

          const metaBlock = buildSeoMetaBlock({
            title,
            description,
            url: canonicalUrl,
            imageUrl,
            imageWidth,
            imageHeight,
            imageAlt,
            ogType,
            priceAmount,
            availability,
            jsonLd,
          });

          const rawHtml = fs.readFileSync(isDev ? DEV_INDEX_PATH : DIST_INDEX_PATH, 'utf-8');
          const transformedHtml = isDev
            ? await vite.transformIndexHtml(req.originalUrl, rawHtml)
            : rawHtml;
          res.status(200).set({ 'Content-Type': 'text/html' }).end(injectSeoIntoHtml(transformedHtml, metaBlock));
          return;
        }
      } else if (reqPath.startsWith('/category/')) {
        const catParam = reqPath.replace(/^\/category\/?/, '').replace(/\/+$/, '').toLowerCase();
        const cats = await fetchCategoriesFromFirestore();
        const matchedCat = cats.find(
          (c) =>
            (c.slug && c.slug.toLowerCase() === catParam) ||
            c.id.toLowerCase() === catParam ||
            slugifyProductPart(c.name) === catParam
        );
        if (matchedCat) {
          title = `${matchedCat.name} | Selvee`;
          description = `Explore ${matchedCat.name} collection at Selvee. Premium menswear crafted with fine fabrics and nationwide Cash on Delivery.`;
          imageAlt = matchedCat.name;
        }
      } else if (reqPath === '/shop') {
        title = 'All Products | Selvee';
        description =
          'Browse all Selvee collections — panjabi, formal shirts, hoodies, and refined menswear delivered across Bangladesh.';
      }

      const defaultEntry = await getConvertedOgImage(
        'default',
        '/assets/aistudio/selvee1_8ff37f5b.jpg'
      );
      if (defaultEntry) {
        imageUrl = `${origin}/api/og-image/default.jpg?v=${defaultEntry.hash}`;
        imageWidth = defaultEntry.width;
        imageHeight = defaultEntry.height;
      }

      const metaBlock = buildSeoMetaBlock({
        title,
        description,
        url: fullUrl,
        imageUrl,
        imageWidth,
        imageHeight,
        imageAlt,
        ogType,
        jsonLd,
      });

      const rawHtml = fs.readFileSync(isDev ? DEV_INDEX_PATH : DIST_INDEX_PATH, 'utf-8');
      const transformedHtml = isDev
        ? await vite.transformIndexHtml(req.originalUrl, rawHtml)
        : rawHtml;

      res.status(200).set({ 'Content-Type': 'text/html' }).end(injectSeoIntoHtml(transformedHtml, metaBlock));
    } catch (err) {
      if (isDev && vite) {
        vite.ssrFixStacktrace(err as Error);
      }
      console.error('SSR meta handler fallback:', err);
      const fallbackHtml = fs.readFileSync(isDev ? DEV_INDEX_PATH : DIST_INDEX_PATH, 'utf-8');
      res.status(200).set({ 'Content-Type': 'text/html' }).end(fallbackHtml);
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Selvee server listening on http://0.0.0.0:${PORT} (${isDev ? 'dev' : 'production'})`);
    void fetchProductsFromFirestore(false);
    void fetchCategoriesFromFirestore();
  });
}

startServer();
