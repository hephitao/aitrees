import { defineConfig } from 'astro/config';
import { SITE_URL } from './src/lib/site.ts';

export default defineConfig({
  // The variable lets checks build with an address before there is one.
  site: process.env.SITE_URL || SITE_URL || undefined,
  output: 'static',
  devToolbar: { enabled: false },
});
