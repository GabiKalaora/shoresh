import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests', testMatch: ['admin-ui.spec.mjs', 'business-ui.spec.mjs', 'storefront-ui.spec.mjs', 'partner-ui.spec.mjs'], workers: 1, timeout: 20000,
  use: { baseURL: 'http://127.0.0.1:5187', browserName: 'chromium' },
  webServer: {
    command: 'CF_PAGES_BRANCH=review-admin-workflow ADMIN_WORKFLOW_BUILD=true npm run build && PORT=5187 node scripts/serve-admin-review.mjs',
    url: 'http://127.0.0.1:5187/manage/', timeout: 30000,
  },
});
