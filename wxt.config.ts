import { defineConfig } from 'wxt';

export default defineConfig({
  imports: false,
  manifest: {
    name: 'Colon Emoji',
    description:
      'Type ":" and a word in any text box to pick an emoji. Add your own pictures and text shortcuts. Works offline.',
    // Your own emoji (and their pictures) are kept in this browser's local storage.
    permissions: ['storage'],
  },
});
