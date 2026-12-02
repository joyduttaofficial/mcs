import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  addNewsletterSubscriber,
  createBranch,
  createCatalogueItem,
  createCategory,
  createInquiry,
  createOrder,
  createProduct,
  createPromoCode,
  createReview,
  db,
  deleteBranch,
  deleteCatalogueItem,
  deleteCategory,
  deleteProduct,
  deletePromoCode,
  deleteReview,
  getDashboardMetrics,
  getProductById,
  getSiteSettings,
  listBranches,
  listCatalogue,
  listCategories,
  listInquiries,
  listOrders,
  listProducts,
  listPromoCodes,
  listReviews,
  listSubscribers,
  lookupOrder,
  togglePromoCode,
  toggleReviewPublished,
  updateBranch,
  updateCatalogueItem,
  updateCategory,
  updateInquiryStatus,
  updateOrderStatus,
  updateProduct,
  updateSiteSettings,
  uploadsDir,
  validatePromoCode,
} from './server/db.ts';
import type { OrderStatus, ProductCategory, SiteSettings } from './src/types/store.ts';

const ROOT_DIR = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(ROOT_DIR, '.env') });
dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function getStoredAdminCredential(): { password_hash: string; salt: string } | undefined {
  return db.prepare('SELECT password_hash, salt FROM admin_credentials WHERE id = 1').get() as
    | { password_hash: string; salt: string }
    | undefined;
}

