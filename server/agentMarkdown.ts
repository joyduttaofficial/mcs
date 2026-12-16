// Markdown versions of the public pages, served when an agent sends
// `Accept: text/markdown`. Prices are deliberately left out: the store is
// inquiry-based and confirms prices in the showroom.
import type { Request } from 'express';
import {
  getSiteSettings,
  listBranches,
  listCatalogue,
  listCategories,
  listProducts,
} from './db.ts';
import {
  legalDocToMarkdown,
  privacyPolicy,
  termsOfUse,
  type LegalContact,
} from '../src/lib/legalContent.ts';
import type { SeoRoute } from '../src/lib/seoMeta.ts';

/** True when the client prefers Markdown over HTML (RFC 9110 q-values). */
export function wantsMarkdown(req: Request): boolean {
  const accept = String(req.headers.accept || '');
  if (!/text\/markdown/i.test(accept)) return false;
  const q = (type: string): number => {
    for (const part of accept.split(',')) {
      const [mt, ...params] = part.trim().split(';');
      if (mt.trim().toLowerCase() !== type) continue;
      const qp = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return qp ? Number(qp.slice(2)) || 0 : 1;
    }
    return -1;
  };
  const md = q('text/markdown');
  const html = Math.max(q('text/html'), q('application/xhtml+xml'));
  return md > 0 && md >= html;
}

function contact(): LegalContact & { hours: string; whatsapp: string } {
  const s = getSiteSettings();
  return {
    brand: s.brandName || 'Modern Cloth Store',
    address: s.hqAddress || 'H. M. M. Road, Jashore 7400, Bangladesh',
    phone: s.supportPhone || '+880 1711157698',
    email: s.contactEmail || 'modernclothstore1983@gmail.com',
    hours: s.showroomHours || 'Saturday – Thursday: 10:00 AM – 10:00 PM',
    whatsapp: s.whatsappPhone || s.supportPhone || '',
  };
}

function footer(origin: string): string {
  const c = contact();
  return [
    '---',
    `**${c.brand}** · ${c.address} · ${c.hours}`,
    `Phone: ${c.phone}${c.whatsapp ? ` · WhatsApp: ${c.whatsapp}` : ''} · Email: ${c.email}`,
    '',
    `Pages: [Home](${origin}/) · [Shop](${origin}/shop) · [About](${origin}/about) · [Contact](${origin}/contact) · [Privacy](${origin}/privacy) · [Terms](${origin}/terms)`,
    `Full site summary for agents: ${origin}/llms.txt · Sitemap: ${origin}/sitemap.xml`,
  ].join('\n');
}

function productLine(origin: string, p: ReturnType<typeof listProducts>[number]): string {
  const bits = [p.fabricType, p.subtitle].filter(Boolean).join(' — ');
  return `- [${p.name}](${origin}/product/${encodeURIComponent(p.slug)})${bits ? `: ${bits}` : ''}`;
}

function categoryName(slug: string): string {
  return listCategories().find((c) => c.slug === slug)?.name || slug;
}

export function notFoundMarkdown(origin: string, path: string): string {
  return [
    '# 404 — Page not found',
    '',
    `There is no page at \`${path}\` on ${contact().brand}'s website.`,
    '',
    `- Browse all pages in the sitemap: ${origin}/sitemap.xml`,
    `- Read the site summary for agents: ${origin}/llms.txt`,
    `- Product catalogue: ${origin}/shop`,
    '',
    footer(origin),
  ].join('\n');
}

