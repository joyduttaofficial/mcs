/*
 * WebMCP: read-only tools for AI agents running in the visitor's browser.
 * Loaded as a standalone script (not part of the app bundle) so tools are
 * registered on page load even if the app itself fails to start.
 * Browsers without navigator.modelContext ignore this file.
 */
(function () {
  'use strict';

  var asText = function (data) {
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  };

  var getJson = function (path) {
    return fetch(path, { headers: { Accept: 'application/json' } }).then(function (res) {
      if (!res.ok) throw new Error(path + ' returned ' + res.status);
      return res.json();
    });
  };

  var productInfo = function (p) {
    return {
      name: p.name,
      slug: p.slug,
      fabric: p.fabricType,
      category: p.category,
      subtitle: p.subtitle,
      available: p.stock > 0,
      url: location.origin + '/product/' + encodeURIComponent(p.slug),
    };
  };

  var PAGES = ['home', 'shop', 'new-arrivals', 'catalogue', 'branches', 'about', 'contact', 'privacy', 'terms', 'product'];

  var TOOLS = [
    {
      name: 'search_products',
      description:
        "Search Modern Cloth Store's sarees, three piece sets, panjabis, suiting/shirting fabrics and ready-to-wear by keyword. Prices are confirmed by the showroom, not listed online.",
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Keywords, e.g. "jamdani saree".' },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum results (default 10).' },
        },
      },
      annotations: { readOnlyHint: true },
      execute: function (args) {
        args = args || {};
        var words = String(args.query || '').toLowerCase().split(/\s+/).filter(Boolean);
        var limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
        return getJson('/api/products').then(function (data) {
          var list = Array.isArray(data) ? data : data.products || [];
          var results = list
            .filter(function (p) {
              var hay = [p.name, p.subtitle, p.description, p.fabricType, p.category].join(' ').toLowerCase();
              return words.every(function (w) { return hay.indexOf(w) !== -1; });
            })
            .slice(0, limit)
            .map(productInfo);
          return asText({ results: results });
        });
      },
    },
    {
      name: 'get_store_info',
      description: 'Showroom address, opening hours, phone, WhatsApp and email for Modern Cloth Store, Jashore, Bangladesh.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: function () {
        return getJson('/api/storefront').then(function (data) {
          var s = (data && data.settings) || {};
          return asText({
            name: s.brandName,
            address: s.hqAddress,
            hours: s.showroomHours,
            phone: s.supportPhone,
            whatsapp: s.whatsappPhone,
            email: s.contactEmail,
            onlineCheckout: false,
          });
        });
      },
    },
    {
      name: 'open_page',
      description: 'Open a page of this website: ' + PAGES.join(', ') + ' (with a slug for a product).',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string', enum: PAGES },
          slug: { type: 'string', description: 'Product slug, when page is "product".' },
        },
        required: ['page'],
      },
      execute: function (args) {
        args = args || {};
        var page = PAGES.indexOf(args.page) === -1 ? 'home' : args.page;
        var path =
          page === 'home' ? '/' : page === 'product' ? '/product/' + encodeURIComponent(String(args.slug || '')) : '/' + page;
        location.assign(path);
        return Promise.resolve(asText({ opened: location.origin + path }));
      },
    },
  ];

  var register = function () {
    var mc = navigator.modelContext;
    if (!mc) return false;
    try {
      if (typeof mc.registerTool === 'function') {
        TOOLS.forEach(function (tool) {
          try {
            mc.registerTool(tool);
          } catch (err) {
            // Already registered (e.g. script ran twice) — ignore.
          }
        });
      } else if (typeof mc.provideContext === 'function') {
        mc.provideContext({ tools: TOOLS });
      }
    } catch (err) {
      if (window.console) console.warn('WebMCP registration skipped:', err);
    }
    return true;
  };

  // Register now; if a WebMCP polyfill loads later, try again once the page has loaded.
  if (!register()) window.addEventListener('load', register, { once: true });
})();
