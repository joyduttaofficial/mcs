import type { SiteSettings } from '../types/store';
import { privacyPolicy, termsOfUse, type LegalContact } from '../lib/legalContent';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
  settings: SiteSettings;
}

export function legalContactFromSettings(settings: SiteSettings): LegalContact {
  return {
    brand: settings.brandName || 'Modern Cloth Store',
    address: settings.hqAddress || 'H. M. M. Road, Jashore 7400, Bangladesh',
    phone: settings.supportPhone || '+880 1711157698',
    email: settings.contactEmail || 'modernclothstore1983@gmail.com',
  };
}

export function LegalPage({ kind, settings }: LegalPageProps) {
  const contact = legalContactFromSettings(settings);
  const doc = kind === 'privacy' ? privacyPolicy(contact) : termsOfUse(contact);

  return (
    <section className="bg-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8B1E24] mb-3">
          {contact.brand}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#1E1E24] mb-2">{doc.title}</h1>
        <p className="text-xs text-[#6C757D] mb-8">Last updated: {doc.updated}</p>
        <p className="text-[15px] leading-relaxed text-[#343A40] mb-10">{doc.intro}</p>
        {doc.sections.map((section) => (
          <div key={section.heading} className="mb-8">
            <h2 className="text-lg font-semibold text-[#1E1E24] mb-3">{section.heading}</h2>
            {section.paragraphs.map((p) => (
              <p key={p.slice(0, 40)} className="text-[15px] leading-relaxed text-[#343A40] mb-3">
                {p}
              </p>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
