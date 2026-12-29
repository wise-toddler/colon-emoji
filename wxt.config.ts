import { defineConfig } from 'wxt';

export default defineConfig({
  imports: false,
  // No modulepreload polyfill: it calls fetch(), and the extension makes no network calls at all.
  vite: () => ({ build: { modulePreload: false } }),
  manifest: {
    name: 'Colon Emoji',
    description:
      'Type ":" and a word in any text box to pick an emoji. Add your own pictures and text shortcuts. Works offline.',
    // Your own emoji (and their pictures) are kept in this browser's local storage.
    permissions: ['storage'],
  },
});
