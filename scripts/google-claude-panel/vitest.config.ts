import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, {
  name: 'google-claude-panel',
  environment: 'happy-dom',
});
