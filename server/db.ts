import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type {
  Branch,
  CatalogueItem,
  CategoryItem,
  CustomerReview,
  DashboardMetrics,
  Inquiry,
  NewsletterSubscriber,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductCategory,
  PromoCode,
  SiteSettings,
} from '../src/types/store.ts';

const SERVER_DIR = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SERVER_DIR, '..');

function resolveWritableDataDirs(): { dataDir: string; uploadsDir: string } {
  const envDataDir = (process.env.MCS_DATA_DIR || '').trim();
  const candidates = [
    ...(envDataDir ? [path.resolve(envDataDir)] : []),
    path.resolve(ROOT_DIR, 'data'),
    path.resolve(process.cwd(), 'data'),
    path.resolve(os.tmpdir(), 'mcs-data'),
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) {
        fs.mkdirSync(candidate, { recursive: true });
      }
      fs.accessSync(candidate, fs.constants.W_OK);
      const uploads = path.resolve(candidate, 'uploads');
      if (!fs.existsSync(uploads)) {
        fs.mkdirSync(uploads, { recursive: true });
      }
      fs.accessSync(uploads, fs.constants.W_OK);
      return { dataDir: candidate, uploadsDir: uploads };
    } catch {
      continue;
    }
  }
  const fallback = path.resolve(os.tmpdir(), 'mcs-data');
  const fallbackUploads = path.resolve(fallback, 'uploads');
  fs.mkdirSync(fallbackUploads, { recursive: true });
  return { dataDir: fallback, uploadsDir: fallbackUploads };
}

const resolvedDirs = resolveWritableDataDirs();
const dataDir = resolvedDirs.dataDir;
export const uploadsDir = resolvedDirs.uploadsDir;

const dbPath = path.resolve(dataDir, 'modern_cloth_store.db');