/** Returns Markdown for a page, or null when the page does not exist. */
export function pageMarkdown(route: SeoRoute, cleanPath: string, origin: string): string | null {
  const s = getSiteSettings();
  const c = contact();
  const products = listProducts();

  switch (route) {
    case 'home':
      return [
        `# ${c.brand} — Saree, Three Piece & Fabric Shop in Jashore`,
        '',
        `> ${s.tagline || "Jashore's trusted cloth store since 1983."}`,
        '',
        s.heroSubtitle || '',
        '',
        `${c.brand} is a family-run fabric and clothing showroom on ${c.address}. It sells sarees (Jamdani, silk, Katan), unstitched three piece sets, panjabis, suit and shirt fabrics and ready-to-wear family fashion, with bespoke tailoring. The website is a showcase: there is no online checkout. Customers send an inquiry, call or WhatsApp, or visit the showroom; prices are confirmed in person.`,
        '',
        '## Collections',
        ...listCategories().map((cat) => `- **${cat.name}**: ${cat.subtitle || cat.description}`),
        '',
        '## Featured products',
        ...products.filter((p) => p.isFeatured).slice(0, 8).map((p) => productLine(origin, p)),
        '',
        '## Visit or contact',
        `- Address: ${c.address}`,
        `- Hours: ${c.hours}`,
        `- Phone: ${c.phone}`,
        `- Email: ${c.email}`,
        '',
        footer(origin),
      ].join('\n');

    case 'shop':
    case 'new-arrivals': {
      const list = route === 'new-arrivals' ? products.filter((p) => p.isNewArrival) : products;
      const groups = new Map<string, typeof list>();
      for (const p of list) groups.set(p.category, [...(groups.get(p.category) || []), p]);
      return [
        route === 'new-arrivals' ? `# New Arrivals — ${c.brand}` : `# All Collections — ${c.brand}`,
        '',
        `${list.length} products. Ask about availability and price by phone, WhatsApp or the contact form.`,
        '',
        ...[...groups].flatMap(([cat, items]) => [
          `## ${categoryName(cat)}`,
          ...items.map((p) => productLine(origin, p)),
          '',
        ]),
        footer(origin),
      ].join('\n');
    }

    case 'product': {
      const slug = decodeURIComponent(cleanPath.replace(/^\/product\/?/, '').trim());
      const p = products.find((x) => x.slug === slug || String(x.id) === slug);
      if (!p) return null;
      return [
        `# ${p.name}`,
        '',
        p.subtitle ? `_${p.subtitle}_` : '',
        '',
        p.description,
        '',
        `- Category: ${categoryName(p.category)}`,
        `- Fabric / material: ${p.fabricType}`,
        `- Reference (SKU): ${p.sku}`,
        ...(p.sizes?.length ? [`- Sizes / formats: ${p.sizes.join(', ')}`] : []),
        `- Availability: ${p.stock > 0 ? 'Available in the showroom' : 'Currently unavailable — ask about restocking'}`,
        '',
        `To buy or ask about price: call ${c.phone}, email ${c.email}, or send an inquiry at ${origin}/contact.`,
        '',
        footer(origin),
      ].join('\n');
    }

    case 'catalogue':
      return [
        `# Fabric Archive & Swatch Book — ${c.brand}`,
        '',
        'Suiting and shirting fabrics with composition, weight and weave.',
        '',
        ...listCatalogue().map(
          (f) =>
            `- **${f.title}** (${f.code}) — ${f.category}, ${f.composition}, ${f.weightGsm} GSM, ${f.patternType}${f.season ? `, ${f.season}` : ''}. ${f.description}`
        ),
        '',
        footer(origin),
      ].join('\n');

    case 'branches':
      return [
        `# Showrooms & Branches — ${c.brand}`,
        '',
        ...listBranches().flatMap((b) => [
          `## ${b.name}${b.isFlagship ? ' (flagship)' : ''}`,
          `- Address: ${b.address}, ${b.city}`,
          `- Hours: ${b.hours}`,
          `- Phone: ${b.phone}`,
          ...(b.hasTailoring ? ['- Bespoke tailoring desk available'] : []),
          ...(b.mapsUrl ? [`- Map: ${b.mapsUrl}`] : []),
          '',
        ]),
        footer(origin),
      ].join('\n');

    case 'about':
      return [
        `# About ${c.brand}`,
        '',
        s.aboutHeroHeadline || '',
        '',
        ...(s.aboutStoryParagraphs?.length ? s.aboutStoryParagraphs : [s.aboutCopy || '']).flatMap((p) => [p, '']),
        footer(origin),
      ].join('\n');

    case 'contact':
      return [
        `# Contact ${c.brand}`,
        '',
        'For tailoring appointments, fabric and saree inquiries, bridal and bulk orders:',
        '',
        `- Phone: ${c.phone}`,
        ...(c.whatsapp ? [`- WhatsApp: ${c.whatsapp}`] : []),
        `- Email: ${c.email}`,
        `- Showroom: ${c.address}`,
        `- Hours: ${c.hours}`,
        '',
        `Or use the inquiry form on ${origin}/contact (name, phone, email, subject and message).`,
        '',
        footer(origin),
      ].join('\n');

    case 'privacy':
      return `${legalDocToMarkdown(privacyPolicy(c))}\n${footer(origin)}`;
    case 'terms':
      return `${legalDocToMarkdown(termsOfUse(c))}\n${footer(origin)}`;

    case 'admin':
    default:
      return null;
  }
}
