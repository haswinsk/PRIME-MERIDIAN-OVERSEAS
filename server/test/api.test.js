import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { isAllowedOrigin, loadConfig } from '../src/config/env.js';
import { issueSession } from '../src/middleware/session.js';
import { Application, Country, Enquiry, Site, User } from '../src/models/index.js';
import { currentHomepage, initialCatalog, publicCountry, retiredCountrySlugs } from '../src/routes/public.js';
import { customerApplication } from '../src/services/records.js';
import { countryInput, enquiryInput, siteInput, visaInput } from '../src/utils/validation.js';
import { createStorage, fileSignature } from '../src/services/storage.js';

const env = { FRONTEND_URL: 'https://meridian.example.com', JWT_SECRET: 'test-configuration-only-no-production-secrets', MONGODB_URI: 'mongodb://127.0.0.1:27017', BCRYPT_COST: '10' };
const config = loadConfig(env);
const sample = { fullName: 'Avery Test', email: 'avery@example.com', phone: '+14165550123', nationality: 'Canadian', currentCountry: 'Canada', destinationCountry: 'united-kingdom', visaCategory: 'tourist', travellerCount: 2, travelPurpose: 'Holiday or family visit', message: 'A consultation for an upcoming holiday.', travelDate: '', consent: true };

test('configuration, input contracts and private object signature', async () => {
  assert.throws(() => loadConfig({ ...env, JWT_SECRET: '' }), /JWT_SECRET/);
  assert.throws(() => loadConfig({ ...env, NODE_ENV: 'production', FRONTEND_URL: 'http://localhost:5173' }), /HTTPS/);
  assert.throws(() => loadConfig({ ...env, WHATSAPP_NUMBER: '123' }), /WHATSAPP_NUMBER/);
  assert.equal(enquiryInput.safeParse({ ...sample, consent: false }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, passport: 'DO NOT ACCEPT' }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, travelDate: '2000-02-15' }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, visaCategory: 'business' }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, travelPurpose: 'Business visit' }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, phone: '4165550123' }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, travellerCount: 0 }).success, false);
  assert.equal(enquiryInput.safeParse({ ...sample, website: 'spam.example' }).success, false);
  assert.ok(siteInput.safeParse(initialCatalog.site).success);
  assert.equal(siteInput.safeParse({ ...initialCatalog.site, socialLinks: [{ label: 'Social', url: 'javascript:alert(1)' }] }).success, false);
  assert.ok(initialCatalog.countries.every(item => item.visas.length === 1 && item.visas[0].key === 'tourist'));
  const expectedFeatured = ['thailand', 'singapore', 'malaysia', 'vietnam', 'indonesia', 'sri-lanka', 'united-kingdom', 'france', 'switzerland', 'italy', 'greece', 'norway', 'united-states', 'canada', 'australia'];
  const featuredCountries = initialCatalog.countries.filter(item => item.featured);
  assert.deepEqual(featuredCountries.map(item => item.slug).sort(), [...expectedFeatured].sort());
  assert.equal(new Set(featuredCountries.map(item => item.image)).size, expectedFeatured.length);
  assert.equal(initialCatalog.countries.length, expectedFeatured.length);
  assert.ok(!initialCatalog.countries.some(item => item.slug === 'united-arab-emirates'));
  assert.ok(retiredCountrySlugs.includes('united-arab-emirates'));
  const legacySite = { ...initialCatalog.site, heroDescription: 'Explore the world with confidence. Let us guide your visa journey.', contactDescription: 'Tell us where you want to go. We will help you understand the route and prepare for the next step.' };
  assert.equal(currentHomepage(legacySite).heroDescription, initialCatalog.site.heroDescription);
  assert.equal(currentHomepage(legacySite).contactDescription, initialCatalog.site.contactDescription);
  const canada = initialCatalog.countries.find(item => item.slug === 'canada');
  const publicCanada = publicCountry({
    ...canada,
    intro: 'From the Rocky Mountains to the streets of Toronto, Canada offers distinctly different ways to visit, study and work. Find the pathway that fits your plans before you apply.',
    visas: [...canada.visas, { ...canada.visas[0], key: 'business', label: 'Business' }],
  });
  assert.equal(publicCanada.intro, canada.intro);
  assert.deepEqual(publicCanada.visas.map(visa => visa.key), ['tourist']);
  assert.equal(customerApplication({ visaCategory: 'business', documentRequests: [] }).visaCategory, 'visa application');
  assert.ok(initialCatalog.countries.every(item => countryInput.safeParse(item).success));
  assert.equal(countryInput.safeParse({ ...initialCatalog.countries[0], image: 'javascript:alert(1)' }).success, false);
  assert.equal(visaInput.safeParse({ ...initialCatalog.countries[0].visas[0], processingText: 'Unverified information' }).success, false);
  assert.equal(fileSignature(Buffer.from('%PDF-1.7\nSafe test bytes\n%%EOF\n')), 'application/pdf');
  assert.equal(fileSignature(Buffer.from('<script>not an image</script>')), '');
  const s3 = createStorage(loadConfig({ ...env, S3_BUCKET: 'test-private-bucket', S3_ACCESS_KEY_ID: 'testing-only-access', S3_SECRET_ACCESS_KEY: 'no-real-cloud-access', S3_REGION: 'us-east-1' }));
  const url = new URL(await s3.signed('applications/test-record/random-object', 'application/pdf'));
  assert.equal(url.protocol, 'https:');
  assert.equal(url.searchParams.get('X-Amz-Expires'), '60');
  assert.match(url.searchParams.get('response-content-disposition'), /^attachment/);
});

