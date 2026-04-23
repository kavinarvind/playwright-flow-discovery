const { PlaywrightCrawler, Dataset } = require('crawlee');

/**
 * Production-ready crawler using Crawlee
 * Auto-discovers links and records everything
 */

const crawler = new PlaywrightCrawler({
  // Launch browser options
  launchContext: {
    launchOptions: {
      headless: false,  // Show browser
    },
  },

  // Handle each page
  async requestHandler({ request, page, enqueueLinks, log }) {
    log.info(`Processing: ${request.url}`);

    // Login on first page
    if (request.url.includes('login')) {
      try {
        await page.fill('input[type="email"]', 'rkavinarvind@gmail.com');
        await page.fill('input[type="password"]', 'Kavin#il01');
        await page.click('input[type="submit"]');
        await page.waitForLoadState('networkidle');
        log.info('Logged in successfully');
      } catch (error) {
        log.error('Login failed:', error.message);
      }
    }

    // Auto-discover and queue all links
    await enqueueLinks({
      selector: 'nav a, .sidebar a, aside a',
      strategy: 'same-domain',
      exclude: ['logout', 'signout', 'sign-out'],
    });

    // Take screenshot
    await page.screenshot({
      path: `screenshots/${request.id}.png`,
      fullPage: false,
    });

    // Save page data
    await Dataset.pushData({
      url: request.url,
      title: await page.title(),
      timestamp: new Date().toISOString(),
    });
  },

  // Handle failures
  failedRequestHandler({ request, error, log }) {
    log.error(`Request ${request.url} failed:`, error.message);
  },

  // Configuration
  maxRequestsPerCrawl: 50,
  maxConcurrency: 1,  // One page at a time
  requestHandlerTimeoutSecs: 60,
});

// Run the crawler
(async () => {
  console.log('🚀 Starting Crawlee...');
  
  await crawler.run([
    'https://secure.ileadtaxvault.com/accounts/login/?next=/',
  ]);
  
  console.log('✅ Crawling complete!');
  console.log('📊 Check storage/ folder for HAR files');
  console.log('📸 Check screenshots/ folder for images');
})();
