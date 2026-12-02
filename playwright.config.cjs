const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  use: { browserName: 'chromium', viewport: { width: 1400, height: 1000 } },
});
