# PRIME MERIDIAN OVERSEAS

React/Vite/Tailwind client and an Express/Mongoose API for a tourist visa consultancy. The public website includes a geographically anchored Three.js globe, a searchable destination directory and enquiry intake. Customers and staff have separate authenticated workspaces.

## Run locally

Node.js 20.19+ (22 LTS recommended) and a MongoDB instance are required for the full stack. The frontend can run by itself with a read-only editorial catalog. If the live catalogue is unavailable, the site labels preview content and provides a retry action. Enquiries, accounts, tracking and admin actions depend on the API and will not simulate a successful operation when it is unavailable.

1. Run `npm ci` and copy `.env.example` to `.env`.
2. Set `MONGODB_URI`, `FRONTEND_URL`, and a unique `JWT_SECRET` of at least 32 characters. Generate the secret with `openssl rand -hex 48`. When using a different Vite port or host, allow its exact origin via `FRONTEND_URL` or `CORS_ORIGINS`.
3. Run `npm run seed` to install the initial catalog without overwriting existing edits. Run `npm run dev:stack` to start Vite and Express. Alternatively, use `npm run dev` for the UI and `npm run server` for the API separately. The development and preview proxies default to `127.0.0.1:8787`; override with `PMO_DEV_API` if needed.
4. Provision staff with the private CLI below. Public registration creates customer accounts only. Sign in at `/admin/login`; there is no public admin registration or admin navigation link.

```bash
read -rsp 'New staff password: ' ADMIN_PASSWORD; printf '\n'
printf '%s' "$ADMIN_PASSWORD" | npm run admin:create -- operator@example.com 'Operations'
unset ADMIN_PASSWORD
```

## Media and content

The 13 supplied introduction images and the Earth GLB were not in the project. The homepage Earth photograph is separate from the cinematic player. Follow [`public/intro/README.md`](public/intro/README.md) to activate the exact sequence and optionally supply the aligned Earth model. No substitute landmark frames are used. Intro framing, the passport/airplane sequence and GLB alignment still need review with the actual assets.

The starter country copy is guidance, not a verified document checklist or a promise of approval. No government fees, approval odds or processing estimates are seeded. Staff can publish requirements and processing information with an official link and verification date. About Us copy and public contact details are editable in the admin content editor; contact fields remain blank and are not displayed until confirmed details are supplied. Only publish client testimonials with permission. Guest enquiries are not silently linked by email. Staff must verify the customer's identity before linking an enquiry or creating an application.

## Integrations

Set the following in the API environment, not in a Vite environment variable. Admin Overview displays whether integrations have been configured; that is not a delivery or provider health test.

| Integration | Variables and responsibilities |
| --- | --- |
| MongoDB Atlas | `MONGODB_URI`: application-scoped database user, TLS, backups and a narrow IP access list or private networking. |
| SMTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `ADMIN_NOTIFY_EMAIL`. Use verified sender identity and test email delivery. The enquiry reference is sent without customer PII. Without SMTP, the enquiry is stored and recovery email explicitly remains unavailable. |
| WhatsApp | `WHATSAPP_NUMBER` in international digits, e.g. country code and full number. The admin content editor can also publish confirmed business email, phone, WhatsApp, address, hours and social links. The prefilled link sends no passport details or form values other than the optional selected destination/category. |
| Cloudinary | `CLOUDINARY_URL` for public, approved destination images only. Review assets before attaching them to a published country. |
| Private S3 | `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT`/`S3_PATH_STYLE`, AWS credentials or an appropriate service identity, optional `S3_ENCRYPTION`. Enforce no public access and encryption on the bucket. Scope the API identity to get/put/delete under `applications/`. Never place identity documents in Cloudinary public media or client assets. |

Customer uploads only work for an explicit application document request. They are limited to PDF, JPG and PNG with MIME/signature and size checks. Object keys are random, private, and removed from API application views. Download links are bearer capabilities valid for 60 seconds. Configure private-object lifecycle/backups, provider access logs, malware scanning appropriate for the jurisdiction, and alerts before accepting identity documents. If versioning is enabled, set retention for non-current versions as well.

## Deploy

