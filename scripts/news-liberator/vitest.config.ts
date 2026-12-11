import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, {
  name: 'news-liberator',
  environment: 'happy-dom',
});
