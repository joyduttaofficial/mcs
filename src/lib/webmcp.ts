// WebMCP: expose read-only tools to AI agents running in the visitor's browser
// (navigator.modelContext). Browsers without WebMCP skip this silently.

interface WebMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<{ content: { type: 'text'; text: string }[] }>;
}

interface ModelContext {
  registerTool?: (tool: WebMcpTool) => unknown;
  provideContext?: (ctx: { tools: WebMcpTool[] }) => unknown;
}

interface PublicProduct {
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  fabricType: string;
  category: string;
  stock: number;
}

const asText = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] });

async function fetchProducts(): Promise<PublicProduct[]> {
  const res = await fetch('/api/products', { headers: { Accept: 'application/json' } });
  const data = await res.json();
  return Array.isArray(data) ? data : data.products || [];
}

const productInfo = (p: PublicProduct) => ({
  name: p.name,
  slug: p.slug,
  fabric: p.fabricType,
  category: p.category,
  subtitle: p.subtitle,
  available: p.stock > 0,
  url: `${location.origin}/product/${encodeURIComponent(p.slug)}`,
});

const TOOLS: WebMcpTool[] = [
  {
    name: 'search_products',
    description:
      'Search this store’s sarees, three piece sets, panjabis, suiting/shirting fabrics and ready-to-wear by keyword. Prices are not listed online.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords, e.g. "jamdani saree".' },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
    annotations: { readOnlyHint: true },
    async execute(args) {
      const words = String(args.query || '').toLowerCase().split(/\s+/).filter(Boolean);
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
      const results = (await fetchProducts())
        .filter((p) =>
          words.every((w) =>
            [p.name, p.subtitle, p.description, p.fabricType, p.category].join(' ').toLowerCase().includes(w)
          )
        )
        .slice(0, limit)
        .map(productInfo);
      return asText({ results });
    },
  },
  {
    name: 'get_store_info',
    description: 'Showroom address, opening hours, phone, WhatsApp and email for Modern Cloth Store, Jashore.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    async execute() {
      const res = await fetch('/api/storefront', { headers: { Accept: 'application/json' } });
      const s = (await res.json())?.settings || {};
      return asText({
        name: s.brandName,
        address: s.hqAddress,
        hours: s.showroomHours,
        phone: s.supportPhone,
        whatsapp: s.whatsappPhone,
        email: s.contactEmail,
        onlineCheckout: false,
      });
    },
  },
  {
    name: 'open_page',
    description: 'Open a page of this website: home, shop, new-arrivals, catalogue, branches, about, contact, privacy, terms, or a product by slug.',
    inputSchema: {
      type: 'object',
      properties: {
        page: {
          type: 'string',
          enum: ['home', 'shop', 'new-arrivals', 'catalogue', 'branches', 'about', 'contact', 'privacy', 'terms', 'product'],
        },
        slug: { type: 'string', description: 'Product slug, when page is "product".' },
      },
      required: ['page'],
    },
    async execute(args) {
      const page = String(args.page || 'home');
      const path =
        page === 'home' ? '/' : page === 'product' ? `/product/${encodeURIComponent(String(args.slug || ''))}` : `/${page}`;
      location.assign(path);
      return asText({ opened: `${location.origin}${path}` });
    },
  },
];

export function registerWebMcpTools(): void {
  const mc = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  if (!mc) return;
  try {
    if (typeof mc.registerTool === 'function') {
      for (const tool of TOOLS) mc.registerTool(tool);
    } else if (typeof mc.provideContext === 'function') {
      mc.provideContext({ tools: TOOLS });
    }
  } catch (err) {
    console.warn('WebMCP registration skipped:', err);
  }
}
