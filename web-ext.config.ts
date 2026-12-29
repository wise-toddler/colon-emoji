import { defineWebExtConfig } from 'wxt';

// `npm run dev:edge` opens Edge on a profile kept only for testing (never the personal/work profiles); logins stay.
export default defineWebExtConfig({
  binaries: { edge: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
  chromiumProfile: `${process.cwd()}/.edge-test-profile`,
  keepProfileChanges: true,
  startUrls: ['https://www.google.com/'],
});
