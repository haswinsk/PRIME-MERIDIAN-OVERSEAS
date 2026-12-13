import { z } from 'zod';

const text = (maximum, minimum = 0) => z.string().trim().min(minimum).max(maximum);
const https = z.url().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}, 'Use an HTTPS URL.');
export const email = z.email().max(254).transform(value => value.toLowerCase());
export const name = text(90, 2);
export const password = z.string().min(12).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Use no more than 72 UTF-8 bytes.');
export const phone = text(25, 6).refine(value => /^\+?[0-9][0-9 ().-]{5,24}$/.test(value) && value.replace(/\D/g, '').length >= 7, 'Enter a valid phone number.');
export const internationalPhone = text(25, 7).refine(value => {
  const digits = value.replace(/\D/g, '');
  return /^\+[1-9][0-9 ().-]{5,24}$/.test(value) && digits.length >= 7 && digits.length <= 15;
}, 'Include a valid country calling code.');
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(74);
export const reference = z.string().trim().toUpperCase().regex(/^PMO-[EA]-[0-9A-F]{16}$/);
export const note = text(1600, 1);
export const purposes = ['Holiday or family visit', 'Tourism or sightseeing', 'Other / not sure'];

export const enquiryInput = z.strictObject({
  fullName: name, email, phone: internationalPhone, nationality: text(80, 2), currentCountry: text(80, 2), destinationCountry: slug, visaCategory: z.literal('tourist'),
  travellerCount: z.number().int().min(1).max(20),
  travelPurpose: z.enum(purposes),
  travelDate: z.union([z.literal(''), z.iso.date().refine(value => value >= new Date(Date.now() - 26 * 3600000).toISOString().slice(0, 10), 'Choose a future travel date.')]).default(''),
  message: text(1500).default(''), consent: z.literal(true), website: z.literal('').default(''),
});

export const visaInput = z.strictObject({
  key: slug, label: text(60, 2), overview: text(2200, 4), eligibility: text(2600, 4), officialUrl: https,
  documents: z.array(text(450, 2)).min(1).max(20), steps: z.array(text(450, 2)).min(1).max(20),
  processingText: text(900).default(''), processingSource: z.union([https, z.literal('')]).default(''),
  verifiedAt: z.union([z.iso.date().refine(value => value <= new Date().toISOString().slice(0, 10), 'The verification date cannot be in the future.'), z.literal('')]).default(''), published: z.boolean(),
}).refine(visa => !visa.processingText || (!!visa.processingSource && !!visa.verifiedAt), { message: 'Processing information requires an official source and verification date.', path: ['processingText'] });

const optionalContactEmail = z.union([email, z.literal('')]).optional();
const optionalInternationalPhone = z.union([internationalPhone, z.literal('')]).optional();
const socialLink = z.strictObject({ label: text(40, 2), url: https });
export const countryInput = z.strictObject({
  name: text(80, 2), slug, code: z.string().regex(/^[a-z]{2}$/), geoId: z.string().regex(/^\d{3}$/), region: text(60, 2),
  latitude: z.number().min(-89.9).max(89.9), longitude: z.number().min(-180).max(180),
  image: z.union([https, z.string().regex(/^\/images\/[a-z0-9_-]+\.(?:webp|avif|jpe?g|png)$/i), z.literal('')]), imageAlt: text(180),
  intro: text(1600, 12), officialUrl: https, featured: z.boolean(), published: z.boolean(),
  visas: z.array(visaInput).max(16).refine(items => new Set(items.map(item => item.key)).size === items.length, 'Visa keys must be unique.'),
});

export const siteInput = z.strictObject({
  heroLead: text(40, 2), heroEmphasis: text(40, 2), heroDescription: text(180, 10), serviceDescription: text(240, 10).optional(), contactHeading: text(85, 4), contactDescription: text(240, 12),
  aboutOverview: text(500, 10).optional(), aboutMission: text(700, 10).optional(), aboutVision: text(700, 10).optional(), aboutApproach: text(1000, 10).optional(), aboutWhyChoose: text(700, 10).optional(),
  contactEmail: optionalContactEmail, contactPhone: optionalInternationalPhone, whatsappNumber: optionalInternationalPhone,
  officeAddress: text(300).optional(), businessHours: text(240).optional(), socialLinks: z.array(socialLink).max(8).optional(),
  faqs: z.array(z.strictObject({ question: text(165, 4), answer: text(1500, 5) })).max(24),
  testimonials: z.array(z.strictObject({ name: text(80, 2), quote: text(1000, 5), description: text(120) })).max(12),
});

export const searchInput = z.object({
  q: text(90).default(''), status: text(50).default(''), country: text(74).default(''), customer: text(24).default(''),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});