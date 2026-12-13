import { mkdir, writeFile } from 'node:fs/promises';

const records = [
  ['Canada','canada','ca','124','North America',56,-106,'Moraine Lake in the Canadian Rockies','From the Rocky Mountains to the streets of Toronto, Canada offers distinctly different ways to visit, study and work. Find the pathway that fits your plans before you apply.','https://www.canada.ca/en/services/immigration-citizenship.html',
    ['https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada.html','https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/business.html','https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada.html','https://www.canada.ca/en/immigration-refugees-citizenship/services/work-canada.html']],
  ['United Kingdom','united-kingdom','gb','826','Europe',54.7,-3.2,'Westminster and Big Ben at dusk, London','Discover the options for a visit, a course of study or an eligible work route in the United Kingdom. Start by checking which permission applies to your individual circumstances.','https://www.gov.uk/browse/visas-immigration',
    ['https://www.gov.uk/standard-visitor','https://www.gov.uk/standard-visitor/visit-on-business','https://www.gov.uk/student-visa','https://www.gov.uk/browse/visas-immigration/work-visas']],
  ['Australia','australia','au','036','Oceania',-25.4,133.8,'Sydney Opera House seen from above','Whether you are planning to visit family, study or explore a work pathway, Australia has several routes to consider. The Department of Home Affairs is the source for current criteria.','https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing',
    ['https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/visitor-600','https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/visitor-600/business-visitor-stream','https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500','https://immi.homeaffairs.gov.au/visas/working-in-australia']],
  ['United Arab Emirates','united-arab-emirates','ae','784','Middle East',24,54,'Dubai skyline at sunset','Explore entry and residence options for the United Arab Emirates. The route can depend on your purpose of travel, nationality and, where applicable, a sponsor.','https://u.ae/en/information-and-services/visa-and-emirates-id',
    ['https://u.ae/en/information-and-services/visa-and-emirates-id/visit-visas/tourist-visa','https://u.ae/en/information-and-services/visa-and-emirates-id/visit-visas','https://u.ae/en/information-and-services/visa-and-emirates-id/residence-visas/residence-visa-for-studying-in-the-uae','https://u.ae/en/information-and-services/visa-and-emirates-id/residence-visas/residence-visa-for-working-in-the-uae']],
  ['France','france','fr','250','Europe',46.6,2.4,'The Eiffel Tower as seen from Trocadero','France offers different entry routes for short visits and longer stays. Use the official France-Visas assistant to find the route and checklist that match your circumstances.','https://france-visas.gouv.fr/en/',
    ['https://france-visas.gouv.fr/en/tourism-private-stay','https://france-visas.gouv.fr/en/business-travel','https://france-visas.gouv.fr/en/student','https://france-visas.gouv.fr/en/salaried-employment']],
  ['United States','united-states','us','840','North America',39,-98,'New York City skyline','The purpose of your stay determines which U.S. visa category to consider. The Department of State publishes official guidance for visitors, students and temporary workers.','https://travel.state.gov/content/travel/en/us-visas.html',
    ['https://travel.state.gov/content/travel/en/us-visas/tourism-visit.html','https://travel.state.gov/content/travel/en/us-visas/business.html','https://travel.state.gov/content/travel/en/us-visas/study.html','https://travel.state.gov/content/travel/en/us-visas/employment.html']],
];

const categories = [
  ['tourist','Tourist','For holidays, sightseeing and eligible personal visits.','Check whether your nationality, itinerary and planned length of stay require a visa, travel authorization or neither.','Review the official visitor checklist against your itinerary.'],
  ['business','Business','For eligible short business visits, such as meetings and conferences.','Confirm whether your intended activities are permitted as a business visitor. Paid work generally needs a separate route.','Check the official guidance for evidence of the activities you plan to undertake.'],
  ['student','Student','For eligible courses of study and academic programs.','Check the rules for your institution, course and intended length of study before applying.','Review the official checklist for education-related evidence and any case-specific documents.'],
  ['work','Work','For eligible employment or other work-authorized pathways.','Confirm which category fits the proposed role and whether an employer, sponsor or petition is needed.','Use the authority\'s checklist for the specific work category, not a general visitor checklist.'],
];

const countries = records.map(([name,slug,code,geoId,region,latitude,longitude,imageAlt,intro,officialUrl,links], index) => ({
  name, slug, code, geoId, region, latitude, longitude, image: `/images/${slug}.webp`, imageAlt, intro, officialUrl,
  featured: index < 4, published: true,
  visas: categories.map(([key,label,overview,eligibility,documentNote], i) => ({
    key, label, overview, eligibility, officialUrl: links[i], published: true,
    documents: [documentNote, 'Confirm the personalized document checklist with the issuing authority before submitting anything.'],
    steps: ['Confirm the relevant route with the official authority.', 'Prepare the evidence on your personalized checklist.', 'Follow official submission instructions and respond to any requests from the authority.'],
    processingText: '', processingSource: '', verifiedAt: '',
  })),
}));

const site = {
  heroLead: 'Your Journey', heroEmphasis: 'Begins Here.',
  heroDescription: 'Explore the world with confidence. Let us guide your visa journey.',
  contactHeading: 'Ready when you are.',
  contactDescription: 'Tell us where you want to go. We will help you understand the route and prepare for the next step.',
  testimonials: [],
  faqs: [
    { question: 'What does PRIME MERIDIAN OVERSEAS help with?', answer: 'We help you understand possible visa routes and organize your next steps, from identifying the relevant official checklist to preparing for submission. We do not issue visas or make decisions on applications.' },
    { question: 'Can you guarantee that my visa will be approved?', answer: 'No. Only the relevant government authority can decide an application. Consultancy support does not guarantee approval or a particular outcome.' },
    { question: 'What should I prepare for my first consultation?', answer: 'Have a destination, general travel purpose and approximate travel dates in mind. Do not send passport numbers, passport scans or identity documents with an initial enquiry.' },
    { question: 'How can I track my application?', answer: 'Sign in to the customer portal and enter your application reference. Updates reflect the consultancy workflow; official decisions come from the relevant authority.' },
    { question: 'Do requirements and processing times change?', answer: 'Yes. They depend on the route and the circumstances of your application. Always consult the relevant official authority for current requirements, fees and processing information.' },
  ],
};

const directory = new URL('../server/fixtures/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('catalog.json', directory), `${JSON.stringify({ countries, site }, null, 2)}\n`);