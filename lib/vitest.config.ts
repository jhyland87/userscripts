import { defineProjectConfig } from '@userscripts/tools/vitest.shared';

export default defineProjectConfig(import.meta.url, { name: 'lib', environment: 'happy-dom' });