function verifyPasswordHash(password: string, hashHex: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyEnvPassword(candidate: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

function sanitizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }
  if (/^media:\/\/[a-zA-Z0-9_\-]+$/.test(trimmed)) {
    return trimmed;
  }
  if (
    trimmed.length <= 650000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (filePath.toLowerCase().endsWith('.svg')) {
          res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        }
      },
    })
  );

  // Public Storefront Endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/storefront', (_req, res) => {
    res.json({
      settings: getSiteSettings(),
      categories: listCategories(),
      products: listProducts(),
      branches: listBranches(),
      catalogue: listCatalogue(),
      reviews: listReviews(true),
    });
  });

  app.get('/api/categories', (_req, res) => {
    res.json(listCategories());
  });

  app.get('/api/reviews', (_req, res) => {
    res.json(listReviews(true));
  });

  app.post('/api/reviews', (req, res) => {
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const customerCity = String(body.customerCity || '').trim() || 'Bangladesh';
    const title = String(body.title || '').trim();
    const comment = String(body.comment || '').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));
    const rawProductId = body.productId ? Number(body.productId) : null;

    if (!customerName || !title || !comment) {
      res.status(400).json({ error: 'Name, review headline, and comment are required.' });
      return;
    }

    let productId: number | null = null;
    let productName = 'General Showroom Experience';
    if (rawProductId && Number.isInteger(rawProductId)) {
      const product = getProductById(rawProductId);
      if (product) {
        productId = product.id;
        productName = product.name;
      }
    }

    const created = createReview({
      customerName,
      customerCity,
      productId,
      productName,
      rating,
      title,
      comment,
    });
    res.status(201).json(created);
  });

  app.get('/api/products', (req, res) => {
    const category = String(req.query.category || '').trim().toLowerCase();
    const search = String(req.query.q || '').trim().toLowerCase();
    const fabric = String(req.query.fabric || '').trim().toLowerCase();
    const size = String(req.query.size || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'featured').trim().toLowerCase();
    const minPrice = Number(req.query.minPrice || 0);
    const maxPrice = Number(req.query.maxPrice || 9999999);
    const newArrivalsOnly = req.query.newArrivals === 'true';

    let items = listProducts();

    if (category && category !== 'all') {
      items = items.filter((p) => p.category.toLowerCase() === category);
    }
    if (newArrivalsOnly) {
      items = items.filter((p) => p.isNewArrival);
    }
    if (search) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.subtitle.toLowerCase().includes(search) ||
          p.fabricType.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search)
      );
    }
    if (fabric && fabric !== 'all') {
      items = items.filter((p) => p.fabricType.toLowerCase().includes(fabric));
    }
    if (size && size !== 'all') {
      items = items.filter((p) => p.sizes.some((s) => s.toLowerCase() === size));
    }

    items = items.filter((p) => {
      const effective = p.discountPrice ?? p.price;
      return effective >= minPrice && effective <= maxPrice;
    });

    if (sort === 'price-asc') {
      items.sort((a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price));
    } else if (sort === 'price-desc') {
      items.sort((a, b) => (b.discountPrice ?? b.price) - (a.discountPrice ?? a.price));
    } else if (sort === 'newest') {
      items.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival) || b.id - a.id);
    } else {
      items.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.id - a.id);
    }

    res.json(items);
  });

  app.get('/api/products/:id', (req, res) => {
    const idParam = req.params.id;
    const all = listProducts();
    const numeric = Number(idParam);
    const product = Number.isInteger(numeric)
      ? getProductById(numeric)
      : all.find((p) => p.slug === idParam) || null;
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const related = all
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4);
    res.json({ product, related });
  });

  app.post('/api/promo/validate', (req, res) => {
    const code = String(req.body?.code || '');
    const subtotal = Number(req.body?.subtotal || 0);
    if (!code.trim()) {
      res.status(400).json({ error: 'Please enter a promo code.' });
      return;
    }
    const promo = validatePromoCode(code, subtotal);
    if (!promo) {
      res.status(404).json({ error: 'Invalid or ineligible promo code.' });
      return;
    }
    res.json({
      code: promo.code,
      discountPercent: promo.discountPercent,
      discountAmount: Math.round((subtotal * promo.discountPercent) / 100),
    });
  });

  app.post('/api/orders', (req, res) => {
    const settings = getSiteSettings();
    if (settings.showcaseOnlyMode) {
      res.status(400).json({
        error: 'Online checkout is currently disabled. Please submit a product or tailoring inquiry.',
      });
      return;
    }
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const customerPhone = String(body.customerPhone || '').trim();
    const customerEmail = String(body.customerEmail || '').trim();
    const shippingAddress = String(body.shippingAddress || '').trim();
    const city = String(body.city || '').trim();
    const paymentMethod = String(body.paymentMethod || 'COD') as 'COD' | 'bKash' | 'Nagad';
    const paymentReference = String(body.paymentReference || '').trim();
    const promoCode = String(body.promoCode || '').trim();
    const notes = String(body.notes || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !customerPhone || !shippingAddress || !city) {
      res.status(400).json({ error: 'Name, phone, shipping address, and city are required.' });
      return;
    }
    if (!['COD', 'bKash', 'Nagad'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Invalid payment method.' });
      return;
    }
    if ((paymentMethod === 'bKash' || paymentMethod === 'Nagad') && !paymentReference) {
      res.status(400).json({
        error: `Please provide your ${paymentMethod} sender number or Transaction ID.`,
      });
      return;
    }

    const result = createOrder({
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      city,
      paymentMethod,
      paymentReference,
      promoCode,
      notes,
      items,
    });

    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.status(201).json(result.order);
  });

  app.get('/api/orders/track', (req, res) => {
    const orderNumber = String(req.query.orderNumber || '').trim();
    const phone = String(req.query.phone || '').trim();
    if (!orderNumber || !phone) {
      res.status(400).json({ error: 'Order number and phone number are required.' });
      return;
    }
    const order = lookupOrder(orderNumber, phone);
    if (!order) {
      res.status(404).json({ error: 'No matching order found. Please check your details.' });
      return;
    }
    res.json({
      orderNumber: order.orderNumber,
      status: order.status,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      city: order.city,
      items: order.items,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    });
  });

  app.post('/api/inquiries', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!name || (!phone && !email) || !message) {
      res.status(400).json({ error: 'Name, phone or email, and message are required.' });
      return;
    }

    const inquiry = createInquiry({
      name,
      email,
      phone,
      subject: subject || 'Fabric Availability',
      message,
    });
    res.status(201).json(inquiry);
  });

  app.post('/api/newsletter', (req, res) => {
    const email = String(req.body?.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    const result = addNewsletterSubscriber(email);
    res.status(201).json(result);
  });

  // Admin Auth Endpoints
  app.get('/api/admin/auth-status', (req, res) => {
    const envPassword = getEnvAdminPassword();
    const stored = getStoredAdminCredential();
    const token = extractBearerToken(req);
    const authenticated = Boolean(token && verifySessionToken(token));
    res.json({
      configured: Boolean(envPassword || stored),
      envOverride: Boolean(envPassword),
      authenticated,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (getEnvAdminPassword() || getStoredAdminCredential()) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 8) {
      res.status(400).json({ error: 'Choose an admin password with at least 8 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    db.prepare(
      'INSERT INTO admin_credentials (id, password_hash, salt, created_at) VALUES (1, ?, ?, ?)'
    ).run(hash, salt, new Date().toISOString());

    const token = signSessionToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const envPassword = getEnvAdminPassword();
    if (envPassword) {
      if (!verifyEnvPassword(password, envPassword)) {
        res.status(401).json({ error: 'Invalid admin password.' });
        return;
      }
      res.json({ token: signSessionToken() });
      return;
    }

    const stored = getStoredAdminCredential();
    if (!stored) {
      res.status(409).json({ error: 'Admin account not yet initialized.' });
      return;
    }

    if (!verifyPasswordHash(password, stored.password_hash, stored.salt)) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }

    res.json({ token: signSessionToken() });
  });

  // Protected Admin Endpoints
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      metrics: getDashboardMetrics(),
      categories: listCategories(),
      products: listProducts(),
      orders: listOrders(),
      branches: listBranches(),
      catalogue: listCatalogue(),
      promoCodes: listPromoCodes(),
      inquiries: listInquiries(),
      reviews: listReviews(false),
      subscribers: listSubscribers(),
      settings: getSiteSettings(),
    });
  });

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'Only PNG, JPEG, WebP, or SVG images are supported.' });
      return;
    }
    const rawSubtype = match[1];
    const ext = rawSubtype === 'jpeg' ? 'jpg' : rawSubtype === 'svg+xml' ? 'svg' : rawSubtype;
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be 4MB or smaller.' });
      return;
    }
    const filename = `mcs_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(body.slug || name) || `category-${crypto.randomBytes(2).toString('hex')}`;
    try {
      const created = createCategory({
        name,
        slug,
        subtitle: String(body.subtitle || '').trim(),
        description: String(body.description || '').trim(),
        imageUrl: sanitizeImageUrl(String(body.imageUrl || '')),
        displayOrder: Number(body.displayOrder || 0),
      });
      res.status(201).json(created);
    } catch {
      res.status(400).json({ error: 'Category slug already exists.' });
    }
  });

  app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const updated = updateCategory(id, {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      slug: body.slug !== undefined ? slugify(String(body.slug)) : undefined,
      subtitle: body.subtitle !== undefined ? String(body.subtitle).trim() : undefined,
      description: body.description !== undefined ? String(body.description).trim() : undefined,
      imageUrl: body.imageUrl !== undefined ? sanitizeImageUrl(String(body.imageUrl)) : undefined,
      displayOrder: body.displayOrder !== undefined ? Number(body.displayOrder) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const ok = deleteCategory(Number(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const sku = String(body.sku || '').trim();
    const category = String(body.category || 'readymades') as ProductCategory;
    const price = Math.max(0, Math.round(Number(body.price || 0)));
    const discountPrice =
      body.discountPrice !== null && body.discountPrice !== '' && body.discountPrice !== undefined
        ? Math.max(0, Math.round(Number(body.discountPrice)))
        : null;
    const stock = Math.max(0, Math.round(Number(body.stock || 0)));

    if (!name || !sku || price <= 0) {
      res.status(400).json({ error: 'Product name, SKU, and valid price are required.' });
      return;
    }

    const baseSlug = slugify(body.slug || name) || `product-${Date.now()}`;
    const uniqueSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;

    try {
      const created = createProduct({
        name,
        subtitle: String(body.subtitle || '').trim(),
        slug: uniqueSlug,
        sku,
        category,
        price,
        discountPrice,
        stock,
        fabricType: String(body.fabricType || 'Fine Blend').trim(),
        sizes: Array.isArray(body.sizes) && body.sizes.length > 0 ? body.sizes : ['M', 'L', 'XL'],
        description: String(body.description || '').trim(),
        imageUrl: sanitizeImageUrl(String(body.imageUrl || '')),
        artworkKey: String(body.artworkKey || '').trim(),
        isFeatured: Boolean(body.isFeatured),
        isNewArrival: Boolean(body.isNewArrival),
      });
      res.status(201).json(created);
    } catch {
      res.status(400).json({ error: 'SKU or product slug already exists.' });
    }
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const updated = updateProduct(id, {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      subtitle: body.subtitle !== undefined ? String(body.subtitle).trim() : undefined,
      sku: body.sku !== undefined ? String(body.sku).trim() : undefined,
      category: body.category as ProductCategory | undefined,
      price: body.price !== undefined ? Math.max(0, Math.round(Number(body.price))) : undefined,
      discountPrice:
        body.discountPrice === null || body.discountPrice === ''
          ? null
          : body.discountPrice !== undefined
            ? Math.max(0, Math.round(Number(body.discountPrice)))
            : undefined,
      stock: body.stock !== undefined ? Math.max(0, Math.round(Number(body.stock))) : undefined,
      fabricType: body.fabricType !== undefined ? String(body.fabricType).trim() : undefined,
      sizes: Array.isArray(body.sizes) ? body.sizes : undefined,
      description: body.description !== undefined ? String(body.description).trim() : undefined,
      imageUrl: body.imageUrl !== undefined ? sanitizeImageUrl(String(body.imageUrl)) : undefined,
      artworkKey: body.artworkKey !== undefined ? String(body.artworkKey) : undefined,
      isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : undefined,
      isNewArrival: body.isNewArrival !== undefined ? Boolean(body.isNewArrival) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const deleted = deleteProduct(Number(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '') as OrderStatus;
    const validStatuses: OrderStatus[] = [
      'Pending',
      'Processing',
      'Tailoring',
      'Shipping',
      'Delivered',
      'Cancelled',
    ];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const notes = req.body?.notes !== undefined ? String(req.body.notes) : undefined;
    const updated = updateOrderStatus(id, status, notes);
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json(updated);
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const body = (req.body || {}) as SiteSettings;
    const current = getSiteSettings();
    const sanitized: SiteSettings = {
      ...body,
      logoUrl: body.logoUrl !== undefined ? sanitizeImageUrl(String(body.logoUrl)) : current.logoUrl,
      logoHeightPx: Math.min(84, Math.max(28, Number(body.logoHeightPx || current.logoHeightPx || 48))),
      showcaseOnlyMode: Boolean(body.showcaseOnlyMode),
      heroImageUrl:
        body.heroImageUrl !== undefined
          ? sanitizeImageUrl(String(body.heroImageUrl))
          : current.heroImageUrl,
      saleImageUrl:
        body.saleImageUrl !== undefined
          ? sanitizeImageUrl(String(body.saleImageUrl))
          : current.saleImageUrl,
      aboutHeroImageUrl:
        body.aboutHeroImageUrl !== undefined
          ? sanitizeImageUrl(String(body.aboutHeroImageUrl))
          : current.aboutHeroImageUrl,
      shopBannerImageUrl:
        body.shopBannerImageUrl !== undefined
          ? sanitizeImageUrl(String(body.shopBannerImageUrl))
          : current.shopBannerImageUrl,
      contactHeroImageUrl:
        body.contactHeroImageUrl !== undefined
          ? sanitizeImageUrl(String(body.contactHeroImageUrl))
          : current.contactHeroImageUrl,
      footerPromoImageUrl:
        body.footerPromoImageUrl !== undefined
          ? sanitizeImageUrl(String(body.footerPromoImageUrl))
          : current.footerPromoImageUrl,
      collections: Array.isArray(body.collections)
        ? body.collections.map((c) => ({
            ...c,
            imageUrl: sanitizeImageUrl(String(c.imageUrl || '')) || c.imageUrl,
          }))
        : current.collections,
      leadershipTeam: Array.isArray(body.leadershipTeam)
        ? body.leadershipTeam.map((m) => ({
            ...m,
            photoUrl: sanitizeImageUrl(String(m?.photoUrl || '')),
          }))
        : current.leadershipTeam,
    };
    const saved = updateSiteSettings(sanitized);
    res.json(saved);
  });

  app.post('/api/admin/branches', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.name || !body.address || !body.city) {
      res.status(400).json({ error: 'Branch name, city, and address are required.' });
      return;
    }
    const branch = createBranch({
      name: String(body.name).trim(),
      city: String(body.city).trim(),
      address: String(body.address).trim(),
      phone: String(body.phone || '').trim(),
      hours: String(body.hours || 'Daily: 10:00 AM – 9:30 PM').trim(),
      mapsUrl: sanitizeImageUrl(String(body.mapsUrl || '')) || 'https://maps.google.com',
      hasTailoring: Boolean(body.hasTailoring ?? true),
      isFlagship: Boolean(body.isFlagship),
    });
    res.status(201).json(branch);
  });

  app.put('/api/admin/branches/:id', requireAdmin, (req, res) => {
    const body = req.body || {};
    const updated = updateBranch(Number(req.params.id), {
      ...body,
      mapsUrl: body.mapsUrl !== undefined ? sanitizeImageUrl(String(body.mapsUrl)) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/branches/:id', requireAdmin, (req, res) => {
    const ok = deleteBranch(Number(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/catalogue', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.title || !body.code) {
      res.status(400).json({ error: 'Catalogue title and code are required.' });
      return;
    }
    try {
      const item = createCatalogueItem({
        title: String(body.title).trim(),
        code: String(body.code).trim().toUpperCase(),
        category: body.category === 'shirting' ? 'shirting' : 'suiting',
        season: String(body.season || 'Seasonal 2026').trim(),
        composition: String(body.composition || '100% Merino Wool').trim(),
        weightGsm: String(body.weightGsm || '250 GSM').trim(),
        colorHex: String(body.colorHex || '#1E1E24').trim(),
        patternType: body.patternType || 'twill',
        pricePerMeter: Math.max(0, Math.round(Number(body.pricePerMeter || 1500))),
        description: String(body.description || '').trim(),
        imageUrl: sanitizeImageUrl(String(body.imageUrl || '')),
      });
      res.status(201).json(item);
    } catch {
      res.status(400).json({ error: 'Catalogue code already exists.' });
    }
  });

  app.put('/api/admin/catalogue/:id', requireAdmin, (req, res) => {
    const body = req.body || {};
    const updated = updateCatalogueItem(Number(req.params.id), {
      title: body.title !== undefined ? String(body.title).trim() : undefined,
      code: body.code !== undefined ? String(body.code).trim().toUpperCase() : undefined,
      category:
        body.category !== undefined
          ? body.category === 'shirting'
            ? 'shirting'
            : 'suiting'
          : undefined,
      season: body.season !== undefined ? String(body.season).trim() : undefined,
      composition: body.composition !== undefined ? String(body.composition).trim() : undefined,
      weightGsm: body.weightGsm !== undefined ? String(body.weightGsm).trim() : undefined,
      colorHex: body.colorHex !== undefined ? String(body.colorHex).trim() : undefined,
      patternType: body.patternType,
      pricePerMeter:
        body.pricePerMeter !== undefined
          ? Math.max(0, Math.round(Number(body.pricePerMeter)))
          : undefined,
      description: body.description !== undefined ? String(body.description).trim() : undefined,
      imageUrl: body.imageUrl !== undefined ? sanitizeImageUrl(String(body.imageUrl)) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Catalogue item not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/catalogue/:id', requireAdmin, (req, res) => {
    const ok = deleteCatalogueItem(Number(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Catalogue item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/promos', requireAdmin, (req, res) => {
    const body = req.body || {};
    const code = String(body.code || '').trim().toUpperCase();
    const discountPercent = Math.min(80, Math.max(1, Math.round(Number(body.discountPercent || 10))));
    const minOrderAmount = Math.max(0, Math.round(Number(body.minOrderAmount || 0)));
    if (!code) {
      res.status(400).json({ error: 'Promo code is required.' });
      return;
    }
    try {
      const promo = createPromoCode({ code, discountPercent, minOrderAmount, active: true });
      res.status(201).json(promo);
    } catch {
      res.status(400).json({ error: 'Promo code already exists.' });
    }
  });

  app.patch('/api/admin/promos/:id', requireAdmin, (req, res) => {
    const updated = togglePromoCode(Number(req.params.id), Boolean(req.body?.active));
    if (!updated) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/promos/:id', requireAdmin, (req, res) => {
    const ok = deletePromoCode(Number(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
    const status = req.body?.status === 'Resolved' ? 'Resolved' : 'New';
    const ok = updateInquiryStatus(Number(req.params.id), status);
    if (!ok) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/reviews/:id', requireAdmin, (req, res) => {
    const updated = toggleReviewPublished(Number(req.params.id), Boolean(req.body?.isPublished));
    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
    const ok = deleteReview(Number(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Vite middleware in dev, static serving in production
  const distDir = path.resolve(ROOT_DIR, 'dist');
  const indexHtmlPath = path.resolve(distDir, 'index.html');

  const mountProductionStatic = () => {
    app.use('/api/*', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res
          .status(503)
          .send('Production frontend build missing. Run `npm run build` before starting.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
    });
  };

  if (process.env.NODE_ENV !== 'production') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(indexHtmlPath)) {
        console.warn('Vite unavailable in runtime environment; serving built dist/ bundle.', err);
        mountProductionStatic();
      } else {
        throw err;
      }
    }
  } else {
    mountProductionStatic();
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Modern Cloth Store server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
