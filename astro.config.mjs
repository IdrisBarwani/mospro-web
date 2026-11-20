import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import responsiveImages from './scripts/responsive-images.mjs';
import assetDelivery from './scripts/asset-delivery.mjs';

const publicOrigin = new URL(process.env.PUBLIC_SITE_URL || process.env.URL || 'https://mospro.co.ke').origin;

export default defineConfig({
  site: publicOrigin,
  vite: { define: { 'import.meta.env.PUBLIC_SITE_ORIGIN': JSON.stringify(publicOrigin) } },
  output: 'static',
  integrations: [responsiveImages(), assetDelivery(), sitemap()],
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
});
