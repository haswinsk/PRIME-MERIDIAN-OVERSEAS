import { Router } from 'express';
import { readFileSync } from 'node:fs';
import { Country, Enquiry, Site } from '../models/index.js';
import { HttpError, limiter, parse } from '../middleware/http.js';
import { readSession } from '../middleware/session.js';
import { enquiryInput } from '../utils/validation.js';
import { assertRoute, audit, nextReference } from '../services/records.js';

export const initialCatalog = JSON.parse(readFileSync(new URL('../../fixtures/catalog.json', import.meta.url), 'utf8'));
export const retiredCountrySlugs = ['united-arab-emirates'];

const legacyIntro = new Map([
  ['canada', ['From the Rocky Mountains to the streets of Toronto, Canada offers distinctly different ways to visit, study and work. Find the pathway that fits your plans before you apply.', 'From the Rocky Mountains to vibrant Toronto neighborhoods, Canada offers striking landscapes and memorable city escapes for holidays and family visits.']],
  ['united-kingdom', ['Discover the options for a visit, a course of study or an eligible work route in the United Kingdom. Start by checking which permission applies to your individual circumstances.', 'Discover the historic landmarks and lively neighborhoods of London, alongside landscapes beyond the city. Start with official visitor guidance for a trip to the United Kingdom.']],
  ['australia', ['Whether you are planning to visit family, study or explore a work pathway, Australia has several routes to consider. The Department of Home Affairs is the source for current criteria.', 'From Sydney Harbour to the Great Barrier Reef, Australia invites you to experience its cities, coastlines and wildlife. Explore official visitor guidance for your trip.']],
  ['france', ['France offers different entry routes for short visits and longer stays. Use the official France-Visas assistant to find the route and checklist that match your circumstances.', 'From Parisian boulevards to the Mediterranean coast, France offers art, architecture and experiences for every itinerary. Use official visitor guidance to plan your trip.']],
  ['united-states', ['The purpose of your stay determines which U.S. visa category to consider. The Department of State publishes official guidance for visitors, students and temporary workers.', 'Explore iconic city skylines, national parks and diverse cultures across the United States. Check official visitor visa guidance for your travel plans.']],
]);
const legacyHeroDescription = 'Explore the world with confidence. Let us guide your visa journey.';
const legacyContactDescription = 'Tell us where you want to go. We will help you understand the route and prepare for the next step.';

export function currentHomepage(site) {
  if (!site) return site;
  return {
    ...initialCatalog.site,
    ...site,
    ...(site.heroDescription === legacyHeroDescription ? { heroDescription: initialCatalog.site.heroDescription } : {}),
    ...(site.contactDescription === legacyContactDescription ? { contactDescription: initialCatalog.site.contactDescription } : {}),
  };
}

export function publicCountry(country) {
  const copy = legacyIntro.get(country.slug);
  return {
    ...country,
    ...(copy && country.intro === copy[0] ? { intro: copy[1] } : {}),
    visas: country.visas.filter(visa => visa.published && visa.key === 'tourist'),
  };
}

export function publicRoutes(config, mail) {
  const router = Router();
  router.get('/catalog', async (_req, res) => {
    const [countries, site] = await Promise.all([
      Country.find({ published: true, slug: { $nin: retiredCountrySlugs } }).sort({ featured: -1, createdAt: 1, _id: 1 }).limit(300).select('-__v -createdAt -updatedAt').lean(),
      Site.findOne({ key: 'homepage' }).select('-__v -_id -key -createdAt -updatedAt').lean(),
    ]);
    res.json({
      countries: countries.map(publicCountry),
      site: currentHomepage(site) ?? initialCatalog.site,
      channels: {
        whatsapp: site?.whatsappNumber || config.whatsapp || undefined,
        email: site?.contactEmail || config.contactEmail || undefined,
        phone: site?.contactPhone || undefined,
        address: site?.officeAddress || undefined,
        businessHours: site?.businessHours || undefined,
        socialLinks: site?.socialLinks?.length ? site.socialLinks : undefined,
      },
    });
  });

  router.post('/enquiries', limiter(8, 60 * 60_000), readSession(config, null, false), async (req, res) => {
    const { consent, website, ...input } = parse(enquiryInput, req.body);
    if (website) throw new HttpError(422, 'Unable to submit this enquiry.');
    if (retiredCountrySlugs.includes(input.destinationCountry)) throw new HttpError(422, 'Choose a published destination with tourist visa guidance, or select Other / not sure.');
    await assertRoute(input.destinationCountry, input.visaCategory, consent);
    const customer = req.user?.role === 'customer' ? req.user._id : undefined;
    const created = await Enquiry.create({ ...input, reference: nextReference('E'), customer, notification: mail.canAlert ? 'pending' : 'not-configured' });
    await audit('Enquiry received', created.reference, customer);
    res.status(201).json({ reference: created.reference, status: created.status });
    if (mail.canAlert) {
      void Promise.resolve().then(() => mail.newEnquiry(created.reference)).then(
        () => Enquiry.updateOne({ _id: created._id }, { $set: { notification: 'sent' } }, { timestamps: false }),
        () => Enquiry.updateOne({ _id: created._id }, { $set: { notification: 'failed' } }, { timestamps: false }),
      ).catch(() => console.error('Enquiry notification state could not be saved.'));
    }
  });
  return router;
}