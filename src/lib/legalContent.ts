// Privacy Policy and Terms of Use, shared by the React pages and the
// server's Markdown responses so both always say the same thing.
// Plain-language summaries of how this site actually works; review with
// your own adviser before relying on them as legal documents.

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

export interface LegalContact {
  brand: string;
  address: string;
  phone: string;
  email: string;
}

export function privacyPolicy(c: LegalContact): LegalDoc {
  return {
    title: 'Privacy Policy',
    updated: '16 December 2026',
    intro: `This policy explains what information ${c.brand} ("we") collects through modernclothstore.com, why we collect it, and the choices you have. We run a family fabric and clothing showroom in Jashore, Bangladesh, and this website is a showcase of our collections — you cannot buy or pay online.`,
    sections: [
      {
        heading: 'Information you give us',
        paragraphs: [
          'Contact and inquiry form: your name, phone number, email address, the subject you choose and your message. We use these only to reply to you, arrange showroom or tailoring appointments, and handle bridal, bulk or product inquiries.',
          'Newsletter: your email address, if you choose to subscribe. We use it to send news about new collections and offers. You can ask us to remove it at any time.',
          'Reviews: the name, rating and comment you submit. Reviews are checked by our team and, once approved, are shown publicly on the website with the name you gave.',
        ],
      },
      {
        heading: 'Information collected automatically',
        paragraphs: [
          'Like any website, our hosting provider records standard technical logs (such as IP address, browser type, the pages requested and the time) to keep the site secure and working. We do not use advertising cookies, tracking pixels or analytics services, and we do not build profiles of visitors.',
        ],
      },
      {
        heading: 'How we share information',
        paragraphs: [
          'We do not sell, rent or trade your personal information. It is processed only by the services that run this website: our web host (Hostinger), Google Firebase (which stores our catalogue and published reviews) and Google Fonts (which delivers the site’s typefaces). If you tap a WhatsApp, phone or email link, that conversation takes place in the app you choose and is covered by its own privacy terms.',
          'We may disclose information if Bangladeshi law requires it.',
        ],
      },
      {
        heading: 'How long we keep it',
        paragraphs: [
          'We keep inquiry and newsletter records only as long as we need them to serve you and to keep ordinary business records, then delete them. You can ask us to delete your information sooner.',
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          `You can ask to see, correct or delete the personal information we hold about you, or to stop receiving the newsletter. Contact us at ${c.email} or ${c.phone}, or visit our showroom at ${c.address}.`,
        ],
      },
      {
        heading: 'Changes to this policy',
        paragraphs: [
          'If we change how we handle information, we will update this page and the date above.',
        ],
      },
    ],
  };
}

export function termsOfUse(c: LegalContact): LegalDoc {
  return {
    title: 'Terms of Use',
    updated: '16 December 2026',
    intro: `These terms apply to your use of modernclothstore.com, the website of ${c.brand}, ${c.address}. By using the site you agree to them.`,
    sections: [
      {
        heading: 'A showcase, not an online shop',
        paragraphs: [
          'The website shows our fabrics, sarees, three piece sets, panjabis, suiting and ready-to-wear collections so you can explore them before visiting. Products cannot be bought or paid for online. Availability, colours, fabric details and prices are confirmed only at our showroom or directly by our staff, and can change without notice.',
          'Photos are as accurate as we can make them, but colours and textures may look different on your screen.',
        ],
      },
      {
        heading: 'Inquiries, appointments and orders',
        paragraphs: [
          'Sending an inquiry or booking request through the website does not create a purchase or a binding order. Tailoring, bridal and bulk orders are agreed with our team in person or by phone, including measurements, fabric, price and delivery date.',
          'Returns and exchanges follow our Return & Exchange Policy shown on the website and in the showroom.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: [
          'Please do not misuse the site: do not try to disrupt it, access the admin area, submit false or abusive reviews or inquiries, or collect other visitors’ information. Automated agents and search engines may read and index public pages as described in our robots.txt.',
        ],
      },
      {
        heading: 'Content and trademarks',
        paragraphs: [
          `The ${c.brand} name, logo, photos and text on this site belong to us or are used with permission. You may share links to our pages, but please do not copy our photos or content for commercial use without written permission.`,
        ],
      },
      {
        heading: 'Liability',
        paragraphs: [
          'We work to keep the website accurate and available, but we provide it "as is" and cannot guarantee it is always error-free or uninterrupted. To the extent the law allows, we are not responsible for losses that come from relying on information on the website rather than confirming it with us.',
        ],
      },
      {
        heading: 'Governing law and contact',
        paragraphs: [
          `These terms are governed by the laws of Bangladesh. Questions? Email ${c.email} or call ${c.phone}.`,
        ],
      },
    ],
  };
}

export function legalDocToMarkdown(doc: LegalDoc): string {
  return [
    `# ${doc.title}`,
    '',
    `_Last updated: ${doc.updated}_`,
    '',
    doc.intro,
    '',
    ...doc.sections.flatMap((s) => [`## ${s.heading}`, '', ...s.paragraphs.flatMap((p) => [p, ''])]),
  ].join('\n');
}
