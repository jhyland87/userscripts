import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, {
  name: 'github-pr-noise',
  environment: 'happy-dom',
});
