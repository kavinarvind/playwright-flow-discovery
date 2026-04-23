# GitHub Tools & Repos for Web Traversal

## 🔥 Popular Solutions (GitHub Stars)

### 1. **Crawlee** ⭐ 13k+ stars
**Repo:** https://github.com/apify/crawlee  
**Best for:** Production web scraping & crawling

**Features:**
- ✅ Auto-retry with exponential backoff
- ✅ Request queue management
- ✅ Session rotation
- ✅ Automatic browser/proxy rotation
- ✅ Memory management
- ✅ HAR recording
- ✅ Handles dynamic content

**Installation:**
```bash
npm install crawlee
```

**Example:**
```javascript
const { PlaywrightCrawler } = require('crawlee');

const crawler = new PlaywrightCrawler({
  async requestHandler({ page, enqueueLinks, saveSnapshot }) {
    await enqueueLinks();  // Auto-discovers links
    await saveSnapshot();   // Saves HAR
  },
  maxRequestsPerCrawl: 100,
});

await crawler.run(['https://yoursite.com']);
```

---

### 2. **Playwright Extra** ⭐ 1.5k+ stars
**Repo:** https://github.com/berstend/puppeteer-extra/tree/master/packages/playwright-extra

**Features:**
- ✅ Stealth mode (avoids detection)
- ✅ Plugin system
- ✅ Ad blocker
- ✅ Auto-captcha solving

**Installation:**
```bash
npm install playwright-extra
npm install puppeteer-extra-plugin-stealth
```

**Example:**
```javascript
const { chromium } = require('playwright-extra');
const stealth = require('puppeteer-extra-plugin-stealth')();

chromium.use(stealth);
const browser = await chromium.launch();
```

---

### 3. **Playwright Test** ⭐ (Part of Playwright 55k+ stars)
**Repo:** https://github.com/microsoft/playwright

**Features:**
- ✅ Built-in retry logic
- ✅ Auto-wait for elements
- ✅ Network interception
- ✅ Parallel execution
- ✅ Trace viewer

**Installation:**
```bash
npm install @playwright/test
```

---

### 4. **Puppeteer Cluster** ⭐ 2.9k+ stars
**Repo:** https://github.com/thomasdondorf/puppeteer-cluster

**Features:**
- ✅ Parallel browser instances
- ✅ Queue management
- ✅ Auto-retry
- ✅ Resource monitoring

**Installation:**
```bash
npm install puppeteer-cluster
```

---

### 5. **Chromechaser** ⭐ 800+ stars
**Repo:** https://github.com/vanyauhalin/chromechaser

**Features:**
- ✅ Chrome DevTools Protocol wrapper
- ✅ Lightweight
- ✅ Network recording

---

### 6. **AutoCrawler** (Various implementations)

**Repo:** https://github.com/topics/auto-crawler

Multiple implementations:
- **simplecrawler** - Node.js crawler
- **scrapy** - Python framework (most popular)
- **colly** - Go framework

---

## 🎯 Specialized Tools

### For Link Discovery & Traversal

1. **website-scraper** ⭐ 2.2k+ stars
   ```bash
   npm install website-scraper
   ```
   - Downloads entire websites
   - Follows all links automatically

2. **sitemap-crawler**
   ```bash
   npm install sitemap-crawler
   ```
   - Uses sitemap.xml for crawling
   - No selector issues

3. **cheerio-crawler** (part of Crawlee)
   - Faster alternative for static sites
   - No browser needed

---

### For HAR Recording

1. **playwright-har** ⭐ 100+ stars
   **Repo:** https://github.com/microsoft/playwright/tree/main/packages/playwright-core
   - Built into Playwright
   - Used by default in our recorder

2. **chrome-har** ⭐ 500+ stars
   **Repo:** https://github.com/sitespeedio/chrome-har
   - Chrome HAR generator
   - More detailed HAR files

---

### For Selector Discovery

1. **Playwright Inspector** (Built-in)
   ```bash
   npx playwright codegen
   ```
   - Visual selector picker
   - Shows Playwright code

2. **ChroPath** (Chrome Extension)
   - XPath/CSS selector helper
   - Tests selectors live

3. **Selector Hub** (Browser Extension)
   - Auto-generates optimal selectors
   - Shows selector priority

---

## 📊 Comparison Table

| Tool | Complexity | Speed | Robustness | Best For |
|------|-----------|-------|------------|----------|
| Crawlee | High | Medium | ⭐⭐⭐⭐⭐ | Production scraping |
| Playwright Extra | Medium | Fast | ⭐⭐⭐⭐ | Stealth browsing |
| Playwright Test | Medium | Fast | ⭐⭐⭐⭐⭐ | Testing workflows |
| Our Recorder | Low | Fast | ⭐⭐⭐ | Simple flows |
| Robust Module | Medium | Fast | ⭐⭐⭐⭐ | Dynamic sites |

---

## 🚀 Recommended Stack

### For Your Use Case (iLead):

