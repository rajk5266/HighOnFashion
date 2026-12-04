// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import partytown from '@astrojs/partytown';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://highonfashion.in',

  vite: {
    plugins: [tailwindcss()],
  },

  server: {
    allowedHosts: [
      'vessel-tricky-brunette.ngrok-free.dev',
      '.ngrok-free.dev',
    ],
  },

  integrations: [
    partytown({
      config: {
        debug: false,
        forward: ['dataLayer.push'],
      },
    }),
    sitemap(),
  ],
});