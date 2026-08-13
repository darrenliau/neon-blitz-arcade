const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 20000,
  retries: 1,
  use: {
    baseURL: 'http://localhost:8090',
    headless: true,
    ignoreHTTPSErrors: true,
  },
});
