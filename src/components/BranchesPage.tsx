import { Clock, ExternalLink, MapPin, Phone, Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import type { Branch } from '../types/store';

interface BranchesPageProps {
  branches: Branch[];
  onBookAppointment: () => void;
}

export function BranchesPage({ branches, onBookAppointment }: BranchesPageProps) {
  return (
    <main className="bg-white py-12 sm:py-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl mb-12"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
            Showrooms &amp; Ateliers
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
            Our Branches Across Bangladesh
          </h1>
          <p className="text-[15px] text-[#6C757D] mt-3 leading-relaxed">
            Visit any Modern Cloth Store showroom for fabric consultations, bespoke suiting fittings,
            and curated ready-to-wear menswear collections.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {branches.map((branch, idx) => (
            <motion.article
              key={branch.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -3 }}
              className="bg-[#F8F9FA] border border-neutral-200 p-7 flex flex-col justify-between gap-6 transition-shadow hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8B1E24]">
                    {branch.city}
                    {branch.isFlagship ? ' · Flagship Store' : ''}
                  </span>
                  {branch.hasTailoring && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E1E24]">
                      <Scissors className="w-3.5 h-3.5 text-[#8B1E24]" />
                      In-House Tailoring
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-bold text-[#1E1E24] tracking-tight mb-4">
                  {branch.name}
                </h2>

                <ul className="space-y-3 text-sm text-[#6C757D]">
                  <li className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                    <span>{branch.address}</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-[#8B1E24] shrink-0" />
                    <a
                      href={`tel:${branch.phone.replace(/\s+/g, '')}`}
                      className="text-[#1E1E24] font-medium hover:text-[#8B1E24] tabular-nums"
                    >
                      {branch.phone}
                    </a>
                  </li>
                  <li className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                    <span>{branch.hours}</span>
                  </li>
                </ul>
              </div>

              <div className="pt-4 border-t border-neutral-200 flex flex-wrap items-center gap-3">
                <a
                  href={branch.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onBookAppointment}
                  className="px-5 py-2.5 bg-white border border-neutral-300 hover:border-[#1E1E24] text-xs font-semibold uppercase tracking-[0.12em] text-[#1E1E24] transition-colors"
                >
                  Book Fitting
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </main>
  );
}