1. Create MongoDB Atlas and configure credentials and network access for Render. Set the URI on the Render service, then run `npm run seed` and the staff-provisioning CLI against the intended production database from a trusted environment. Rerun the seed after catalog changes to add destinations, synchronize featured flags and archive removed destinations; existing country details and editorial edits are preserved. Confirm `/api/health` returns `200`.
2. Deploy the API from `render.yaml` (or use `npm ci --omit=dev` and `npm run server`). Set `FRONTEND_URL` to `https://prime-meridian-overseas.vercel.app`; add any additional exact HTTPS origins to `CORS_ORIGINS` as a comma-separated list. The API also allows this team's project-scoped Vercel preview URLs, not arbitrary `vercel.app` domains. Production uses `SameSite=None; Secure` cookies for direct Vercel-to-Render requests. Configure provider secrets in Render. Review `TRUST_PROXY_HOPS` for the actual proxy chain; keep it unset or `0` without a trusted ingress proxy.
3. Deploy the frontend from repo root with `vercel.json`. For direct API access, set the Vercel build variable `VITE_API_URL=https://prime-meridian-overseas.onrender.com/api`; for a custom API domain, use its HTTPS origin followed by `/api`. Set `VITE_SITE_URL=https://prime-meridian-overseas.vercel.app` (or your canonical domain) at build time. `VITE_SITE_URL` is the canonical public origin used to generate absolute sitemap URLs and the sitemap declaration in `robots.txt`; without it, the build does not publish an invalid placeholder sitemap. Rebuild after changing Vercel environment variables or published countries so the client and sitemap stay current.
4. Vercel and Render's default hostnames are cross-site. Some browsers block third-party cookies, which can prevent sign-in even when CORS is correct. For reliable cookie authentication, prefer same-site custom domains, such as `www.example.com` and `api.example.com`, or proxy `/api` through Vercel. For a Vercel proxy, set `VITE_API_URL=/api` and add this external rewrite before the SPA rewrite: `{"source":"/api/:path*","destination":"https://prime-meridian-overseas.onrender.com/api/:path*"}`. Set `COOKIE_SAME_SITE=lax` when using same-site custom domains or the Vercel proxy; use `none` only for direct cross-site requests. Confirm the proxy passes `Set-Cookie`, no-store headers, and your supported upload size.
5. Verify sign-in, logout, password reset delivery, tracking authorization, enquiry notifications, a private upload and expiring download, admin publication, mobile fallback, and the deployed intro once assets are provided. Set alerting, backups, and production rate-limit storage before scaling to multiple API instances; the default limiter is per instance.

## Data retention and security

The API uses bcrypt, role-specific JWT cookies, database-checked access and revocation, server validation, explicit cross-origin checks, rate limits, private response headers and short-lived download links. Staff can delete closed enquiries or completed applications, and customers can delete their own account after all applications close. Review the public privacy copy, consent, records holds, staff procedures and configured retention periods against the applicable laws before launching.

Run `npm run retention` for a dry run. Use `npm run retention -- --apply` on an approved schedule to delete expired private documents and closed records. Review `DOCUMENT_RETENTION_DAYS` and `CLOSED_RETENTION_DAYS`, and coordinate the policy with your storage and backup providers. The application does not purge active files on a timer. Limit workspace access to verified staff, monitor login activity, and rotate credentials if compromise is suspected.

## Checks

```bash
npm run typecheck
npm run build
npm test
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
npx playwright install --with-deps chromium
npm run test:browser
```

Mongo-backed tests use a randomly named disposable test database; do not point them at a production cluster. The browser suite also has an opt-in database-backed flow. Point the Vite proxy at a disposable, seeded API and provide `PMO_LIVE_TESTS=1`, `PMO_E2E_ADMIN_EMAIL`, and `PMO_E2E_ADMIN_PASSWORD`. Use `PMO_TEST_BASE_URL` if preview is not on `http://localhost:4175`; the API must allow the test origin.

## Asset credits

- Homepage hero: custom-generated artwork for this project; never used as an introduction reference frame.
- Destination photographs: [Canada](https://www.pexels.com/photo/rock-mountain-under-blue-sky-1450572/), [United Kingdom](https://www.pexels.com/photo/big-ben-at-dusk-15156245/), [Australia](https://www.pexels.com/photo/sydney-opera-house-with-ferry-in-sydney-harbour-36983171/), [United Arab Emirates](https://www.pexels.com/photo/sunset-over-burj-khalifa-dubai-skyline-38866155/), [France](https://www.pexels.com/photo/eiffel-tower-with-sculptures-in-paris-36841144/), [United States](https://www.pexels.com/photo/high-rise-buildings-466685/) from Pexels.
- Globe boundaries: Natural Earth via World Atlas, converted to GeoJSON for spatial interaction at runtime. Textures: Earth assets from the Three.js examples; flags from FlagCDN. Cormorant Garamond and Manrope are self-hosted Google Fonts distributed under the SIL Open Font License.