test('production Vercel origins and cross-site session cookies are configured safely', () => {
  const productionConfig = loadConfig({
    ...env,
    NODE_ENV: 'production',
    FRONTEND_URL: 'https://prime-meridian-overseas.vercel.app',
    BCRYPT_COST: '12',
  });
  const previewOrigin = 'https://prime-meridian-overseas-fuk52j1ft-skhaswin-3769s-projects.vercel.app';
  assert.equal(isAllowedOrigin(productionConfig, 'https://prime-meridian-overseas.vercel.app'), true);
  assert.equal(isAllowedOrigin(productionConfig, previewOrigin), true);
  assert.equal(isAllowedOrigin(productionConfig, 'https://prime-meridian-overseas-fuk52j1ft-attacker.vercel.app'), false);
  assert.equal(productionConfig.cookieSecure, true);
  assert.equal(productionConfig.cookieSameSite, 'none');
  assert.throws(() => loadConfig({ ...env, COOKIE_SAME_SITE: 'none' }), /Secure/);

  let cookieOptions;
  issueSession({ cookie: (_name, _token, options) => { cookieOptions = options; } }, {
    _id: new mongoose.Types.ObjectId(), tokenVersion: 0,
  }, productionConfig);
  assert.equal(cookieOptions.httpOnly, true);
  assert.equal(cookieOptions.secure, true);
  assert.equal(cookieOptions.sameSite, 'none');
  assert.equal(cookieOptions.path, '/');
});

test('the cinematic example documents exactly thirteen frames in the supplied order', async () => {
  const example = JSON.parse(await readFile(new URL('../../public/intro/manifest.example.json', import.meta.url), 'utf8'));
  assert.deepEqual(example.frames.map(frame => frame.id), ['passport-cover','open-passport-airplane','airplane-toward-earth','cabin-window','earth-in-space','great-wall-of-china','petra','colosseum','chichen-itza','machu-picchu','taj-mahal','christ-the-redeemer','final-global-journey']);
});

