// Shared page titles and descriptions, used by the server (initial HTML for
// crawlers) and the client (after navigation) so both always agree.
//
// Target keywords (local search, English + Bangla):
//   cloth store / cloth shop in Jashore (Jessore), fabric shop Jashore,
//   saree shop Jashore, three piece (3-piece) Jashore, panjabi, suit fabric,
//   shirt fabric price per meter, tailor in Jashore, "<product> price in Bangladesh",
//   যশোর কাপড়ের দোকান, শাড়ি, থ্রি পিস, পাঞ্জাবি, স্যুটের কাপড়.

export type SeoRoute =
  | 'home'
  | 'shop'
  | 'new-arrivals'
  | 'catalogue'
  | 'branches'
  | 'about'
  | 'contact'
  | 'product'
  | 'privacy'
  | 'terms'
  | 'admin';

export interface SeoProduct {
  name: string;
  description: string;
  fabricType: string;
  price: number;
  discountPrice?: number | null;
}

export interface SeoMeta {
  title: string;
  description: string;
}

function clip(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20))}…`;
}

export function getSeoMeta(
  route: SeoRoute,
  brand = 'Modern Cloth Store',
  product?: SeoProduct | null,
): SeoMeta {
  const year = new Date().getFullYear();
  switch (route) {
    case 'shop':
      return {
        title: `Shop Sarees, 3-Piece & Suit Fabric in Jashore | ${brand}`,
        description:
          'Shop sarees, unstitched three piece, panjabi, suit & shirt fabric and menswear in Jashore (Jessore). Authentic fabrics, fair prices, bespoke tailoring.',
      };
    case 'new-arrivals':
      return {
        title: `New Arrivals ${year}: Eid & Wedding Collection | ${brand}`,
        description: `New ${year} Eid, Puja & wedding collection in Jashore: festive Jamdani & silk sarees, designer three piece, panjabi and premium suiting fabrics.`,
      };
    case 'catalogue':
      return {
        title: `Suit & Shirt Fabric Price Per Meter, Jashore | ${brand}`,
        description:
          'Compare suit and shirt fabric prices per meter in Jashore: Egyptian cotton, Supima, Merino wool, linen and voile — weights, weaves and compositions.',
      };
    case 'branches':
      return {
        title: `Cloth Store Showroom in Jashore (Jessore) | ${brand}`,
        description:
          'Visit our cloth store showroom on H. M. M. Road, Jashore 7400. Open Saturday–Thursday, 10 AM–10 PM, for fabrics, sarees, ready-to-wear and tailoring.',
      };
    case 'about':
      return {
        title: `About Us: Jashore's Cloth Store Since 1983 | ${brand}`,
        description:
          "How Modern Cloth Store grew from a 1983 roadside stall founded by Mr. Bishanatha Dutta into Jashore's most trusted fabric and family fashion house.",
      };
    case 'contact':
      return {
        title: `Contact & Tailoring Appointments, Jashore | ${brand}`,
        description:
          'Call or WhatsApp Modern Cloth Store, Jashore, for tailoring appointments, fabric prices, bridal sarees and bulk or corporate orders.',
      };
    case 'privacy':
      return {
        title: `Privacy Policy | ${brand}`,
        description:
          'How Modern Cloth Store, Jashore, collects, uses and protects the information you share through inquiries, the newsletter and reviews.',
      };
    case 'terms':
      return {
        title: `Terms of Use | ${brand}`,
        description:
          'Terms for using the Modern Cloth Store website: a showcase of our Jashore showroom collections, inquiries, appointments and acceptable use.',
      };
    case 'product':
      if (product) {
        const base = product.description?.trim()
          ? product.description
          : `${product.name} — ${product.fabricType}.`;
        return {
          title: `${product.name} | ${brand} Jashore`,
          description: clip(`${product.name} (${product.fabricType}) at Modern Cloth Store, Jashore. ${base}`),
        };
      }
      return {
        title: `Fabric & Product Details | ${brand}`,
        description:
          'Fabric details, compositions and bespoke tailoring options at Modern Cloth Store, Jashore.',
      };
    case 'admin':
      return {
        title: `Storefront Admin | ${brand}`,
        description: 'Manage products, categories, branches, and media assets.',
      };
    case 'home':
    default:
      return {
        title: `${brand} Jashore | Saree, Three Piece & Fabric Shop`,
        description:
          "Jashore's trusted cloth store since 1983 (যশোরের কাপড়ের দোকান). Sarees, three piece, panjabi, suit & shirt fabrics and bespoke tailoring on H. M. M. Road.",
      };
  }
}

export function routeFromPath(pathname: string): SeoRoute | null {
  if (pathname === '/' || pathname === '') return 'home';
  const map: [string, SeoRoute][] = [
    ['/admin', 'admin'],
    ['/shop', 'shop'],
    ['/new-arrivals', 'new-arrivals'],
    ['/branches', 'branches'],
    ['/catalogue', 'catalogue'],
    ['/about', 'about'],
    ['/contact', 'contact'],
    ['/privacy', 'privacy'],
    ['/terms', 'terms'],
    ['/product', 'product'],
  ];
  for (const [prefix, route] of map) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return route;
  }
  return null; // unknown path
}
