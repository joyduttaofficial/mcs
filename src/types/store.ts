export type ProductCategory = string;

export type OrderStatus =
  | 'Pending'
  | 'Processing'
  | 'Tailoring'
  | 'Shipping'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod = 'COD' | 'bKash' | 'Nagad';

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  displayOrder: number;
}

export interface Product {
  id: number;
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
  isFeatured: boolean;
  isNewArrival: boolean;
  createdAt: string;
}

export interface OrderItem {
  productId: number;
  name: string;
  sku: string;
  size: string;
  quantity: number;
  unitPrice: number;
  tailoringNote?: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  city: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  promoCode: string;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  status: OrderStatus;
  notes: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: number;
  name: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  mapsUrl: string;
  hasTailoring: boolean;
  isFlagship: boolean;
}

export interface CatalogueItem {
  id: number;
  title: string;
  code: string;
  category: 'suiting' | 'shirting';
  season: string;
  composition: string;
  weightGsm: string;
  colorHex: string;
  patternType: 'solid' | 'pinstripe' | 'herringbone' | 'check' | 'twill' | 'oxford';
  pricePerMeter: number;
  description: string;
  imageUrl: string;
}

export interface CollectionCardConfig {
  id: string;
  title: string;
  category: ProductCategory;
  subtitle: string;
  imageUrl: string;
}

export interface ServiceHighlight {
  title: string;
  description: string;
  icon: 'truck' | 'refresh' | 'headset';
}

export interface ShopMilestone {
  year: string;
  title: string;
  description: string;
}

export interface LeadershipMember {
  id: string;
  name: string;
  role: string;
  tier: 'chairman' | 'director' | 'team';
  bio: string;
  photoUrl: string;
  sinceYear: string;
}

export interface WhyChoosePillar {
  title: string;
  description: string;
}

export interface StatMetric {
  value: string;
  label: string;
}

export interface CustomerReview {
  id: number;
  customerName: string;
  customerCity: string;
  productId: number | null;
  productName: string;
  rating: number;
  title: string;
  comment: string;
  isPublished: boolean;
  createdAt: string;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  logoUrl: string;
  logoHeightPx: number;
  showcaseOnlyMode: boolean;
  heroHeadline: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroImageUrl: string;
  serviceHighlights: ServiceHighlight[];
  collections: CollectionCardConfig[];
  saleSectionTitle: string;
  saleHeadline: string;
  saleDescription: string;
  saleCtaText: string;
  salePromoCode: string;
  saleImageUrl: string;
  aboutHeroImageUrl?: string;
  shopBannerImageUrl?: string;
  contactHeroImageUrl?: string;
  footerPromoTitle: string;
  footerPromoImageUrl: string;
  aboutHeroHeadline: string;
  aboutHeroSubheadline: string;
  aboutStoryTitle: string;
  aboutStoryParagraphs: string[];
  aboutCopy: string;
  historyHeadline: string;
  historyIntro: string;
  milestones: ShopMilestone[];
  leadershipTeam: LeadershipMember[];
  whyChooseUs: WhyChoosePillar[];
  aboutStats: StatMetric[];
  tailoringSteps: { step: string; title: string; detail: string }[];
  hqAddress: string;
  supportPhone: string;
  whatsappPhone: string;
  showroomHours: string;
  contactEmail: string;
  copyrightText: string;
  exchangePolicyText: string;
}

export interface PromoCode {
  id: number;
  code: string;
  discountPercent: number;
  minOrderAmount: number;
  active: boolean;
}

export interface Inquiry {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'New' | 'Resolved';
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: number;
  email: string;
  createdAt: string;
}

export interface CartItem {
  product: Product;
  size: string;
  quantity: number;
  tailoringNote?: string;
}

export interface DashboardMetrics {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  tailoringOrders: number;
  lowStockProducts: Product[];
  recentOrders: Order[];
  totalProducts: number;
  totalSubscribers: number;
  unreadInquiries: number;
  totalReviews: number;
}
