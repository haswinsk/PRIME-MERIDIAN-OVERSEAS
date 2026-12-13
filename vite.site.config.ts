import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import type { Catalog } from './src/lib/types';

const catalog = JSON.parse(readFileSync(new URL('./server/fixtures/catalog.json', import.meta.url), 'utf8')) as Catalog;
const publicPaths = ['/', '/countries', '/about', '/contact', ...catalog.countries.filter(country => country.published).map(country => `/countries/${country.slug}`)];
const sitemapXml = (origin: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${publicPaths.map(path => `  <url><loc>${new URL(path, origin).href}</loc></url>`).join('\n')}\n</urlset>\n`;

function seoAssets(origin: string): Plugin {
  const robotsText = () => {
    const rules = readFileSync(new URL('./public/robots.txt', import.meta.url), 'utf8').replace(/^Sitemap:.*(?:\r?\n)?/gm, '').trimEnd();
    return `${rules}${origin ? `\n\nSitemap: ${origin}/sitemap.xml` : ''}\n`;
  };
  return {
    name: 'meridian-seo-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (path === '/sitemap.xml') {
          response.setHeader('Content-Type', 'application/xml; charset=utf-8');
          response.end(sitemapXml(origin || 'http://localhost:5173'));
        } else if (path === '/robots.txt') {
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end(robotsText());
        } else next();
      });
    },
    generateBundle(_options, bundle) {
      delete bundle['robots.txt'];
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsText() });
      if (origin) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml(origin) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = env.VITE_SITE_URL || env.FRONTEND_URL || process.env.VITE_SITE_URL || process.env.FRONTEND_URL || '';
  const site = siteUrl ? new URL(siteUrl) : undefined;
  if (site && !['http:', 'https:'].includes(site.protocol)) throw new Error('VITE_SITE_URL must use HTTP or HTTPS.');
  if (mode === 'production' && site && site.protocol !== 'https:') throw new Error('VITE_SITE_URL must use HTTPS in production.');
  const origin = site?.origin ?? '';
  const proxy = { '/api': { target: process.env.PMO_DEV_API || env.PMO_DEV_API || 'http://127.0.0.1:8787' } };
  return {
    plugins: [react(), tailwind(), seoAssets(origin)],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { host: '0.0.0.0', proxy },
    preview: { host: '0.0.0.0', proxy },
    build: {
      chunkSizeWarningLimit: 850,
      rollupOptions: { output: { onlyExplicitManualChunks: true, manualChunks(id) {
        if (/node_modules\/three\//.test(id)) return 'three';
        if (/node_modules\/gsap\//.test(id)) return 'motion';
      } } },
    },
  };
});