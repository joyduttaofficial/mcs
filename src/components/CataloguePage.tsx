import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import type { CatalogueItem, ProductCategory } from '../types/store';
import { formatBDT } from '../utils/format';
import { FabricSwatchVisual } from './ProductVisual';

interface CataloguePageProps {
  items: CatalogueItem[];
  onShopCategory: (category: ProductCategory) => void;
  onInquireFabric: (fabricTitle: string) => void;
}

export function CataloguePage({
  items,
  onShopCategory,
  onInquireFabric,
}: CataloguePageProps) {
  const [filter, setFilter] = useState<'all' | 'suiting' | 'shirting'>('all');

  const filtered = items.filter((item) =>
    filter === 'all' ? true : item.category === filter
  );

  return (
    <main className="bg-white py-12 sm:py-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 mb-10 border-b border-neutral-200"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Seasonal Fabric Lookbook
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
              Suiting &amp; Shirting Catalogue
            </h1>
            <p className="text-[15px] text-[#6C757D] mt-3 leading-relaxed">
              Browse our curated mill-direct worsted wools, Giza Egyptian cottons, and ceremonial
              silk blends available for unstitched purchase or bespoke tailoring.
            </p>
          </div>

          <div className="inline-flex bg-[#F8F9FA] border border-neutral-200 p-1 shrink-0">
            {(['all', 'suiting', 'shirting'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                  filter === tab
                    ? 'bg-[#8B1E24] text-white'
                    : 'text-[#6C757D] hover:text-[#1E1E24]'
                }`}
              >
                {tab === 'all' ? 'All Fabrics' : tab}
              </button>
            ))}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.42, delay: (idx % 3) * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -3 }}
              className="bg-white border border-neutral-200 flex flex-col justify-between transition-shadow hover:shadow-md"
            >
              <div>
                <div className="aspect-[4/3] overflow-hidden bg-[#F3F4F6]">
                  <FabricSwatchVisual item={item} />
                </div>
                <div className="p-6">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#6C757D] flex items-center gap-2 mb-1.5">
                    <span className="text-[#8B1E24] font-semibold">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.season}</span>
                  </div>
                  <h2 className="text-lg font-bold text-[#1E1E24] tracking-tight">
                    {item.title}
                  </h2>
                  <p className="text-sm text-[#6C757D] mt-2 leading-relaxed">
                    {item.description}
                  </p>

                  <dl className="mt-5 pt-4 border-t border-neutral-100 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-[#6C757D]">Composition</dt>
                      <dd className="font-semibold text-[#1E1E24] mt-0.5">{item.composition}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6C757D]">Weight &amp; Rate</dt>
                      <dd className="font-semibold text-[#1E1E24] mt-0.5 tabular-nums">
                        {item.weightGsm} · {formatBDT(item.pricePerMeter)}/m
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="px-6 pb-6 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onShopCategory(item.category)}
                  className="flex-1 py-2.5 px-4 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-semibold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <span>Shop {item.category}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onInquireFabric(`${item.title} (${item.code})`)}
                  className="py-2.5 px-4 border border-neutral-300 hover:border-[#1E1E24] text-xs font-semibold uppercase tracking-wider text-[#1E1E24] transition-colors"
                >
                  Book Swatch
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </main>
  );
}