test('requests from an untrusted origin or without a session are rejected', async () => {
  const app = await createApp({ config, databaseReady: () => true });
  const agent = request(app);
  const health = await agent.get('/api/health').expect(200);
  assert.equal(health.headers['x-powered-by'], undefined);
  assert.equal(health.headers['x-content-type-options'], 'nosniff');
  assert.match(health.headers['cache-control'], /no-store/);
  const session = await agent.get('/api/auth/session').expect(401);
  assert.deepEqual(session.body, { message: 'Sign in to continue.' });
  await agent.get('/auth/session').expect(404);
  await agent.get('/api/admin/overview').expect(401);
  await agent.get('/api/portal/track/PMO-A-0123456789ABCDEF').expect(401);
  await agent.post('/api/public/enquiries').send(sample).expect(401);
  await agent.post('/api/public/enquiries').set('Origin', 'https://untrusted.example.net').send(sample).expect(403);
  await agent.post('/api/public/enquiries').set('Sec-Fetch-Site', 'cross-site').send(sample).expect(403);
  await agent.post('/api/auth/forgot-password').send({ email: sample.email }).expect(503);
  await agent.post('/api/auth/register').send({ name: 'An account', email: sample.email, password: 'only-for-this-test', role: 'admin' }).expect(422);
  const previewOrigin = 'https://prime-meridian-overseas-fuk52j1ft-skhaswin-3769s-projects.vercel.app';
  const preflight = await agent.options('/api/auth/login')
    .set('Origin', previewOrigin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type,authorization')
    .expect(204);
  assert.equal(preflight.headers['access-control-allow-origin'], previewOrigin);
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true');
  assert.match(preflight.headers['access-control-allow-headers'], /content-type/i);
  assert.match(preflight.headers['access-control-allow-headers'], /authorization/i);
  await agent.post('/api/auth/login').set('Origin', previewOrigin).send({}).expect(422);
  await agent.post('/api/auth/login').set('Origin', 'https://prime-meridian-overseas-fuk52j1ft-attacker.vercel.app').send({}).expect(403);
  const offline = await createApp({ config, databaseReady: () => false });
  await request(offline).get('/api/health').expect(503);
  await request(offline).post('/api/public/enquiries').send(sample).expect(503);
});

test('MongoDB workflow: intake, staff management, ownership, notifications and recovery', { skip: !process.env.TEST_MONGODB_URI }, async t => {
  const dbName = `pmo_test_${randomBytes(7).toString('hex')}`;
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName, serverSelectionTimeoutMS: 7000 });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const archivedCountry = {
    ...initialCatalog.countries[0], name: 'United Arab Emirates', slug: 'united-arab-emirates',
    code: 'ae', geoId: '784', region: 'Middle East', latitude: 24, longitude: 54,
    image: '/images/united-arab-emirates.webp', imageAlt: 'Dubai skyline at sunset',
    officialUrl: 'https://u.ae/en/information-and-services/visa-and-emirates-id', featured: false, published: true,
  };
  await Country.create([...initialCatalog.countries, archivedCountry]);
  await Site.create({ key: 'homepage', ...initialCatalog.site });
  const adminPassword = 'staff-passphrase-for-testing';
  await User.create({ name: 'Test Operations', email: 'operator@example.com', role: 'admin', passwordHash: await bcrypt.hash(adminPassword, 10) });
  const uploaded = new Map();
  const alerts = [];
  let recoveryToken = '';
  const app = await createApp({ config, mail: {
    canReset: true, canAlert: true,
    newEnquiry: async reference => { alerts.push(reference); },
    resetPassword: async (_address, token) => { recoveryToken = token; },
    applicationUpdate: async () => undefined,
  }, storage: {
    privateReady: true, mediaReady: false,
    put: async (key, file) => { uploaded.set(key, file.buffer); },
    signed: async key => `https://s3.example.invalid/download/${key}?test-signature=example`,
    remove: async key => { uploaded.delete(key); },
    publicImage: async () => { throw new Error('Not configured'); },
  } });
  const customer = request.agent(app);
  const stranger = request.agent(app);
  const staff = request.agent(app);
  const guest = request(app);
  const password = 'customer-passphrase-for-testing';
  await Country.updateOne({ slug: 'canada' }, { $set: { intro: 'From the Rocky Mountains to the streets of Toronto, Canada offers distinctly different ways to visit, study and work. Find the pathway that fits your plans before you apply.' } });
  const publicCanada = (await guest.get('/api/public/catalog').expect(200)).body.countries.find(country => country.slug === 'canada');
  assert.equal(publicCanada.intro, initialCatalog.countries.find(country => country.slug === 'canada').intro);
  assert.ok(publicCanada.visas.every(visa => visa.key === 'tourist'));
  assert.ok(!(await guest.get('/api/public/catalog').expect(200)).body.countries.some(country => country.slug === 'united-arab-emirates'));
  await guest.post('/api/public/enquiries').send(sample).expect(401);
  const registration = await customer.post('/api/auth/register').send({ name: sample.fullName, email: sample.email, password }).expect(201);
  assert.match(registration.headers['set-cookie'][0], /HttpOnly/);
  assert.match(registration.headers['set-cookie'][0], /SameSite=Lax/);
  assert.equal(registration.body.passwordHash, undefined);
  const stored = await User.findById(registration.body._id).select('+passwordHash');
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
  assert.notEqual(stored.passwordHash, password);
  await customer.get('/api/admin/overview').expect(403);
  await customer.post('/api/auth/admin-login').send({ email: sample.email, password }).expect(401);
  await customer.post('/api/public/enquiries').send({ ...sample, destinationCountry: 'united-arab-emirates' }).expect(422);
  await customer.post('/api/public/enquiries').send({ ...sample, visaCategory: 'nonexistent' }).expect(422);
  await customer.post('/api/public/enquiries').send({ ...sample, visaCategory: 'business', travelPurpose: 'Business visit' }).expect(422);
  await customer.post('/api/public/enquiries').send({ ...sample, website: 'spam.example' }).expect(422);
  const own = (await customer.post('/api/public/enquiries').send(sample).expect(201)).body;
  assert.match(own.reference, /^PMO-E-[A-F0-9]{16}$/);
  assert.equal(String((await Enquiry.findOne({ reference: own.reference })).customer), registration.body._id);
  await customer.get(`/api/portal/track/${own.reference}`).expect(200);
  await stranger.post('/api/auth/register').send({ name: 'Another customer', email: 'other@example.com', password }).expect(201);
  await stranger.get(`/api/portal/track/${own.reference}`).expect(404);
  await staff.post('/api/auth/admin-login').send({ email: 'operator@example.com', password: adminPassword }).expect(200);
  await staff.get('/api/portal/me').expect(403);
  await staff.post('/api/public/enquiries').send(sample).expect(403);
  const enquiries = (await staff.get('/api/admin/enquiries?status=New&country=united-kingdom').expect(200)).body.items;
  assert.equal(enquiries.length, 1);
  const ownRecord = enquiries.find(item => item.reference === own.reference);
  await staff.patch(`/api/admin/enquiries/${ownRecord._id}`).send({ status: 'Contacted', note: 'Verified account identity out of band.' }).expect(200);
  const linked = (await customer.get(`/api/portal/track/${own.reference}`).expect(200)).body.enquiry;
  assert.equal(linked.status, 'Contacted');
  assert.equal(linked.notes, undefined);
  assert.ok(alerts.includes(own.reference));

  await staff.post('/api/admin/applications').send({ customerEmail: sample.email, destinationCountry: 'united-kingdom', visaCategory: 'business', enquiryReference: own.reference, confirmCustomer: true }).expect(422);
  const application = (await staff.post('/api/admin/applications').send({ customerEmail: sample.email, destinationCountry: 'united-kingdom', visaCategory: 'tourist', enquiryReference: own.reference, confirmCustomer: true }).expect(201)).body;
  const { _id: id, reference } = application;
  const update = (await staff.patch(`/api/admin/applications/${id}`).send({ status: 'Documents Pending', note: 'Internal notes only.', notifyEmail: true, appointment: { at: '2030-08-01T10:00:00Z', location: 'Secure video call' }, documentRequest: { title: 'Travel plan', description: 'Evidence requested for the tourist visa application.' } }).expect(200)).body;
  assert.equal(update.emailStatus, 'sent');
  const slot = update.application.documentRequests[0]._id;
  await staff.patch(`/api/admin/applications/${id}`).send({ status: 'Submitted to Relevant Authority' }).expect(422);
  await staff.patch(`/api/admin/applications/${id}`).send({ status: 'Submitted to Relevant Authority', confirmSubmission: true }).expect(200);
  await staff.patch(`/api/admin/applications/${id}`).send({ status: 'Application Preparation', customerMessage: 'We are preparing your tourist visa application.' }).expect(200);
  const documents = `/api/portal/applications/${id}/documents`;
  const document = `${documents}/${slot}`;
  const pdf = Buffer.from('%PDF-1.7\nMinimal test fixture\n%%EOF\n');
  await stranger.post(document).attach('file', pdf, { filename: 'invitation.pdf', contentType: 'application/pdf' }).expect(404);
  await customer.post(document).attach('file', Buffer.from('This is not a document.'), { filename: 'invitation.pdf', contentType: 'application/pdf' }).expect(415);
  await customer.post(document).attach('file', Buffer.alloc(8 * 1024 * 1024 + 1), { filename: 'too-large.pdf', contentType: 'application/pdf' }).expect(413);
  const receipt = (await customer.post(document).attach('file', pdf, { filename: 'invitation.pdf', contentType: 'application/pdf' }).expect(201)).body;
  assert.equal(receipt.key, undefined);
  assert.equal(uploaded.size, 1);
  await customer.post(document).attach('file', pdf, { filename: 'second.pdf', contentType: 'application/pdf' }).expect(409);
  await stranger.get(`${document}/link`).expect(404);
  await stranger.get(`/api/portal/track/${reference}`).expect(404);
  const get = (await customer.get(`${document}/link`).expect(200)).body;
  assert.equal(get.expiresIn, 60);
  const tracked = (await customer.get(`/api/portal/track/${reference}`).expect(200)).body.application;
  assert.equal(tracked.status, 'Application Preparation');
  assert.equal(tracked.notes, undefined);
  assert.equal(tracked.customerUpdates[1].message, `${reference}: Submitted to Relevant Authority.`);
  assert.equal(tracked.customerUpdates[2].message, 'We are preparing your tourist visa application.');
  assert.equal(tracked.appointment.location, 'Secure video call');
  assert.equal(tracked.documentRequests[0].document.key, undefined);
  assert.equal(tracked.history.length, 4);
  assert.equal(tracked.customerUpdates.length, 3);
  await staff.get(`/api/admin/applications/${id}/documents/${slot}/link`).expect(200);
  const portal = (await customer.get('/api/portal/me').expect(200)).body;
  assert.ok(portal.notifications.length >= 2);
  await customer.patch(`/api/portal/notifications/${portal.notifications[0]._id}`).expect(204);
  await stranger.patch(`/api/portal/notifications/${portal.notifications[0]._id}`).expect(404);
  await customer.patch('/api/portal/profile').send({ name: 'Avery Updated', phone: '' }).expect(200);
  await customer.delete('/api/portal/me').send({ password, confirmation: 'DELETE' }).expect(409);

  const draft = { ...initialCatalog.countries[0], slug: 'catalog-integration-test', featured: false, published: false, visas: [...initialCatalog.countries[0].visas, { ...initialCatalog.countries[0].visas[0], key: 'business', label: 'Business' }] };
  const added = (await staff.post('/api/admin/countries').send(draft).expect(201)).body;
  assert.ok(!(await guest.get('/api/public/catalog').expect(200)).body.countries.some(country => country.slug === draft.slug));
  await staff.put(`/api/admin/countries/${added._id}`).send({ ...draft, published: true, visas: draft.visas.map(visa => ({ ...visa, published: true })) }).expect(200);
  const publicDraft = (await guest.get('/api/public/catalog').expect(200)).body.countries.find(country => country.slug === draft.slug);
  assert.deepEqual(publicDraft.visas.map(visa => visa.key), ['tourist']);
  await staff.delete(`/api/admin/countries/${added._id}`).expect(204);
  await staff.put('/api/admin/site').send({
    ...initialCatalog.site, contactHeading: 'A test editorial update.', serviceDescription: 'Updated tourist service copy.', contactEmail: 'contact@example.com',
    contactPhone: '+14165550123', officeAddress: 'Test office', socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/example' }],
  }).expect(200);
  const updatedCatalog = (await guest.get('/api/public/catalog')).body;
  assert.equal(updatedCatalog.site.contactHeading, 'A test editorial update.');
  assert.equal(updatedCatalog.site.serviceDescription, 'Updated tourist service copy.');
  assert.equal(updatedCatalog.channels.email, 'contact@example.com');
  assert.equal(updatedCatalog.channels.phone, '+14165550123');
  assert.equal(updatedCatalog.channels.address, 'Test office');
  assert.deepEqual(updatedCatalog.channels.socialLinks, [{ label: 'Instagram', url: 'https://instagram.com/example' }]);

  await guest.post('/api/auth/forgot-password').send({ email: sample.email }).expect(202);
  assert.match(recoveryToken, /^[a-zA-Z0-9_-]{43}$/);
  const newPassword = 'new-customer-passphrase-for-tests';
  await guest.post('/api/auth/reset-password').send({ token: recoveryToken, password: newPassword }).expect(200);
  await guest.post('/api/auth/reset-password').send({ token: recoveryToken, password: newPassword }).expect(422);
  await customer.get('/api/auth/session').expect(401);
  await customer.post('/api/auth/login').send({ email: sample.email, password: newPassword }).expect(200);
  await staff.patch(`/api/admin/customers/${registration.body._id}`).send({ active: false }).expect(200);
  await customer.get('/api/auth/session').expect(401);
  await staff.patch(`/api/admin/customers/${registration.body._id}`).send({ active: true }).expect(200);
  await customer.post('/api/auth/login').send({ email: sample.email, password: newPassword }).expect(200);
  const session = await customer.get('/api/auth/session').expect(200);
  assert.equal(session.body._id, registration.body._id);
  assert.equal(session.body.passwordHash, undefined);
  await customer.post('/api/auth/logout').expect(204);
  await customer.get('/api/auth/session').expect(401);
  await customer.post('/api/auth/login').send({ email: sample.email, password: newPassword }).expect(200);
  await staff.patch(`/api/admin/applications/${id}`).send({ status: 'Completed' }).expect(200);
  await customer.delete('/api/portal/me').send({ password: newPassword, confirmation: 'DELETE' }).expect(204);
  assert.equal(await Application.exists({ _id: id }), null);
  assert.equal(uploaded.size, 0);
  await customer.get('/api/auth/session').expect(401);
});