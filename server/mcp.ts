// Minimal, stateless, read-only MCP server (Streamable HTTP transport,
// JSON responses) so AI agents can look up the catalogue and store details.
// No tool writes data or exposes anything that is not already public.
import type { Request, Response } from 'express';
import { getSiteSettings, listBranches, listCategories, listProducts } from './db.ts';

export const MCP_SERVER_INFO = { name: 'modern-cloth-store', version: '1.0.0' };
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'search_products',
    description:
      'Search Modern Cloth Store (Jashore, Bangladesh) for sarees, three piece sets, panjabis, suiting and shirting fabrics, and ready-to-wear. Returns names, fabric, category and page URLs. Prices are not listed online; customers ask the showroom.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to match, e.g. "jamdani saree" or "egyptian cotton".' },
        category: { type: 'string', description: 'Optional category slug from get_store_info.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_product',
    description: 'Get full details of one product by its slug (from search_products).',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string' } },
      required: ['slug'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_store_info',
    description:
      'Get the showroom address, opening hours, phone, WhatsApp, email, branches and product categories of Modern Cloth Store.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

type Json = Record<string, unknown>;

function productSummary(origin: string, p: ReturnType<typeof listProducts>[number]) {
  return {
    name: p.name,
    slug: p.slug,
    category: p.category,
    fabric: p.fabricType,
    subtitle: p.subtitle,
    available: p.stock > 0,
    url: `${origin}/product/${encodeURIComponent(p.slug)}`,
  };
}

function callTool(name: string, args: Json, origin: string): Json {
  const text = (data: unknown) => ({
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  });

  if (name === 'search_products') {
    const words = String(args.query || '').toLowerCase().split(/\s+/).filter(Boolean);
    const category = String(args.category || '').toLowerCase();
    const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
    const results = listProducts()
      .filter((p) => !category || p.category.toLowerCase() === category)
      .filter((p) => {
        const hay = [p.name, p.subtitle, p.description, p.fabricType, p.category].join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .slice(0, limit)
      .map((p) => productSummary(origin, p));
    return text({ results });
  }

  if (name === 'get_product') {
    const slug = String(args.slug || '');
    const p = listProducts().find((x) => x.slug === slug || String(x.id) === slug);
    if (!p) return { ...text({ error: `No product with slug "${slug}".` }), isError: true };
    return text({
      ...productSummary(origin, p),
      description: p.description,
      sku: p.sku,
      sizes: p.sizes,
      howToBuy: 'Visit the showroom, call, WhatsApp, or send an inquiry at /contact. Prices are confirmed by the store.',
    });
  }

  if (name === 'get_store_info') {
    const s = getSiteSettings();
    return text({
      name: s.brandName,
      address: s.hqAddress,
      hours: s.showroomHours,
      phone: s.supportPhone,
      whatsapp: s.whatsappPhone,
      email: s.contactEmail,
      website: origin,
      onlineCheckout: false,
      categories: listCategories().map((c) => ({ slug: c.slug, name: c.name, subtitle: c.subtitle })),
      branches: listBranches().map((b) => ({ name: b.name, city: b.city, address: b.address, hours: b.hours, phone: b.phone })),
    });
  }

  return { ...text({ error: `Unknown tool "${name}".` }), isError: true };
}

function handleMessage(msg: Json, origin: string): Json | null {
  const id = msg.id as string | number | undefined;
  const method = String(msg.method || '');
  const params = (msg.params as Json) || {};
  const ok = (result: Json) => ({ jsonrpc: '2.0', id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

  if (id === undefined) return null; // notification: no response body

  switch (method) {
    case 'initialize': {
      const asked = String(params.protocolVersion || '');
      return ok({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: MCP_SERVER_INFO,
        instructions:
          'Read-only catalogue and store information for Modern Cloth Store, a fabric and clothing showroom in Jashore, Bangladesh. There is no online checkout.',
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS });
    case 'tools/call':
      return ok(callTool(String(params.name || ''), (params.arguments as Json) || {}, origin));
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

export function mcpHandler(origin: (req: Request) => string) {
  return (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Use POST with a JSON-RPC body.' } });
      return;
    }
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    const o = origin(req);
    if (Array.isArray(body)) {
      const out = body.map((m) => handleMessage(m as Json, o)).filter(Boolean);
      if (!out.length) return void res.status(202).end();
      res.json(out);
      return;
    }
    const reply = handleMessage(body as Json, o);
    if (!reply) return void res.status(202).end();
    res.json(reply);
  };
}

export function serverCard(origin: string) {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json',
    version: '1.0',
    protocolVersion: PROTOCOL_VERSIONS[0],
    serverInfo: {
      ...MCP_SERVER_INFO,
      title: 'Modern Cloth Store',
    },
    description:
      'Read-only catalogue and store information for Modern Cloth Store, a saree, three piece and fabric shop in Jashore, Bangladesh.',
    websiteUrl: origin,
    transport: { type: 'streamable-http', endpoint: `${origin}/mcp` },
    remotes: [{ type: 'streamable-http', url: `${origin}/mcp` }],
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false },
    tools: TOOLS.map(({ name, description }) => ({ name, description })),
  };
}
