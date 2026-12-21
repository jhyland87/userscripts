import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, {
  name: 'reddit-profile-rehydrator',
  environment: 'happy-dom',
});
