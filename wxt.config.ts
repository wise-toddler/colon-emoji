import { defineConfig } from 'wxt';

// SELF_UPDATE=1 builds the copy that lives in installed/ (loaded unpacked in his own browsers): it reloads itself when
// that folder gets another version. The store build has none of that code.
const SELF_UPDATE = process.env.SELF_UPDATE === '1';

export default defineConfig({
  imports: false,
  outDirTemplate: `{{browser}}-mv{{manifestVersion}}${SELF_UPDATE ? '-installed' : ''}{{modeSuffix}}`,
  zip: { artifactTemplate: `{{name}}-{{version}}-{{browser}}${SELF_UPDATE ? '-installed' : ''}.zip` },
  vite: () => ({
    // No modulepreload polyfill: it calls fetch(), and the store build makes no network calls at all.
    build: { modulePreload: false },
    define: { __SELF_UPDATE__: JSON.stringify(SELF_UPDATE) },
  }),
  manifest: {
    name: 'Colon Emoji',
    description:
      'Type ":" and a word in almost any text box to pick an emoji. Add your own pictures and text shortcuts. Works offline.',
    // storage: your own emoji, kept in this browser. scripting + host access (the same sites the content script
    // runs on): to keep working in tabs that were open before an update.
    permissions: ['storage', 'scripting'],
    host_permissions: ['http://*/*', 'https://*/*'],
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    action: { default_icon: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' } },
  },
});