function openResilientDatabase(filePath: string): DatabaseSync {
  const initPragmas = (conn: DatabaseSync) => {
    conn.exec('PRAGMA busy_timeout = 5000;');
    try {
      conn.exec('PRAGMA journal_mode = DELETE;');
    } catch {
      // Keep running if another active process temporarily holds a journal lock
    }
    conn.exec('PRAGMA foreign_keys = ON;');
  };

  try {
    const instance = new DatabaseSync(filePath);
    initPragmas(instance);
    return instance;
  } catch {
    const walPath = `${filePath}-wal`;
    const shmPath = `${filePath}-shm`;
    if (fs.existsSync(shmPath) && (!fs.existsSync(walPath) || fs.statSync(walPath).size === 0)) {
      try {
        fs.unlinkSync(shmPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
      } catch {
        // Ignore cleanup failure
      }
    }
    const retry = new DatabaseSync(filePath);
    initPragmas(retry);
    return retry;
  }
}

export const db = openResilientDatabase(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    is_permanent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    subtitle TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    sku TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    price INTEGER NOT NULL,
    discount_price INTEGER,
    stock INTEGER NOT NULL DEFAULT 0,
    fabric_type TEXT NOT NULL,
    sizes_json TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    artwork_key TEXT NOT NULL DEFAULT '',
    is_featured INTEGER NOT NULL DEFAULT 0,
    is_new_arrival INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL,
    city TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_reference TEXT NOT NULL DEFAULT '',
    promo_code TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL,
    discount_amount INTEGER NOT NULL DEFAULT 0,
    shipping_fee INTEGER NOT NULL DEFAULT 0,
    total_amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    notes TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    hours TEXT NOT NULL,
    maps_url TEXT NOT NULL,
    has_tailoring INTEGER NOT NULL DEFAULT 1,
    is_flagship INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS catalogue_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    season TEXT NOT NULL,
    composition TEXT NOT NULL,
    weight_gsm TEXT NOT NULL,
    color_hex TEXT NOT NULL,
    pattern_type TEXT NOT NULL,
    price_per_meter INTEGER NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    discount_percent INTEGER NOT NULL,
    min_order_amount INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'New',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    customer_city TEXT NOT NULL,
    product_id INTEGER,
    product_name TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL,
    title TEXT NOT NULL,
    comment TEXT NOT NULL,
    is_published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
`);

function ensureAdminCredentialsSchema(): void {
  const cols = db
    .prepare('PRAGMA table_info(admin_credentials)')
    .all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('username')) {
    db.exec("ALTER TABLE admin_credentials ADD COLUMN username TEXT NOT NULL DEFAULT '';");
  }
  if (!names.has('is_permanent')) {
    db.exec('ALTER TABLE admin_credentials ADD COLUMN is_permanent INTEGER NOT NULL DEFAULT 0;');
  }
  if (!names.has('updated_at')) {
    db.exec("ALTER TABLE admin_credentials ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';");
  }
}

ensureAdminCredentialsSchema();

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'Modern Cloth Store',
  tagline:
    'Jashore’s trusted leader in fabrics and fashion since 1983. Led by Chairman Mr. Bishanatha Dutta & Director & GM Joy Dutta.',
  logoUrl: '',
  logoHeightPx: 48,
  showcaseOnlyMode: true,
  heroHeadline: 'Jashore’s #1 Destination for Fabrics & Family Fashion.',
  heroSubtitle:
    'Trusted since 1983. From handpicked everyday cottons to luxury festive collections, experience four decades of authentic textile craftsmanship under one roof.',
  heroCtaText: 'Explore New Arrivals',
  heroImageUrl: '/src/assets/images/hero_tailored_suit_1795888771973.jpg',
  serviceHighlights: [
    {
      title: 'Master Textile Expertise',
      description:
        'Over four decades of inspecting weaves, thread counts, and color fastness so you never compromise on quality.',
      icon: 'truck',
    },
    {
      title: 'Fair, Transparent Pricing',
      description:
        'Direct mill and artisan sourcing means luxury fabrics without middleman markups.',
      icon: 'refresh',
    },
    {
      title: 'Complete Family Shopping',
      description:
        'Dress everyone from grandparents to toddlers in a single, comfortable shopping trip.',
      icon: 'headset',
    },
  ],
  collections: [
    {
      id: 'col-unstitched',
      title: 'Unstitched Fabrics',
      category: 'shirting',
      subtitle: 'Pure Cottons, Swiss Voile & Linen',
      imageUrl: '/src/assets/images/collection_shirting_1795888773581.jpg',
    },
    {
      id: 'col-sarees',
      title: 'Traditional Sarees',
      category: 'accessories',
      subtitle: 'Handloom Jamdani, Silk & Katan',
      imageUrl: '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg',
    },
    {
      id: 'col-suiting',
      title: 'Men’s Panjabi & Suiting',
      category: 'suiting',
      subtitle: 'Cotton Panjabis & Fine Suiting',
      imageUrl: '/src/assets/images/collection_suiting_1795888772628.jpg',
    },
  ],
  saleSectionTitle: 'Our Legacy',
  saleHeadline: 'From a Roadside Stall in 1983 to a Household Name',
  saleDescription:
    'What began over 40 years ago with our Chairman Mr. Bishanatha Dutta measuring cloth on a Jashore roadside has grown—under the modern leadership of Director & General Manager Joy Dutta—into the region’s premier fabric and clothing destination. Our showroom has grown, but our promise of honest pricing and pure quality remains unchanged.',
  saleCtaText: 'Read Our Full Story',
  salePromoCode: 'MODERN15',
  saleImageUrl: '/src/assets/images/showroom_sale_banner_1795888774122.jpg',
  aboutHeroImageUrl: '/src/assets/images/showroom_sale_banner_1795888774122.jpg',
  shopBannerImageUrl: '/src/assets/images/collection_suiting_1795888772628.jpg',
  contactHeroImageUrl: '/src/assets/images/showroom_sale_banner_1795888774122.jpg',
  footerPromoTitle: 'New Festive & Wedding Collections',
  footerPromoImageUrl: '/src/assets/images/collection_suiting_1795888772628.jpg',
  aboutHeroHeadline:
    'From a roadside stall in 1983 to Jashore’s #1 destination for fabrics and fashion.',
  aboutHeroSubheadline:
    'For over four decades, the Dutta family has woven trust, quality, and craftsmanship into the wardrobe of every household in Jashore.',
  aboutStoryTitle: 'Our Story: Woven with Grit and Grace',
  aboutStoryParagraphs: [
    'Every great legacy begins with a single step—ours began on a bustling Jashore roadside in 1983.',
    'Armed with a modest collection of handpicked cottons, a measuring tape, and an unshakeable belief in honest business, our Chairman, Mr Bishanatha Dutta, set up a humble roadside stall. At a time when choices were limited, his vision was simple: bring authentic, durable, and high-quality fabrics directly to the people of Jashore at fair prices.',
    'Word spread quickly. Customers didn’t just come back for the cloth; they came back for Mr Bishanatha Dutta’s integrity in every yard measured and the warmth of a familiar face. What started as a single roadside stall soon grew into a dedicated shopfront, expanding shelf by shelf as generations of families trusted us with their everyday wear, Eid celebrations, and wedding trousseaus.',
    'Today, over 40 years later, we stand proud as Jashore’s leading fabric and clothing retailer. Under the next-generation leadership of Joy Dutta, our showrooms have evolved into modern, multi-story shopping destinations—blending timeless textile heritage with contemporary retail innovation while keeping the same personal care that started in 1983.',
  ],
  aboutCopy:
    'Every great legacy begins with a single step—ours began on a bustling Jashore roadside in 1983. Founded by Chairman Mr Bishanatha Dutta and now led into a new era by Director & General Manager Joy Dutta, Modern Cloth Store blends over four decades of authentic textile craftsmanship with contemporary showroom excellence.',
  historyHeadline: 'Our Journey: Milestones Through the Decades',
  historyIntro:
    'From a humble roadside cloth stall in 1983 to Jashore’s most trusted multi-story fabric and clothing destination.',
  milestones: [
    {
      year: '1983',
      title: 'The Humble Beginning',
      description:
        'Mr Bishanatha Dutta opens our first roadside fabric stall in Jashore, focusing on pure cottons and everyday essentials.',
    },
    {
      year: '1994',
      title: 'Our First Brick-and-Mortar Store',
      description:
        'Moved from the roadside into a permanent showroom, introducing seasonal festive collections and fine silks.',
    },
    {
      year: '2008',
      title: 'Becoming a Household Name',
      description:
        'Expanded our floor space and curated direct partnerships with top textile mills across Bangladesh and beyond.',
    },
    {
      year: '2018',
      title: 'Modernising the Experience',
      description:
        'Under Joy Dutta’s operational leadership, launched dedicated sections for unstitched designer fabrics, men’s tailoring, and ready-to-wear family fashion.',
    },
    {
      year: '2026 & Beyond',
      title: 'Jashore’s #1 Choice',
      description:
        'Recognised as the premier destination for fabrics and clothing in the region, blending over four decades of heritage with modern retail excellence.',
    },
  ],
  leadershipTeam: [
    {
      id: 'leader-chairman',
      name: 'Mr Bishanatha Dutta',
      role: 'Chairman & Founder',
      tier: 'chairman',
      sinceYear: 'Since 1983',
      photoUrl: '',
      bio: 'The visionary pillar behind our legacy. In 1983, Mr Bishanatha Dutta laid the foundation of our brand on a Jashore roadside with sheer determination, deep textile expertise, and a commitment to customer trust. His principled leadership and keen eye for pure, authentic fabrics transformed a modest stall into a household institution across the region.',
    },
    {
      id: 'leader-director',
      name: 'Joy Dutta',
      role: 'Director & General Manager',
      tier: 'director',
      sinceYear: 'Next-Gen Leadership',
      photoUrl: '',
      bio: 'Representing the modern evolution of the brand, Joy Dutta leads day-to-day operations, retail modernisation, and strategic growth from Jashore. Combining deep roots in the family’s textile heritage with a forward-thinking, tech-driven approach to business, he oversees our expanding collections, modern showroom experience, and commitment to keeping us Jashore’s #1 choice for fabrics and fashion.',
    },
    {
      id: 'team-tailor',
      name: 'Master Abdul Karim',
      role: 'Head Master Tailor & Atelier Lead',
      tier: 'team',
      sinceYear: '22+ Years Tenure',
      photoUrl: '',
      bio: 'Oversees bespoke suiting, sherwani patterning, and 28-point custom anatomical fittings inside our Jashore flagship tailoring workshop.',
    },
    {
      id: 'team-curator',
      name: 'Nusrat Jahan',
      role: 'Senior Bridal & Heritage Textile Curator',
      tier: 'team',
      sinceYear: 'Showroom Specialist',
      photoUrl: '',
      bio: 'Guides families through wedding trousseaus, authentic Jamdani weaves, silk yardage, and seasonal festive ensembles across our multi-story showroom.',
    },
  ],
  whyChooseUs: [
    {
      title: 'Unmatched Fabric Heritage',
      description:
        'Decades in the textile trade mean we know cloth inside and out. From breathable summer cottons and authentic Jamdani to luxury bridal silks and premium suiting, every roll of fabric is inspected for weave, dye fastness, and comfort.',
    },
    {
      title: 'Honest Pricing, Always',
      description:
        'Rooted in Mr Bishanatha Dutta’s founding 1983 values, we believe luxury and quality shouldn’t come with inflated price tags. By sourcing directly from master weavers and premier mills, we pass real value directly to you.',
    },
    {
      title: 'Curated for Every Generation',
      description:
        'Whether it is an elder looking for crisp white panjabi fabric, a bride selecting her dream ensemble, or young professionals hunting for contemporary trends, our collections bring the entire family under one roof.',
    },
    {
      title: 'Rooted in Community',
      description:
        'We are proud to be Jashore-born and Jashore-built. Every purchase supports local artisans, tailors, and a homegrown business committed to giving back to the city that raised us.',
    },
  ],
  aboutStats: [
    {
      value: '43+',
      label: 'Years of textile expertise and community trust.',
    },
    {
      value: '3',
      label: 'Generations of loyal Jashore families dressed.',
    },
    {
      value: '10,000+',
      label: 'Designs across unstitched fabrics, sarees, panjabis, and modern apparel.',
    },
    {
      value: '#1',
      label: 'Rated fabric and clothing destination in Jashore.',
    },
  ],
  tailoringSteps: [
    {
      step: '01',
      title: 'Fabric Consultation',
      detail:
        'Select from curated Italian-finish worsted wools, Giza Egyptian cottons, and breathable linen blends with our master clothiers.',
    },
    {
      step: '02',
      title: 'Precision Measurement',
      detail:
        'Over 28 anatomical posture and drape points recorded in-store or via our guided custom-tailoring profile.',
    },
    {
      step: '03',
      title: 'Master Cutting & Basting',
      detail:
        'Individual paper patterns hand-drafted and canvas-structured for natural shoulder drape and clean silhouette lines.',
    },
    {
      step: '04',
      title: 'Final Fitting & Pressing',
      detail:
        'Hand-finished buttonholes, sleeve pitch refinement, and steam pressing at your nearest Modern Cloth Store showroom.',
    },
  ],
  hqAddress: 'Haj Mohammed Mohosin Road (H. M. M. Road), Jashore 7400, Khulna Division, Bangladesh',
  supportPhone: '+880 1711157698',
  whatsappPhone: '+880 1753503305',
  showroomHours: 'Saturday – Thursday: 10:00 AM – 10:00 PM',
  contactEmail: 'modernclothstore1983@gmail.com',
  copyrightText: '© 2026 Modern Cloth Store. All Rights Reserved. Jashore, Bangladesh.',
  exchangePolicyText:
    'Ready-to-wear apparel and unopened accessories may be exchanged in-store within 7 days with original tags intact. Custom-tailored garments and cut unstitched fabric lengths are excluded from returns unless a manufacturing defect is present.',
};

function seedDatabase(): void {
  const existingSettings = db
    .prepare('SELECT value FROM site_settings WHERE key = ?')
    .get('main') as { value: string } | undefined;

  if (!existingSettings) {
    db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').run(
      'main',
      JSON.stringify(DEFAULT_SITE_SETTINGS)
    );
  } else {
    try {
      const parsed = JSON.parse(existingSettings.value) as Partial<SiteSettings>;
      if (
        parsed.heroHeadline === 'Redefining Modern Elegance & Fine Suiting' ||
        !parsed.whatsappPhone ||
        !parsed.showroomHours
      ) {
        const updated: SiteSettings = {
          ...DEFAULT_SITE_SETTINGS,
          ...parsed,
          tagline: DEFAULT_SITE_SETTINGS.tagline,
          heroHeadline: DEFAULT_SITE_SETTINGS.heroHeadline,
          heroSubtitle: DEFAULT_SITE_SETTINGS.heroSubtitle,
          heroCtaText: DEFAULT_SITE_SETTINGS.heroCtaText,
          serviceHighlights: DEFAULT_SITE_SETTINGS.serviceHighlights,
          saleSectionTitle: DEFAULT_SITE_SETTINGS.saleSectionTitle,
          saleHeadline: DEFAULT_SITE_SETTINGS.saleHeadline,
          saleDescription: DEFAULT_SITE_SETTINGS.saleDescription,
          saleCtaText: DEFAULT_SITE_SETTINGS.saleCtaText,
          hqAddress: DEFAULT_SITE_SETTINGS.hqAddress,
          supportPhone: DEFAULT_SITE_SETTINGS.supportPhone,
          whatsappPhone: DEFAULT_SITE_SETTINGS.whatsappPhone,
          showroomHours: DEFAULT_SITE_SETTINGS.showroomHours,
          contactEmail: DEFAULT_SITE_SETTINGS.contactEmail,
          copyrightText: DEFAULT_SITE_SETTINGS.copyrightText,
        };
        db.prepare('UPDATE site_settings SET value = ? WHERE key = ?').run(
          JSON.stringify(updated),
          'main'
        );
      }
    } catch {
      // keep existing settings
    }
  }

  const categoryCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (categoryCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (name, slug, subtitle, description, image_url, display_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertCat.run(
      'Unstitched Fabrics',
      'shirting',
      'Pure Cottons, Swiss Voile & Linen',
      'Breathable pure cottons, Swiss voile, linen, and designer three-piece materials measured with precision.',
      '/src/assets/images/collection_shirting_1795888773581.jpg',
      1
    );
    insertCat.run(
      'Traditional Sarees',
      'accessories',
      'Handloom Jamdani, Silk & Katan',
      'Handloom Jamdani, Tangail cotton, silk, Katan, and festive bridal weaves.',
      '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg',
      2
    );
    insertCat.run(
      'Men’s Panjabi & Suiting',
      'suiting',
      'Crisp Panjabis & Fine Suiting',
      'Crisp everyday cotton panjabis, embroidered Eid exclusives, and premium shirting & suiting fabrics.',
      '/src/assets/images/collection_suiting_1795888772628.jpg',
      3
    );
    insertCat.run(
      'Ready-to-Wear & Kids',
      'readymades',
      'Contemporary Silhouettes for Family',
      'Contemporary silhouettes, comfortable daily wear, and vibrant festive outfits for the whole family.',
      '/src/assets/images/collection_readymades_1795888773572.jpg',
      4
    );
  } else {
    // Sync Turn-1 initial category labels if still untouched
    const hasOldSuiting = db
      .prepare('SELECT id FROM categories WHERE slug = ? AND name = ?')
      .get('suiting', 'Suiting') as { id: number } | undefined;
    if (hasOldSuiting) {
      db.prepare(
        'UPDATE categories SET name = ?, subtitle = ?, description = ?, display_order = ? WHERE slug = ?'
      ).run(
        'Unstitched Fabrics',
        'Pure Cottons, Swiss Voile & Linen',
        'Breathable pure cottons, Swiss voile, linen, and designer three-piece materials measured with precision.',
        1,
        'shirting'
      );
      db.prepare(
        'UPDATE categories SET name = ?, subtitle = ?, description = ?, display_order = ? WHERE slug = ?'
      ).run(
        'Traditional Sarees',
        'Handloom Jamdani, Silk & Katan',
        'Handloom Jamdani, Tangail cotton, silk, Katan, and festive bridal weaves.',
        2,
        'accessories'
      );
      db.prepare(
        'UPDATE categories SET name = ?, subtitle = ?, description = ?, display_order = ? WHERE slug = ?'
      ).run(
        'Men’s Panjabi & Suiting',
        'Crisp Panjabis & Fine Suiting',
        'Crisp everyday cotton panjabis, embroidered Eid exclusives, and premium shirting & suiting fabrics.',
        3,
        'suiting'
      );
      db.prepare(
        'UPDATE categories SET name = ?, subtitle = ?, description = ?, display_order = ? WHERE slug = ?'
      ).run(
        'Ready-to-Wear & Kids',
        'Contemporary Silhouettes for Family',
        'Contemporary silhouettes, comfortable daily wear, and vibrant festive outfits for the whole family.',
        4,
        'readymades'
      );
    }
  }

  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (productCount === 0) {
    const now = new Date().toISOString();
    const insertProduct = db.prepare(`
      INSERT INTO products (
        name, subtitle, slug, sku, category, price, discount_price, stock,
        fabric_type, sizes_json, description, image_url, artwork_key,
        is_featured, is_new_arrival, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedProducts: Array<{
      name: string;
      subtitle: string;
      slug: string;
      sku: string;
      category: ProductCategory;
      price: number;
      discountPrice: number | null;
      stock: number;
      fabricType: string;
      sizes: string[];
      description: string;
      imageUrl: string;
      artworkKey: string;
      isFeatured: number;
      isNewArrival: number;
    }> = [
      {
        name: 'Silk Woven Formal Tie',
        subtitle: 'Royal Burgundy Jacquard Silk',
        slug: 'silk-woven-formal-tie',
        sku: 'MCS-ACC-101',
        category: 'accessories',
        price: 1450,
        discountPrice: 1250,
        stock: 34,
        fabricType: '100% Mulberry Jacquard Silk',
        sizes: ['Standard (148cm)'],
        description:
          'Hand-tipped royal burgundy woven silk tie featuring subtle micro-basketweave texture and balanced wool interlining for a crisp Windsor knot.',
        imageUrl: '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg',
        artworkKey: 'tie',
        isFeatured: 1,
        isNewArrival: 0,
      },
      {
        name: 'Genuine Leather Belt',
        subtitle: 'Full-Grain Reversible Dress Belt',
        slug: 'genuine-leather-belt',
        sku: 'MCS-ACC-102',
        category: 'accessories',
        price: 2200,
        discountPrice: null,
        stock: 22,
        fabricType: 'Full-Grain Calfskin Leather',
        sizes: ['32', '34', '36', '38', '40'],
        description:
          'Crafted from supple vegetable-tanned full-grain leather with a brushed palladium reversible buckle transitioning seamlessly from jet black to espresso brown.',
        imageUrl: '',
        artworkKey: 'belt',
        isFeatured: 1,
        isNewArrival: 0,
      },
      {
        name: 'Slim Fit Denim Jeans',
        subtitle: 'Stretch Selvedge Dark Indigo',
        slug: 'slim-fit-denim-jeans',
        sku: 'MCS-RDY-201',
        category: 'readymades',
        price: 3400,
        discountPrice: 2890,
        stock: 18,
        fabricType: '12oz Cotton-Elastane Denim',
        sizes: ['30', '32', '34', '36', '38'],
        description:
          'Tailored slim-tapered dark indigo denim engineered with 2% comfort stretch, tonal stitching, and clean minimal hardware suited for smart-casual blazer pairings.',
        imageUrl: '',
        artworkKey: 'denim',
        isFeatured: 1,
        isNewArrival: 1,
      },
      {
        name: 'Egyptian Cotton Dress Shirt',
        subtitle: 'Double-Mercerized Ivory Poplin',
        slug: 'egyptian-cotton-dress-shirt',
        sku: 'MCS-SH-301',
        category: 'readymades',
        price: 2850,
        discountPrice: null,
        stock: 29,
        fabricType: '100% Giza Egyptian Cotton',
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        description:
          'Crisp 2-ply Giza Egyptian cotton dress shirt finished with mother-of-pearl buttons, semi-spread structured collar, and single-needle French side seams.',
        imageUrl: '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg',
        artworkKey: 'shirt',
        isFeatured: 1,
        isNewArrival: 1,
      },
      {
        name: 'Combed Cotton Socks',
        subtitle: 'Ribbed Executive Trio Pack',
        slug: 'combed-cotton-socks',
        sku: 'MCS-ACC-103',
        category: 'accessories',
        price: 750,
        discountPrice: null,
        stock: 48,
        fabricType: '82% Combed Cotton, 16% Polyamide, 2% Elastane',
        sizes: ['Free Size (40-44)'],
        description:
          'Breathable mid-calf dress socks in charcoal, midnight navy, and oxblood with reinforced heel-toe linking and stay-up ribbed cuff.',
        imageUrl: '',
        artworkKey: 'socks',
        isFeatured: 1,
        isNewArrival: 0,
      },
      {
        name: 'Signature Oud Parfum',
        subtitle: 'Warm Cedar & Amber Eau de Parfum 100ml',
        slug: 'signature-oud-parfum',
        sku: 'MCS-ACC-104',
        category: 'accessories',
        price: 4500,
        discountPrice: 3950,
        stock: 14,
        fabricType: 'Extrait Eau de Parfum (100ml)',
        sizes: ['100ml'],
        description:
          'Our signature menswear fragrance opening with bergamot and black pepper over smoky Sylheti agarwood, Moroccan cedar, and warm amber resin.',
        imageUrl: '',
        artworkKey: 'parfum',
        isFeatured: 1,
        isNewArrival: 1,
      },
      {
        name: 'Savile Charcoal Super 120s Suiting',
        subtitle: 'Unstitched Worsted Merino Suit Length (3.25m)',
        slug: 'savile-charcoal-super-120s-suiting',
        sku: 'MCS-ST-401',
        category: 'suiting',
        price: 12500,
        discountPrice: 10625,
        stock: 12,
        fabricType: 'Super 120s Australian Merino Wool',
        sizes: ['Unstitched Fabric (3.25m)', 'Custom Tailoring'],
        description:
          'Rich charcoal worsted wool suiting offering natural crease recovery, year-round 260 GSM drape, and impeccable bespoke tailoring structure.',
        imageUrl: '/src/assets/images/hero_tailored_suit_1795888771973.jpg',
        artworkKey: 'suiting_charcoal',
        isFeatured: 0,
        isNewArrival: 1,
      },
      {
        name: 'Midnight Navy Double-Breasted Suiting',
        subtitle: 'Ceremonial Wool-Silk Suit Length & Tailoring',
        slug: 'midnight-navy-double-breasted-suiting',
        sku: 'MCS-ST-402',
        category: 'suiting',
        price: 14800,
        discountPrice: null,
        stock: 9,
        fabricType: '85% Merino Wool, 15% Silk',
        sizes: ['Unstitched Fabric (3.25m)', 'Custom Tailoring'],
        description:
          'Deep midnight navy ceremonial cloth woven with subtle lustre for weddings, receptions, and boardroom tailoring.',
        imageUrl: '/src/assets/images/collection_suiting_1795888772628.jpg',
        artworkKey: 'suiting_navy',
        isFeatured: 0,
        isNewArrival: 1,
      },
      {
        name: 'Bengal Stripe Egyptian Shirting',
        subtitle: 'Unstitched Sky Blue Formal Shirting (1.60m)',
        slug: 'bengal-stripe-egyptian-shirting',
        sku: 'MCS-SH-302',
        category: 'shirting',
        price: 2150,
        discountPrice: 1850,
        stock: 26,
        fabricType: '100% 2-Ply Giza Cotton',
        sizes: ['Unstitched Fabric (1.60m)', 'Custom Tailoring'],
        description:
          'Crisp sky-blue and white Bengal stripe shirting with silky mercerized handfeel, ideal for custom-monogrammed formal shirts.',
        imageUrl: '/src/assets/images/collection_shirting_1795888773581.jpg',
        artworkKey: 'shirting_stripe',
        isFeatured: 0,
        isNewArrival: 1,
      },
      {
        name: 'Oxford Royal Herringbone Shirting',
        subtitle: 'Unstitched Textured White Shirting (1.60m)',
        slug: 'oxford-royal-herringbone-shirting',
        sku: 'MCS-SH-303',
        category: 'shirting',
        price: 2400,
        discountPrice: null,
        stock: 4,
        fabricType: '100% Supima Twill Cotton',
        sizes: ['Unstitched Fabric (1.60m)', 'Custom Tailoring'],
        description:
          'Subtle woven herringbone relief in optical white Supima cotton that pairs effortlessly with charcoal and navy suits.',
        imageUrl: '',
        artworkKey: 'shirting_white',
        isFeatured: 0,
        isNewArrival: 0,
      },
      {
        name: 'Unstructured Navy Travel Blazer',
        subtitle: 'Breathable Hopsack Ready-to-Wear Jacket',
        slug: 'unstructured-navy-travel-blazer',
        sku: 'MCS-RDY-202',
        category: 'readymades',
        price: 8900,
        discountPrice: 7565,
        stock: 11,
        fabricType: 'Wool-Linen Hopsack Weave',
        sizes: ['S', 'M', 'L', 'XL', 'XXL'],
        description:
          'Half-lined navy travel blazer with patch pockets, horn buttons, and wrinkle-resistant open weave built for Bangladesh weather.',
        imageUrl: '/src/assets/images/collection_readymades_1795888773572.jpg',
        artworkKey: 'blazer',
        isFeatured: 0,
        isNewArrival: 1,
      },
      {
        name: 'Tailored Sand Twill Chinos',
        subtitle: 'Mid-Rise Tapered Cotton Trousers',
        slug: 'tailored-sand-twill-chinos',
        sku: 'MCS-RDY-203',
        category: 'readymades',
        price: 2650,
        discountPrice: null,
        stock: 3,
        fabricType: '98% Brushed Cotton Twill, 2% Elastane',
        sizes: ['30', '32', '34', '36', '38'],
        description:
          'Clean-front sand chinos with shirt-grip interior waistband and tailored taper from knee to hem.',
        imageUrl: '',
        artworkKey: 'chinos',
        isFeatured: 0,
        isNewArrival: 0,
      },
    ];

    for (const item of seedProducts) {
      insertProduct.run(
        item.name,
        item.subtitle,
        item.slug,
        item.sku,
        item.category,
        item.price,
        item.discountPrice,
        item.stock,
        item.fabricType,
        JSON.stringify(item.sizes),
        item.description,
        item.imageUrl,
        item.artworkKey,
        item.isFeatured,
        item.isNewArrival,
        now
      );
    }
  }

  const branchCount = (db.prepare('SELECT COUNT(*) as c FROM branches').get() as { c: number }).c;
  if (branchCount === 0) {
    const insertBranch = db.prepare(`
      INSERT INTO branches (name, city, address, phone, hours, maps_url, has_tailoring, is_flagship)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertBranch.run(
      'Modern Cloth Store — Jashore Flagship Showroom',
      'Jashore',
      'Haj Mohammed Mohosin Road (H. M. M. Road), Jashore 7400, Khulna Division, Bangladesh',
      '+880 1711157698',
      'Saturday – Thursday: 10:00 AM – 10:00 PM',
      'https://maps.google.com/?q=Haj+Mohammed+Mohosin+Road+Jashore+7400+Bangladesh',
      1,
      1
    );
    insertBranch.run(
      'Modern Cloth Store — Banani Atelier',
      'Dhaka',
      'Road 11, Block F, Banani, Dhaka 1213, Bangladesh',
      '+880 1700-000011',
      'Daily: 10:30 AM – 9:30 PM',
      'https://maps.google.com/?q=Banani+Road+11+Dhaka+Bangladesh',
      1,
      0
    );
    insertBranch.run(
      'Modern Cloth Store — Khulna Royal Square',
      'Khulna',
      'Lower Jessore Road, Shib Bari More, Khulna 9100, Bangladesh',
      '+880 1700-000022',
      'Sat – Thu: 10:00 AM – 9:00 PM | Fri: 3:30 PM – 9:00 PM',
      'https://maps.google.com/?q=Shib+Bari+More+Khulna+Bangladesh',
      1,
      0
    );
    insertBranch.run(
      'Modern Cloth Store — Chattogram GEC Showroom',
      'Chattogram',
      'CDA Avenue, East Nasirabad, GEC Circle, Chattogram 4000, Bangladesh',
      '+880 1700-000033',
      'Daily: 10:30 AM – 9:30 PM',
      'https://maps.google.com/?q=GEC+Circle+Chattogram+Bangladesh',
      1,
      0
    );
  }

  const catalogueCount = (db.prepare('SELECT COUNT(*) as c FROM catalogue_items').get() as { c: number }).c;
  if (catalogueCount === 0) {
    const insertCatalogue = db.prepare(`
      INSERT INTO catalogue_items (
        title, code, category, season, composition, weight_gsm, color_hex,
        pattern_type, price_per_meter, description, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertCatalogue.run(
      'Regent Charcoal Sharkskin',
      'CAT-SU-01',
      'suiting',
      'Autumn / Winter 2026',
      '100% Super 120s Australian Merino',
      '270 GSM',
      '#3A3D45',
      'twill',
      3850,
      'Crisp tonal sharkskin weave offering structured drape and low-wrinkle resilience for executive two-piece suits.',
      '/src/assets/images/hero_tailored_suit_1795888771973.jpg'
    );
    insertCatalogue.run(
      'Imperial Midnight Chalkstripe',
      'CAT-SU-02',
      'suiting',
      'Festive & Ceremonial',
      '90% Merino Wool, 10% Mulberry Silk',
      '280 GSM',
      '#1C2538',
      'pinstripe',
      4400,
      'Refined chalkstripe suiting tailored for double-breasted silhouettes and evening receptions.',
      '/src/assets/images/collection_suiting_1795888772628.jpg'
    );
    insertCatalogue.run(
      'Oxblood Heritage Herringbone',
      'CAT-SU-03',
      'suiting',
      'Festive & Ceremonial',
      '80% Super 110s Wool, 20% Linen',
      '255 GSM',
      '#5C1920',
      'herringbone',
      3600,
      'Signature deep burgundy-slate herringbone ideal for bandhgala jackets, waistcoats, and wedding blazers.',
      ''
    );
    insertCatalogue.run(
      'Giza Sky Bengal Stripe',
      'CAT-SH-04',
      'shirting',
      'All-Season Signature',
      '100% 2-Ply Giza 87 Egyptian Cotton',
      '125 GSM',
      '#78A2CC',
      'pinstripe',
      1350,
      'Double-mercerized fine Bengal stripe shirting with cool breathable finish and high stitch density.',
      '/src/assets/images/collection_shirting_1795888773581.jpg'
    );
    insertCatalogue.run(
      'Savile Windowpane Navy Check',
      'CAT-SU-05',
      'suiting',
      'Spring / Summer 2026',
      '70% Tropical Wool, 30% Silk',
      '235 GSM',
      '#243142',
      'check',
      3950,
      'Lightweight tropical weave with subtle slate windowpane check built for warm-climate tailoring.',
      ''
    );
    insertCatalogue.run(
      'Pearl Ivory Royal Oxford',
      'CAT-SH-06',
      'shirting',
      'All-Season Signature',
      '100% Supima Extra-Long Staple Cotton',
      '140 GSM',
      '#F1EFEA',
      'oxford',
      1450,
      'Lustrous diamond-textured Royal Oxford weave suited for formal French-cuff shirts and tuxedo pairings.',
      '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg'
    );
  }

  const promoCount = (db.prepare('SELECT COUNT(*) as c FROM promo_codes').get() as { c: number }).c;
  if (promoCount === 0) {
    db.prepare(
      'INSERT INTO promo_codes (code, discount_percent, min_order_amount, active) VALUES (?, ?, ?, ?)'
    ).run('MODERN15', 15, 1000, 1);
    db.prepare(
      'INSERT INTO promo_codes (code, discount_percent, min_order_amount, active) VALUES (?, ?, ?, ?)'
    ).run('TAILOR10', 10, 2000, 1);
  }

  const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_phone, customer_email,
        shipping_address, city, payment_method, payment_reference, promo_code,
        subtotal, discount_amount, shipping_fee, total_amount, status, notes, items_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const d1 = new Date(Date.now() - 86400000 * 3).toISOString();
    const d2 = new Date(Date.now() - 86400000 * 1).toISOString();
    const d3 = new Date(Date.now() - 3600000 * 5).toISOString();

    insertOrder.run(
      'MCS-1001',
      'Tariqul Islam',
      '+880 1711-234567',
      'tariqul@example.com',
      'House 14, Jail Road, Ghope, Jashore 7400',
      'Jashore',
      'bKash',
      'BK982314A',
      'MODERN15',
      14800,
      2220,
      0,
      12580,
      'Tailoring',
      'Chest 40", Waist 33", Slim Tapered Jacket',
      JSON.stringify([
        {
          productId: 8,
          name: 'Midnight Navy Double-Breasted Suiting',
          sku: 'MCS-ST-402',
          size: 'Custom Tailoring',
          quantity: 1,
          unitPrice: 14800,
          tailoringNote: 'Chest 40", Waist 33", Peak Lapel',
        },
      ]),
      d1,
      d2
    );

    insertOrder.run(
      'MCS-1002',
      'Rafiqul Hasan',
      '+880 1819-654321',
      'rafiq.hasan@example.com',
      'Apt 4B, Road 27, Dhanmondi, Dhaka 1209',
      'Dhaka',
      'COD',
      '',
      '',
      5700,
      0,
      0,
      5700,
      'Delivered',
      'Deliver after 5 PM',
      JSON.stringify([
        {
          productId: 4,
          name: 'Egyptian Cotton Dress Shirt',
          sku: 'MCS-SH-301',
          size: 'L',
          quantity: 2,
          unitPrice: 2850,
        },
      ]),
      d1,
      d1
    );

    insertOrder.run(
      'MCS-1003',
      'Nafis Chowdhury',
      '+880 1912-887766',
      'nafis.c@example.com',
      'Sector 7, Uttara, Dhaka 1230',
      'Dhaka',
      'Nagad',
      'NG774120K',
      '',
      5200,
      0,
      0,
      5200,
      'Pending',
      '',
      JSON.stringify([
        {
          productId: 1,
          name: 'Silk Woven Formal Tie',
          sku: 'MCS-ACC-101',
          size: 'Standard (148cm)',
          quantity: 1,
          unitPrice: 1250,
        },
        {
          productId: 6,
          name: 'Signature Oud Parfum',
          sku: 'MCS-ACC-104',
          size: '100ml',
          quantity: 1,
          unitPrice: 3950,
        },
      ]),
      d3,
      d3
    );
  }

  // Update flagship branch address/hours if still using initial placeholder
  db.prepare(
    'UPDATE branches SET name = ?, address = ?, phone = ?, hours = ?, maps_url = ? WHERE is_flagship = 1 AND address LIKE ?'
  ).run(
    'Modern Cloth Store — Jashore Flagship Showroom',
    'Haj Mohammed Mohosin Road (H. M. M. Road), Jashore 7400, Khulna Division, Bangladesh',
    '+880 1711157698',
    'Saturday – Thursday: 10:00 AM – 10:00 PM',
    'https://maps.google.com/?q=Haj+Mohammed+Mohosin+Road+Jashore+7400+Bangladesh',
    '%Chourasta More%'
  );

  // Ensure the 4 Fresh Off the Loom arrivals exist cleanly
  const hasCottonThreePiece = db
    .prepare('SELECT id FROM products WHERE slug = ?')
    .get('pure-handloom-cotton-unstitched-3-piece');
  if (!hasCottonThreePiece) {
    const now = new Date().toISOString();
    const insertArrival = db.prepare(`
      INSERT INTO products (
        name, subtitle, slug, sku, category, price, discount_price, stock,
        fabric_type, sizes_json, description, image_url, artwork_key,
        is_featured, is_new_arrival, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const arrivals = [
      {
        name: 'Pure Handloom Cotton Unstitched 3-Piece',
        subtitle: 'Breathable comfort for everyday elegance.',
        slug: 'pure-handloom-cotton-unstitched-3-piece',
        sku: 'MCS-JSR-501',
        category: 'shirting',
        price: 2450,
        discountPrice: null,
        stock: 30,
        fabricType: '100% Pure Handloom Cotton & Swiss Voile',
        sizes: ['Unstitched 3-Piece (Standard Cut)'],
        description:
          'Breathable pure handloom cotton kameez fabric paired with matching salwar and airy Swiss voile orna—measured with care for Jashore’s climate.',
        imageUrl: '/src/assets/images/collection_shirting_1795888773581.jpg',
        artworkKey: 'shirt',
      },
      {
        name: 'Signature Festive Silk & Jamdani Sarees',
        subtitle: 'Intricate artistry for weddings and celebrations.',
        slug: 'signature-festive-silk-jamdani-sarees',
        sku: 'MCS-JSR-502',
        category: 'accessories',
        price: 8500,
        discountPrice: 7650,
        stock: 16,
        fabricType: 'Handloom Jamdani & Pure Festive Silk',
        sizes: ['12-Haat Full Saree + Blouse Piece'],
        description:
          'Heirloom-grade handwoven Jamdani and lustrous Katan silk sarees sourced directly from master weavers for weddings, Eid, and family celebrations.',
        imageUrl: '/src/assets/images/product_dress_shirt_studio_1795888774860.jpg',
        artworkKey: 'tie',
      },
      {
        name: 'Premium Egyptian Cotton Shirting & Panjabi Fabrics',
        subtitle: 'Tailored perfection for men.',
        slug: 'premium-egyptian-cotton-shirting-panjabi',
        sku: 'MCS-JSR-503',
        category: 'suiting',
        price: 3200,
        discountPrice: null,
        stock: 25,
        fabricType: '100% Giza Egyptian Cotton & Fine Suiting',
        sizes: ['2.5m Panjabi Cut', '1.6m Shirt Cut', 'Custom Tailoring'],
        description:
          'Crisp mercerized Egyptian cotton panjabi and shirting cloths alongside fine suiting yardage tailored for festive and executive wear.',
        imageUrl: '/src/assets/images/collection_suiting_1795888772628.jpg',
        artworkKey: 'suit',
      },
      {
        name: 'Designer Embroidered Boutique Collection',
        subtitle: 'Modern cuts rooted in traditional craft.',
        slug: 'designer-embroidered-boutique-collection',
        sku: 'MCS-JSR-504',
        category: 'readymades',
        price: 4200,
        discountPrice: 3780,
        stock: 20,
        fabricType: 'Embroidered Cotton-Silk Blend',
        sizes: ['S', 'M', 'L', 'XL', 'Kids Sizes'],
        description:
          'Contemporary ready-to-wear silhouettes and vibrant festive family outfits featuring delicate heritage threadwork and comfortable tailoring.',
        imageUrl: '/src/assets/images/collection_readymades_1795888773572.jpg',
        artworkKey: 'blazer',
      },
    ];
    for (const item of arrivals) {
      insertArrival.run(
        item.name,
        item.subtitle,
        item.slug,
        item.sku,
        item.category,
        item.price,
        item.discountPrice,
        item.stock,
        item.fabricType,
        JSON.stringify(item.sizes),
        item.description,
        item.imageUrl,
        item.artworkKey,
        1,
        1,
        now
      );
    }
  }

  const reviewCount = (db.prepare('SELECT COUNT(*) as c FROM reviews').get() as { c: number }).c;
  if (reviewCount === 0) {
    const insertReview = db.prepare(`
      INSERT INTO reviews (
        customer_name, customer_city, product_id, product_name,
        rating, title, comment, is_published, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const r1 = new Date(Date.now() - 86400000 * 12).toISOString();
    const r2 = new Date(Date.now() - 86400000 * 7).toISOString();
    const r3 = new Date(Date.now() - 86400000 * 3).toISOString();

    insertReview.run(
      'Tanvir Ahmed',
      'Jashore Sadar',
      null,
      'General Showroom Experience',
      5,
      'Three generations of trust in Jashore',
      'My parents bought my wedding fabrics here, and today I shop here for my own children. Nothing in Jashore matches their fabric quality and honesty.',
      1,
      r1
    );
    insertReview.run(
      'Nusrat Jahan',
      'Jashore',
      null,
      'Unstitched Cottons & Festive Sarees',
      5,
      'Unmatched variety at fair prices',
      'The variety of unstitched cottons and festive sarees is unmatched. You always know you are getting the real thing at a fair price.',
      1,
      r2
    );
    insertReview.run(
      'Mahmudul Hasan',
      'Jashore',
      8,
      'Midnight Navy Double-Breasted Suiting',
      5,
      'Impeccable wedding suit drape and cut',
      'Visited the H. M. M. Road flagship showroom for my brother’s reception suit. Honest guidance, rich fabrics, and welcoming personal care.',
      1,
      r3
    );
  } else {
    const hasNusratReview = db
      .prepare('SELECT id FROM reviews WHERE customer_name = ?')
      .get('Nusrat Jahan');
    if (!hasNusratReview) {
      db.prepare(
        'UPDATE reviews SET customer_city = ?, title = ?, comment = ? WHERE customer_name = ?'
      ).run(
        'Jashore Sadar',
        'Three generations of trust in Jashore',
        'My parents bought my wedding fabrics here, and today I shop here for my own children. Nothing in Jashore matches their fabric quality and honesty.',
        'Tanvir Ahmed'
      );
      db.prepare(
        'INSERT INTO reviews (customer_name, customer_city, product_id, product_name, rating, title, comment, is_published, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        'Nusrat Jahan',
        'Jashore',
        null,
        'Unstitched Cottons & Festive Sarees',
        5,
        'Unmatched variety at fair prices',
        'The variety of unstitched cottons and festive sarees is unmatched. You always know you are getting the real thing at a fair price.',
        1,
        new Date(Date.now() - 86400000 * 5).toISOString()
      );
    }
  }
}

seedDatabase();

function mapCategory(row: Record<string, unknown>): CategoryItem {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    subtitle: String(row.subtitle || ''),
    description: String(row.description || ''),
    imageUrl: String(row.image_url || ''),
    displayOrder: Number(row.display_order || 0),
  };
}

function mapProduct(row: Record<string, unknown>): Product {
  return {
    id: Number(row.id),
    name: String(row.name),
    subtitle: String(row.subtitle),
    slug: String(row.slug),
    sku: String(row.sku),
    category: String(row.category),
    price: Number(row.price),
    discountPrice:
      row.discount_price !== null && row.discount_price !== undefined
        ? Number(row.discount_price)
        : null,
    stock: Number(row.stock),
    fabricType: String(row.fabric_type),
    sizes: JSON.parse(String(row.sizes_json || '[]')) as string[],
    description: String(row.description),
    imageUrl: String(row.image_url || ''),
    artworkKey: String(row.artwork_key || ''),
    isFeatured: Boolean(row.is_featured),
    isNewArrival: Boolean(row.is_new_arrival),
    createdAt: String(row.created_at),
  };
}

function mapOrder(row: Record<string, unknown>): Order {
  return {
    id: Number(row.id),
    orderNumber: String(row.order_number),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    customerEmail: String(row.customer_email || ''),
    shippingAddress: String(row.shipping_address),
    city: String(row.city),
    paymentMethod: row.payment_method as Order['paymentMethod'],
    paymentReference: String(row.payment_reference || ''),
    promoCode: String(row.promo_code || ''),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount || 0),
    shippingFee: Number(row.shipping_fee || 0),
    totalAmount: Number(row.total_amount),
    status: row.status as OrderStatus,
    notes: String(row.notes || ''),
    items: JSON.parse(String(row.items_json || '[]')) as OrderItem[],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapBranch(row: Record<string, unknown>): Branch {
  return {
    id: Number(row.id),
    name: String(row.name),
    city: String(row.city),
    address: String(row.address),
    phone: String(row.phone),
    hours: String(row.hours),
    mapsUrl: String(row.maps_url),
    hasTailoring: Boolean(row.has_tailoring),
    isFlagship: Boolean(row.is_flagship),
  };
}

function mapCatalogue(row: Record<string, unknown>): CatalogueItem {
  return {
    id: Number(row.id),
    title: String(row.title),
    code: String(row.code),
    category: row.category as 'suiting' | 'shirting',
    season: String(row.season),
    composition: String(row.composition),
    weightGsm: String(row.weight_gsm),
    colorHex: String(row.color_hex),
    patternType: row.pattern_type as CatalogueItem['patternType'],
    pricePerMeter: Number(row.price_per_meter),
    description: String(row.description),
    imageUrl: String(row.image_url || ''),
  };
}

function mapReview(row: Record<string, unknown>): CustomerReview {
  return {
    id: Number(row.id),
    customerName: String(row.customer_name),
    customerCity: String(row.customer_city),
    productId:
      row.product_id !== null && row.product_id !== undefined ? Number(row.product_id) : null,
    productName: String(row.product_name || ''),
    rating: Number(row.rating),
    title: String(row.title),
    comment: String(row.comment),
    isPublished: Boolean(row.is_published),
    createdAt: String(row.created_at),
  };
}

function setSiteSettingValue(key: string, value: string): void {
  db.prepare(
    'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

function getSiteSettingValue(key: string): string {
  const row = db.prepare('SELECT value FROM site_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? String(row.value || '') : '';
}

export function markLocalAdminEdit(): string {
  const now = new Date().toISOString();
  setSiteSettingValue('local_edit_at', now);
  return now;
}

export function markCloudSynced(syncedAtIso?: string): string {
  const now = syncedAtIso || new Date().toISOString();
  setSiteSettingValue('cloud_synced_at', now);
  return now;
}

export function getSyncMetadata(): {
  localEditAt: string;
  cloudSyncedAt: string;
  hasUnsyncedLocalEdits: boolean;
} {
  const localEditAt = getSiteSettingValue('local_edit_at');
  const cloudSyncedAt = getSiteSettingValue('cloud_synced_at');
  const localMs = localEditAt ? Date.parse(localEditAt) : 0;
  const syncedMs = cloudSyncedAt ? Date.parse(cloudSyncedAt) : 0;
  const hasUnsyncedLocalEdits = Boolean(localMs > 0 && localMs > syncedMs);
  return {
    localEditAt,
    cloudSyncedAt,
    hasUnsyncedLocalEdits,
  };
}

export function getSiteSettings(): SiteSettings {
  const row = db.prepare('SELECT value FROM site_settings WHERE key = ?').get('main') as
    | { value: string }
    | undefined;
  if (!row) return DEFAULT_SITE_SETTINGS;
  try {
    return { ...DEFAULT_SITE_SETTINGS, ...(JSON.parse(row.value) as Partial<SiteSettings>) };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export function updateSiteSettings(settings: SiteSettings): SiteSettings {
  const merged: SiteSettings = { ...DEFAULT_SITE_SETTINGS, ...settings };
  setSiteSettingValue('main', JSON.stringify(merged));
  markLocalAdminEdit();
  return merged;
}

export function listCategories(): CategoryItem[] {
  return db
    .prepare('SELECT * FROM categories ORDER BY display_order ASC, id ASC')
    .all()
    .map(mapCategory);
}

export function createCategory(input: Omit<CategoryItem, 'id'>): CategoryItem {
  const res = db
    .prepare(
      'INSERT INTO categories (name, slug, subtitle, description, image_url, display_order) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      input.name,
      input.slug,
      input.subtitle,
      input.description,
      input.imageUrl,
      input.displayOrder
    );
  markLocalAdminEdit();
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return mapCategory(row);
}

export function updateCategory(
  id: number,
  input: Partial<Omit<CategoryItem, 'id'>>
): CategoryItem | null {
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!row) return null;
  const next = { ...mapCategory(row), ...input };
  db.prepare(
    'UPDATE categories SET name = ?, slug = ?, subtitle = ?, description = ?, image_url = ?, display_order = ? WHERE id = ?'
  ).run(next.name, next.slug, next.subtitle, next.description, next.imageUrl, next.displayOrder, id);
  markLocalAdminEdit();
  return mapCategory(db.prepare('SELECT * FROM categories WHERE id = ?').get(id)!);
}

export function deleteCategory(id: number): boolean {
  const res = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (Number(res.changes) > 0) {
    markLocalAdminEdit();
    return true;
  }
  return false;
}

export function listProducts(): Product[] {
  const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  return rows.map(mapProduct);
}

export function getProductById(id: number): Product | null {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  return row ? mapProduct(row) : null;
}

export function createProduct(input: Omit<Product, 'id' | 'createdAt'>): Product {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO products (
        name, subtitle, slug, sku, category, price, discount_price, stock,
        fabric_type, sizes_json, description, image_url, artwork_key,
        is_featured, is_new_arrival, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.name,
      input.subtitle,
      input.slug,
      input.sku,
      input.category,
      input.price,
      input.discountPrice,
      input.stock,
      input.fabricType,
      JSON.stringify(input.sizes),
      input.description,
      input.imageUrl,
      input.artworkKey,
      input.isFeatured ? 1 : 0,
      input.isNewArrival ? 1 : 0,
      now
    );
  markLocalAdminEdit();
  return getProductById(Number(res.lastInsertRowid))!;
}

export function updateProduct(
  id: number,
  input: Partial<Omit<Product, 'id' | 'createdAt'>>
): Product | null {
  const existing = getProductById(id);
  if (!existing) return null;
  const next = { ...existing, ...input };
  db.prepare(
    `UPDATE products SET
      name = ?, subtitle = ?, slug = ?, sku = ?, category = ?, price = ?, discount_price = ?,
      stock = ?, fabric_type = ?, sizes_json = ?, description = ?, image_url = ?, artwork_key = ?,
      is_featured = ?, is_new_arrival = ?
     WHERE id = ?`
  ).run(
    next.name,
    next.subtitle,
    next.slug,
    next.sku,
    next.category,
    next.price,
    next.discountPrice,
    next.stock,
    next.fabricType,
    JSON.stringify(next.sizes),
    next.description,
    next.imageUrl,
    next.artworkKey,
    next.isFeatured ? 1 : 0,
    next.isNewArrival ? 1 : 0,
    id
  );
  markLocalAdminEdit();
  return getProductById(id);
}

export function deleteProduct(id: number): boolean {
  const res = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (Number(res.changes) > 0) {
    markLocalAdminEdit();
    return true;
  }
  return false;
}

export function listOrders(): Order[] {
  const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  return rows.map(mapOrder);
}

export function getOrderById(id: number): Order | null {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  return row ? mapOrder(row) : null;
}

export function lookupOrder(orderNumber: string, phone: string): Order | null {
  const cleanNumber = orderNumber.trim().toUpperCase();
  const cleanPhone = phone.replace(/\D/g, '').slice(-8);
  const rows = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').all(cleanNumber);
  for (const row of rows) {
    const order = mapOrder(row);
    const storedDigits = order.customerPhone.replace(/\D/g, '');
    if (!cleanPhone || storedDigits.endsWith(cleanPhone)) {
      return order;
    }
  }
  return null;
}

export function createOrder(payload: {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  city: string;
  paymentMethod: Order['paymentMethod'];
  paymentReference: string;
  promoCode: string;
  notes: string;
  items: { productId: number; size: string; quantity: number; tailoringNote?: string }[];
}): { order?: Order; error?: string } {
  if (!payload.items || payload.items.length === 0) {
    return { error: 'Cart is empty.' };
  }

  let subtotal = 0;
  const resolvedItems: OrderItem[] = [];

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const reqItem of payload.items) {
      const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
      const product = getProductById(Number(reqItem.productId));
      if (!product) {
        db.exec('ROLLBACK;');
        return { error: `Product #${reqItem.productId} not found.` };
      }
      if (product.stock < qty) {
        db.exec('ROLLBACK;');
        return { error: `Insufficient stock for ${product.name} (${product.stock} available).` };
      }
      const unitPrice = product.discountPrice ?? product.price;
      subtotal += unitPrice * qty;
      resolvedItems.push({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        size: reqItem.size || product.sizes[0] || 'Standard',
        quantity: qty,
        unitPrice,
        tailoringNote: reqItem.tailoringNote || '',
      });
      db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, product.id);
    }

    let discountAmount = 0;
    let appliedPromo = '';
    if (payload.promoCode.trim()) {
      const promo = db
        .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ? AND active = 1')
        .get(payload.promoCode.trim().toUpperCase()) as
        | { code: string; discount_percent: number; min_order_amount: number }
        | undefined;
      if (promo && subtotal >= promo.min_order_amount) {
        discountAmount = Math.round((subtotal * promo.discount_percent) / 100);
        appliedPromo = promo.code;
      }
    }

    const netAfterDiscount = Math.max(0, subtotal - discountAmount);
    const shippingFee = netAfterDiscount >= 5000 ? 0 : 120;
    const totalAmount = netAfterDiscount + shippingFee;

    const countRow = db.prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM orders').get() as {
      maxId: number;
    };
    const nextNum = 1001 + Number(countRow.maxId);
    const orderNumber = `MCS-${nextNum}`;
    const now = new Date().toISOString();

    const hasCustomTailoring = resolvedItems.some((item) =>
      item.size.toLowerCase().includes('tailoring')
    );

    const res = db
      .prepare(
        `INSERT INTO orders (
          order_number, customer_name, customer_phone, customer_email,
          shipping_address, city, payment_method, payment_reference, promo_code,
          subtotal, discount_amount, shipping_fee, total_amount, status, notes, items_json,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderNumber,
        payload.customerName,
        payload.customerPhone,
        payload.customerEmail || '',
        payload.shippingAddress,
        payload.city,
        payload.paymentMethod,
        payload.paymentReference || '',
        appliedPromo,
        subtotal,
        discountAmount,
        shippingFee,
        totalAmount,
        hasCustomTailoring ? 'Tailoring' : 'Pending',
        payload.notes || '',
        JSON.stringify(resolvedItems),
        now,
        now
      );

    db.exec('COMMIT;');
    return { order: getOrderById(Number(res.lastInsertRowid))! };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function updateOrderStatus(id: number, status: OrderStatus, notes?: string): Order | null {
  const existing = getOrderById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare('UPDATE orders SET status = ?, notes = ?, updated_at = ? WHERE id = ?').run(
    status,
    notes !== undefined ? notes : existing.notes,
    now,
    id
  );
  return getOrderById(id);
}

export function listBranches(): Branch[] {
  return db.prepare('SELECT * FROM branches ORDER BY is_flagship DESC, id ASC').all().map(mapBranch);
}

export function createBranch(input: Omit<Branch, 'id'>): Branch {
  const res = db
    .prepare(
      `INSERT INTO branches (name, city, address, phone, hours, maps_url, has_tailoring, is_flagship)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.name,
      input.city,
      input.address,
      input.phone,
      input.hours,
      input.mapsUrl,
      input.hasTailoring ? 1 : 0,
      input.isFlagship ? 1 : 0
    );
  markLocalAdminEdit();
  const row = db.prepare('SELECT * FROM branches WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return mapBranch(row);
}

export function updateBranch(id: number, input: Partial<Omit<Branch, 'id'>>): Branch | null {
  const row = db.prepare('SELECT * FROM branches WHERE id = ?').get(id);
  if (!row) return null;
  const existing = mapBranch(row);
  const next = { ...existing, ...input };
  db.prepare(
    `UPDATE branches SET name = ?, city = ?, address = ?, phone = ?, hours = ?, maps_url = ?, has_tailoring = ?, is_flagship = ? WHERE id = ?`
  ).run(
    next.name,
    next.city,
    next.address,
    next.phone,
    next.hours,
    next.mapsUrl,
    next.hasTailoring ? 1 : 0,
    next.isFlagship ? 1 : 0,
    id
  );
  markLocalAdminEdit();
  const updated = db.prepare('SELECT * FROM branches WHERE id = ?').get(id)!;
  return mapBranch(updated);
}

export function deleteBranch(id: number): boolean {
  const res = db.prepare('DELETE FROM branches WHERE id = ?').run(id);
  if (Number(res.changes) > 0) {
    markLocalAdminEdit();
    return true;
  }
  return false;
}

export function listCatalogue(): CatalogueItem[] {
  return db.prepare('SELECT * FROM catalogue_items ORDER BY id ASC').all().map(mapCatalogue);
}

export function createCatalogueItem(input: Omit<CatalogueItem, 'id'>): CatalogueItem {
  const res = db
    .prepare(
      `INSERT INTO catalogue_items (
        title, code, category, season, composition, weight_gsm, color_hex,
        pattern_type, price_per_meter, description, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.title,
      input.code,
      input.category,
      input.season,
      input.composition,
      input.weightGsm,
      input.colorHex,
      input.patternType,
      input.pricePerMeter,
      input.description,
      input.imageUrl
    );
  markLocalAdminEdit();
  const row = db
    .prepare('SELECT * FROM catalogue_items WHERE id = ?')
    .get(Number(res.lastInsertRowid))!;
  return mapCatalogue(row);
}

export function updateCatalogueItem(
  id: number,
  input: Partial<Omit<CatalogueItem, 'id'>>
): CatalogueItem | null {
  const row = db.prepare('SELECT * FROM catalogue_items WHERE id = ?').get(id);
  if (!row) return null;
  const next = { ...mapCatalogue(row), ...input };
  db.prepare(
    `UPDATE catalogue_items SET
      title = ?, code = ?, category = ?, season = ?, composition = ?, weight_gsm = ?,
      color_hex = ?, pattern_type = ?, price_per_meter = ?, description = ?, image_url = ?
     WHERE id = ?`
  ).run(
    next.title,
    next.code,
    next.category,
    next.season,
    next.composition,
    next.weightGsm,
    next.colorHex,
    next.patternType,
    next.pricePerMeter,
    next.description,
    next.imageUrl,
    id
  );
  markLocalAdminEdit();
  return mapCatalogue(db.prepare('SELECT * FROM catalogue_items WHERE id = ?').get(id)!);
}

export function deleteCatalogueItem(id: number): boolean {
  const res = db.prepare('DELETE FROM catalogue_items WHERE id = ?').run(id);
  if (Number(res.changes) > 0) {
    markLocalAdminEdit();
    return true;
  }
  return false;
}

export function listPromoCodes(): PromoCode[] {
  return db
    .prepare('SELECT * FROM promo_codes ORDER BY id DESC')
    .all()
    .map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      discountPercent: Number(r.discount_percent),
      minOrderAmount: Number(r.min_order_amount),
      active: Boolean(r.active),
    }));
}

export function validatePromoCode(code: string, subtotal: number): PromoCode | null {
  const row = db
    .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ? AND active = 1')
    .get(code.trim().toUpperCase());
  if (!row) return null;
  const promo: PromoCode = {
    id: Number(row.id),
    code: String(row.code),
    discountPercent: Number(row.discount_percent),
    minOrderAmount: Number(row.min_order_amount),
    active: Boolean(row.active),
  };
  if (subtotal < promo.minOrderAmount) return null;
  return promo;
}

export function createPromoCode(input: Omit<PromoCode, 'id'>): PromoCode {
  const res = db
    .prepare(
      'INSERT INTO promo_codes (code, discount_percent, min_order_amount, active) VALUES (?, ?, ?, ?)'
    )
    .run(
      input.code.trim().toUpperCase(),
      input.discountPercent,
      input.minOrderAmount,
      input.active ? 1 : 0
    );
  const row = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return {
    id: Number(row.id),
    code: String(row.code),
    discountPercent: Number(row.discount_percent),
    minOrderAmount: Number(row.min_order_amount),
    active: Boolean(row.active),
  };
}

export function togglePromoCode(id: number, active: boolean): PromoCode | null {
  const res = db.prepare('UPDATE promo_codes SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
  if (Number(res.changes) === 0) return null;
  const row = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id)!;
  return {
    id: Number(row.id),
    code: String(row.code),
    discountPercent: Number(row.discount_percent),
    minOrderAmount: Number(row.min_order_amount),
    active: Boolean(row.active),
  };
}

export function deletePromoCode(id: number): boolean {
  const res = db.prepare('DELETE FROM promo_codes WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function createInquiry(input: {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): Inquiry {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      'INSERT INTO inquiries (name, email, phone, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(input.name, input.email, input.phone, input.subject, input.message, 'New', now);
  const row = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone),
    subject: String(row.subject),
    message: String(row.message),
    status: row.status as 'New' | 'Resolved',
    createdAt: String(row.created_at),
  };
}

export function listInquiries(): Inquiry[] {
  return db
    .prepare('SELECT * FROM inquiries ORDER BY id DESC')
    .all()
    .map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      email: String(r.email),
      phone: String(r.phone),
      subject: String(r.subject),
      message: String(r.message),
      status: r.status as 'New' | 'Resolved',
      createdAt: String(r.created_at),
    }));
}

export function updateInquiryStatus(id: number, status: 'New' | 'Resolved'): boolean {
  const res = db.prepare('UPDATE inquiries SET status = ? WHERE id = ?').run(status, id);
  return Number(res.changes) > 0;
}

export function addNewsletterSubscriber(email: string): { subscribed: boolean; alreadyExists: boolean } {
  const clean = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM newsletter_subscribers WHERE email = ?').get(clean);
  if (existing) return { subscribed: true, alreadyExists: true };
  db.prepare('INSERT INTO newsletter_subscribers (email, created_at) VALUES (?, ?)').run(
    clean,
    new Date().toISOString()
  );
  return { subscribed: true, alreadyExists: false };
}

export function listSubscribers(): NewsletterSubscriber[] {
  return db
    .prepare('SELECT * FROM newsletter_subscribers ORDER BY id DESC')
    .all()
    .map((r) => ({
      id: Number(r.id),
      email: String(r.email),
      createdAt: String(r.created_at),
    }));
}

export function listReviews(publishedOnly = false): CustomerReview[] {
  const sql = publishedOnly
    ? 'SELECT * FROM reviews WHERE is_published = 1 ORDER BY id DESC'
    : 'SELECT * FROM reviews ORDER BY id DESC';
  return db.prepare(sql).all().map(mapReview);
}

export function createReview(input: {
  customerName: string;
  customerCity: string;
  productId: number | null;
  productName: string;
  rating: number;
  title: string;
  comment: string;
}): CustomerReview {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO reviews (
        customer_name, customer_city, product_id, product_name,
        rating, title, comment, is_published, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      input.customerName,
      input.customerCity,
      input.productId,
      input.productName,
      input.rating,
      input.title,
      input.comment,
      now
    );
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return mapReview(row);
}

export function toggleReviewPublished(id: number, isPublished: boolean): CustomerReview | null {
  const res = db
    .prepare('UPDATE reviews SET is_published = ? WHERE id = ?')
    .run(isPublished ? 1 : 0, id);
  if (Number(res.changes) === 0) return null;
  return mapReview(db.prepare('SELECT * FROM reviews WHERE id = ?').get(id)!);
}

export function deleteReview(id: number): boolean {
  const res = db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getDashboardMetrics(): DashboardMetrics {
  const orders = listOrders();
  const products = listProducts();
  const totalRevenue = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Processing'
  ).length;
  const tailoringOrders = orders.filter((o) => o.status === 'Tailoring').length;
  const lowStockProducts = products.filter((p) => p.stock <= 5);
  const totalSubscribers = (
    db.prepare('SELECT COUNT(*) as c FROM newsletter_subscribers').get() as { c: number }
  ).c;
  const unreadInquiries = (
    db.prepare("SELECT COUNT(*) as c FROM inquiries WHERE status = 'New'").get() as { c: number }
  ).c;
  const totalReviews = (db.prepare('SELECT COUNT(*) as c FROM reviews').get() as { c: number }).c;

  return {
    totalRevenue,
    totalOrders: orders.length,
    pendingOrders,
    tailoringOrders,
    lowStockProducts,
    recentOrders: orders.slice(0, 8),
    totalProducts: products.length,
    totalSubscribers,
    unreadInquiries,
    totalReviews,
  };
}

export interface AdminCredentialRecord {
  username: string;
  password_hash: string;
  salt: string;
  is_permanent: number;
  created_at: string;
  updated_at: string;
}

export function getAdminCredential(): AdminCredentialRecord | undefined {
  return db
    .prepare(
      'SELECT username, password_hash, salt, is_permanent, created_at, updated_at FROM admin_credentials WHERE id = 1'
    )
    .get() as AdminCredentialRecord | undefined;
}

export function hasPermanentAdminCredential(): boolean {
  const row = getAdminCredential();
  return Boolean(row && row.is_permanent === 1 && row.username.trim().length > 0);
}

export function savePermanentAdminCredential(
  username: string,
  passwordHash: string,
  salt: string
): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO admin_credentials (id, username, password_hash, salt, is_permanent, created_at, updated_at)
     VALUES (1, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       username = excluded.username,
       password_hash = excluded.password_hash,
       salt = excluded.salt,
       is_permanent = 1,
       updated_at = excluded.updated_at`
  ).run(username, passwordHash, salt, now, now);
}

export function claimInitialAdminCredentialIfUnset(
  username: string,
  passwordHash: string,
  salt: string
): boolean {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT is_permanent, username FROM admin_credentials WHERE id = 1')
      .get() as { is_permanent: number; username: string } | undefined;
    if (existing && existing.is_permanent === 1 && existing.username.trim().length > 0) {
      db.exec('ROLLBACK;');
      return false;
    }
    db.prepare(
      `INSERT INTO admin_credentials (id, username, password_hash, salt, is_permanent, created_at, updated_at)
       VALUES (1, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         username = excluded.username,
         password_hash = excluded.password_hash,
         salt = excluded.salt,
         is_permanent = 1,
         updated_at = excluded.updated_at`
    ).run(username, passwordHash, salt, now, now);
    db.exec('COMMIT;');
    return true;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}
