/**
 * Simple Playwright Flow Discovery (No Crawlee, No AI)
 * 
 * Discovers flows by crawling and analyzing URL patterns
 * Generates CSV files automatically
 */

const { chromium } = require('playwright');
const fs = require('fs');

async function discoverFlows(startUrl, options = {}) {
  const {
    maxPages = 15,
    maxDepth = 2,
    timeout = 5000
  } = options;

  console.log('🔍 Simple Flow Discovery');
  console.log('='.repeat(60));
  console.log(`Starting URL: ${startUrl}`);
  console.log(`Max Pages: ${maxPages}, Max Depth: ${maxDepth}`);
  console.log('='.repeat(60));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const visited = new Set();
  const flows = new Map();
  
  // Initialize flow categories
  flows.set('Product Browsing', []);
  flows.set('Cart & Checkout', []);
  flows.set('User Account', []);
  flows.set('Search & Filter', []);
  flows.set('Other', []);

  async function crawl(url, depth = 0) {
    // Stop conditions
    if (depth > maxDepth || visited.has(url) || visited.size >= maxPages) {
      return;
    }

    visited.add(url);
    console.log(`\n📄 [${visited.size}/${maxPages}] Crawling: ${url}`);
    console.log(`   Depth: ${depth}`);

    try {
      // Try to load page with fallback strategies
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      } catch (e) {
        console.log(`   ⚠️  Timeout - trying load event...`);
        await page.goto(url, { waitUntil: 'load', timeout: timeout * 2 });
      }

      // Wait a bit for dynamic content
      await page.waitForTimeout(500);

      // Get page info
      const title = await page.title().catch(() => 'Untitled');
      const finalUrl = page.url();

      // Classify page by URL patterns
      const classification = classifyPage(finalUrl, title);
      
      console.log(`   ✅ ${classification.pageType} → ${classification.flowName}`);
      console.log(`   Score: ${classification.score}/10, Title: ${title.substring(0, 50)}`);

      // Store in flow
      flows.get(classification.flowName).push({
        url: finalUrl,
        title,
        pageType: classification.pageType,
        score: classification.score,
        depth
      });

      // Get links to follow (if not at max depth)
      if (depth < maxDepth) {
        const links = await page.$$eval('a[href]', anchors =>
          anchors
            .map(a => {
              try {
                return new URL(a.href, window.location.href).href;
              } catch {
                return null;
              }
            })
            .filter(href => href && !href.match(/\.(jpg|jpeg|png|gif|css|js|ico|svg|woff|pdf|zip)$/i))
        ).catch(() => []);

        // Get same-domain links
        const baseUrl = new URL(startUrl);
        const sameDomainLinks = links
          .filter(link => {
            try {
              const linkUrl = new URL(link);
              return linkUrl.hostname === baseUrl.hostname;
            } catch {
              return false;
            }
          })
          .slice(0, 5); // Limit to 5 links per page

        console.log(`   Found ${sameDomainLinks.length} links to crawl`);

        // Crawl child pages
        for (const link of sameDomainLinks) {
          if (!visited.has(link) && visited.size < maxPages) {
            await crawl(link, depth + 1);
          }
        }
      }

    } catch (error) {
      console.log(`   ❌ Error: ${error.message}`);
    }
  }

  // Start crawling
  await crawl(startUrl);
  await browser.close();

  // Build results
  const results = {
    summary: {
      totalPages: visited.size,
      startUrl,
      timestamp: new Date().toISOString()
    },
    flows: []
  };

  // Process each flow
  flows.forEach((pages, flowName) => {
    if (pages.length > 0) {
      const avgScore = pages.reduce((sum, p) => sum + p.score, 0) / pages.length;
      const priority = avgScore >= 9 ? 'critical' : avgScore >= 7 ? 'high' : 'medium';

      results.flows.push({
        name: flowName,
        priority,
        pages: pages.length,
        avgScore: avgScore.toFixed(1),
        steps: pages
      });
    }
  });

  // Print results
  console.log('\n' + '='.repeat(60));
  console.log('📊 DISCOVERY COMPLETE');
  console.log('='.repeat(60));
  console.log(`Total Pages Crawled: ${visited.size}`);
  console.log(`Flows Discovered: ${results.flows.length}`);

  results.flows.forEach((flow, i) => {
    console.log(`\n${i + 1}. ${flow.name} (${flow.priority})`);
    console.log(`   Pages: ${flow.pages}, Avg Score: ${flow.avgScore}/10`);
    flow.steps.forEach((step, idx) => {
      console.log(`   ${idx + 1}. ${step.pageType}: ${step.title.substring(0, 40)}`);
    });
  });

  // Save JSON
  const jsonFile = 'discovered-flows.json';
  fs.writeFileSync(jsonFile, JSON.stringify(results, null, 2));
  console.log(`\n💾 Saved: ${jsonFile}`);

  // Generate CSV files
  console.log('\n📄 GENERATING CSV FILES:');
  results.flows.forEach(flow => {
    const csv = generateCSV(flow);
    const filename = `discovered-${flow.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    fs.writeFileSync(filename, csv);
    console.log(`   ✅ ${filename} (${flow.pages} steps)`);
  });

  console.log('\n✨ Done! Upload CSV files to your web portal.\n');
  
  return results;
}

/**
 * Classify page based on URL patterns and title
 */
function classifyPage(url, title) {
  const urlLower = url.toLowerCase();
  const titleLower = title.toLowerCase();

  // Cart & Checkout (highest priority)
  if (urlLower.includes('checkout')) {
    return { flowName: 'Cart & Checkout', pageType: 'checkout', score: 10 };
  }
  if (urlLower.includes('cart') || urlLower.includes('basket')) {
    return { flowName: 'Cart & Checkout', pageType: 'cart', score: 9 };
  }
  if (urlLower.includes('payment') || urlLower.includes('billing')) {
    return { flowName: 'Cart & Checkout', pageType: 'payment', score: 10 };
  }

  // User Account
  if (urlLower.includes('login') || urlLower.includes('signin')) {
    return { flowName: 'User Account', pageType: 'login', score: 9 };
  }
  if (urlLower.includes('register') || urlLower.includes('signup')) {
    return { flowName: 'User Account', pageType: 'register', score: 9 };
  }
  if (urlLower.includes('account') || urlLower.includes('profile')) {
    return { flowName: 'User Account', pageType: 'account', score: 8 };
  }
  if (urlLower.includes('logout') || urlLower.includes('signout')) {
    return { flowName: 'User Account', pageType: 'logout', score: 5 };
  }

  // Product Browsing
  if (urlLower.includes('product')) {
    if (urlLower.includes('category') || urlLower.includes('list')) {
      return { flowName: 'Product Browsing', pageType: 'product-listing', score: 8 };
    }
    return { flowName: 'Product Browsing', pageType: 'product-detail', score: 8 };
  }
  if (urlLower.includes('category') || urlLower.includes('catalog')) {
    return { flowName: 'Product Browsing', pageType: 'category', score: 7 };
  }

  // Search
  if (urlLower.includes('search') || urlLower.includes('find')) {
    return { flowName: 'Search & Filter', pageType: 'search', score: 7 };
  }

  // Home page
  if (urlLower === url.replace(/\/$/, '') || urlLower.includes('/index') || urlLower.includes('/home')) {
    return { flowName: 'Product Browsing', pageType: 'home', score: 9 };
  }

  // Default
  return { flowName: 'Other', pageType: 'page', score: 5 };
}

/**
 * Generate CSV from flow
 */
function generateCSV(flow) {
  const lines = ['Step,UserAction,Transaction,TestData'];
  
  flow.steps.forEach((step, index) => {
    const stepNum = index + 1;
    let action = generateActionName(step.pageType, step.title);
    let transaction = step.pageType.replace(/-/g, '').replace(/\s+/g, '');
    
    lines.push(`${stepNum},${action},${transaction},`);
  });

  return lines.join('\n');
}

/**
 * Generate human-readable action names
 */
function generateActionName(pageType, title) {
  const actions = {
    'home': 'Navigate to home',
    'product-listing': 'Browse products',
    'product-detail': 'View product',
    'category': 'Browse category',
    'cart': 'View cart',
    'checkout': 'Proceed to checkout',
    'payment': 'Enter payment details',
    'login': 'Login',
    'register': 'Register account',
    'account': 'View account',
    'logout': 'Logout',
    'search': 'Search products'
  };

  return actions[pageType] || `Navigate to ${pageType}`;
}

// CLI usage
if (require.main === module) {
  const args = process.argv.slice(2);
  const url = args[0] || 'https://demo.opencart.com/';
  
  console.log('Usage: node simple-flow-discovery.js <url> [maxPages] [maxDepth]');
  console.log('Example: node simple-flow-discovery.js https://demo.opencart.com/ 10 2\n');

  const maxPages = parseInt(args[1]) || 10;
  const maxDepth = parseInt(args[2]) || 2;

  discoverFlows(url, { maxPages, maxDepth })
    .then(() => {
      console.log('✅ Flow discovery complete!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Error:', error.message);
      process.exit(1);
    });
}

module.exports = { discoverFlows };
