import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, {
  name: 'webrtc-logger',
  environment: 'happy-dom',
});