**Option 1: Keep It Simple (Current Setup)**
```
flow.txt + recorder.js + robust-traversal.js
```
- ✅ Easy to maintain
- ✅ Works for known flows
- ✅ Good error handling

**Option 2: Production Ready**
```bash
npm install crawlee
```
- ✅ Handles all edge cases
- ✅ Auto-discovers links
- ✅ Memory efficient
- ✅ Built-in HAR recording

**Option 3: Stealth Mode (If site blocks bots)**
```bash
npm install playwright-extra
npm install puppeteer-extra-plugin-stealth
```
- ✅ Avoids detection
- ✅ Works on protected sites

---

## 💡 Implementation Examples

### Using Crawlee (Most Robust)

```javascript
const { PlaywrightCrawler, log } = require('crawlee');

const crawler = new PlaywrightCrawler({
  // Launch options
  launchContext: {
    launchOptions: {
      headless: false,
    },
  },
  
  // Request handler
  async requestHandler({ request, page, enqueueLinks, log }) {
    log.info(`Processing ${request.url}`);
    
    // Login if needed
    if (request.url.includes('login')) {
      await page.fill('[type="email"]', 'your@email.com');
      await page.fill('[type="password"]', 'password');
      await page.click('[type="submit"]');
      await page.waitForLoadState('networkidle');
    }
    
    // Enqueue all links
    await enqueueLinks({
      selector: 'nav a',
      strategy: 'same-domain',
    });
    
    // Take screenshot
    await page.screenshot({ 
      path: `screenshots/${request.id}.png` 
    });
  },
  
  // Error handling
  failedRequestHandler({ request, error }) {
    log.error(`Request ${request.url} failed: ${error.message}`);
  },
  
  // Settings
  maxRequestsPerCrawl: 50,
  maxConcurrency: 2,
  
  // HAR recording
  preNavigationHooks: [
    async ({ page }, goToOptions) => {
      // Start HAR recording
      await page.context().route('**', route => route.continue());
    },
  ],
});

// Run crawler
await crawler.run(['https://secure.ileadtaxvault.com']);
```

---

### Using Playwright Extra (Stealth)

```javascript
const { chromium } = require('playwright-extra');
const stealth = require('puppeteer-extra-plugin-stealth')();

chromium.use(stealth);

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({
  recordHar: { path: 'output.har' }
});

const page = await context.newPage();

// Now won't be detected as bot
await page.goto('https://yoursite.com');
```

---

## 🔧 Quick Integration

### Add Crawlee to Your Project

1. **Install:**
   ```bash
   npm install crawlee
   ```

2. **Create `crawler.js`:**
   ```javascript
   const { PlaywrightCrawler } = require('crawlee');
   
   const crawler = new PlaywrightCrawler({
     async requestHandler({ page, enqueueLinks }) {
       await enqueueLinks({ selector: 'a' });
     },
   });
   
   await crawler.run(['https://yoursite.com']);
   ```

3. **Run:**
   ```bash
   node crawler.js
   ```

---

### Add Robust Traversal (Already Done!)

Your current setup now includes:
- ✅ `robust-traversal.js` - Smart selector strategies
- ✅ `recorder.js` - Integrated robust functions
- ✅ `flow.txt` - Using strategy names

**No additional installation needed!**

---

## 🎓 Learning Resources

### Documentation
- **Crawlee Docs:** https://crawlee.dev/docs
- **Playwright Docs:** https://playwright.dev
- **Web Scraping Guide:** https://github.com/lorien/awesome-web-scraping

### Tutorials
- **Crawlee Tutorial:** https://crawlee.dev/docs/quick-start
- **Playwright Best Practices:** https://playwright.dev/docs/best-practices
- **HAR File Spec:** https://w3c.github.io/web-performance/specs/HAR/Overview.html

### Community
- **Playwright Discord:** https://aka.ms/playwright/discord
- **Crawlee Discord:** https://discord.com/invite/jyEM2PRvMU
- **Stack Overflow:** Tag: `playwright` or `web-scraping`

---

## ✅ Action Items

Choose your path:

**Path 1: Stay Simple (Recommended for now)**
- [x] Use current setup with robust-traversal.js
- [x] Test with `npm run record`
- [ ] Adjust CONFIG if needed
- [ ] Add more strategy names if required

**Path 2: Upgrade to Crawlee (If current setup fails)**
- [ ] Install Crawlee: `npm install crawlee`
- [ ] Create crawler.js (see example above)
- [ ] Run and compare with current setup
- [ ] Migrate if better results

**Path 3: Add Stealth (If site blocks you)**
- [ ] Install playwright-extra
- [ ] Add stealth plugin
- [ ] Test on target site

---

## 📞 Support

If issues persist:
1. Check [TRAVERSAL-STRATEGIES.md](TRAVERSAL-STRATEGIES.md)
2. Try Crawlee (most robust)
3. Ask on Playwright Discord
4. Open GitHub issue on relevant repo
