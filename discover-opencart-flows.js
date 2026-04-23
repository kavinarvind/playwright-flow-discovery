/**
 * High-Level Flow Discovery for OpenCart Demo
 * 
 * Three approaches to discover traversal flows:
 * 1. AI-Powered (Crawlee + Claude Vision) - Most intelligent
 * 2. Playwright Smart Crawler - No crawlee, rule-based
 * 3. Manual Template - Simple predefined flows
 */

const { IntelligentFlowDiscovery } = require('./flow-discovery');
const { chromium } = require('playwright');
const fs = require('fs');

// ============================================
// APPROACH 1: AI-Powered with Crawlee + Claude
// ============================================

async function discoverWithAI() {
  console.log('🤖 Approach 1: AI-Powered Discovery (Crawlee + Claude Vision)');
  console.log('='.repeat(60));
  
  const discovery = new IntelligentFlowDiscovery();
  
  const result = await discovery.discoverFlows('https://demo.opencart.com/', {
    maxPages: 15,  // Crawl up to 15 pages
    maxDepth: 2,   // 2 levels deep
    onProgress: (event) => {
      if (event.type === 'info') {
        console.log(`ℹ️  ${event.message}`);
      } else if (event.type === 'analysis') {
        console.log(`✅ Analyzed: ${event.url}`);
        console.log(`   Type: ${event.analysis.pageType}, Score: ${event.analysis.performanceScore}/10`);
        console.log(`   Flow: ${event.analysis.suggestedFlow}`);
      }
    }
  });

  console.log('\n📊 DISCOVERY SUMMARY:');
  console.log(`   Total Pages: ${result.summary.totalPages}`);
  console.log(`   Total Flows: ${result.summary.totalFlows}`);
  console.log(`   Avg Performance Score: ${result.summary.averageScore.toFixed(1)}/10`);
  console.log(`   High Priority Flows: ${result.summary.highPriorityFlows}`);

  console.log('\n🎯 DISCOVERED FLOWS:');
  result.flows.forEach((flow, i) => {
    console.log(`\n${i + 1}. ${flow.name} (${flow.priority} priority)`);
    console.log(`   Pages: ${flow.pages.length}`);
    console.log(`   Avg Score: ${flow.avgScore.toFixed(1)}/10`);
    flow.pages.forEach(page => {
      console.log(`   - ${page.pageType}: ${page.url}`);
    });
  });

  // Save to JSON
  fs.writeFileSync('opencart-flows-ai.json', JSON.stringify(result, null, 2));
  console.log('\n💾 Saved to: opencart-flows-ai.json');
  
  return result;
}

// ============================================
// APPROACH 2: Playwright Smart Crawler (No AI)
// ============================================

async function discoverWithPlaywright() {
  console.log('\n🎭 Approach 2: Playwright Smart Crawler (No Crawlee, Rule-Based)');
  console.log('='.repeat(60));
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  
  const visited = new Set();
  const flows = {
    'Product Browsing': [],
    'Cart & Checkout': [],
    'User Account': [],
    'Search & Filter': [],
    'Other': []
  };
  
  async function crawlPage(url, depth = 0) {
    if (depth > 2 || visited.has(url) || visited.size >= 15) return;
    visited.add(url);
    
    console.log(`📄 Crawling: ${url} (depth: ${depth})`);
    
    try {
      // Try networkidle first, fallback to domcontentloaded
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 10000 });
      } catch (e) {
        console.log(`   ⚠️  Networkidle timeout, using domcontentloaded...`);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 5000 });
        await page.waitForTimeout(1000); // Give it a second to load
      }
      const title = await page.title();
      
      // Classify page by URL patterns and content
      let flowType = 'Other';
      let pageType = 'unknown';
      let score = 5;
      
      if (url.includes('product') || url.includes('category')) {
        flowType = 'Product Browsing';
        pageType = url.includes('category') ? 'product-listing' : 'product-detail';
        score = 8;
      } else if (url.includes('cart') || url.includes('checkout')) {
        flowType = 'Cart & Checkout';
        pageType = url.includes('checkout') ? 'checkout' : 'cart';
        score = 10;
      } else if (url.includes('account') || url.includes('login') || url.includes('register')) {
        flowType = 'User Account';
        pageType = url.includes('login') ? 'login' : url.includes('register') ? 'register' : 'account';
        score = 9;
      } else if (url.includes('search') || url.includes('filter')) {
        flowType = 'Search & Filter';
        pageType = 'search';
        score = 7;
      } else if (url === 'https://demo.opencart.com/' || url === 'https://demo.opencart.com/index.php?route=common/home') {
        flowType = 'Product Browsing';
        pageType = 'home';
        score = 9;
      }
      
      flows[flowType].push({
        url,
        title,
        pageType,
        score,
        depth
      });
      
      console.log(`   ✅ ${pageType} (score: ${score}/10) → ${flowType}`);
      
      // Get links to crawl
      if (depth < 2) {
        const links = await page.$$eval('a', anchors => 
          anchors
            .map(a => a.href)
            .filter(href => href && href.startsWith('https://demo.opencart.com'))
            .slice(0, 10)
        );
        
        for (const link of links) {
          if (!visited.has(link)) {
            await crawlPage(link, depth + 1);
          }
        }
      }
    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
    }
  }
  
  await crawlPage('https://demo.opencart.com/');
  await browser.close();
  
  // Build flow summary
  const result = {
    flows: Object.entries(flows)
      .filter(([_, pages]) => pages.length > 0)
      .map(([name, pages]) => ({
        name,
        pages,
        avgScore: pages.reduce((sum, p) => sum + p.score, 0) / pages.length,
        priority: pages.some(p => p.score >= 9) ? 'high' : 'medium'
      })),
    summary: {
      totalPages: visited.size,
      totalFlows: Object.values(flows).filter(pages => pages.length > 0).length
    }
  };
  
  console.log('\n📊 DISCOVERY SUMMARY:');
  console.log(`   Total Pages: ${result.summary.totalPages}`);
  console.log(`   Total Flows: ${result.summary.totalFlows}`);
  
  console.log('\n🎯 DISCOVERED FLOWS:');
  result.flows.forEach((flow, i) => {
    console.log(`\n${i + 1}. ${flow.name} (${flow.priority} priority)`);
    console.log(`   Pages: ${flow.pages.length}`);
    console.log(`   Avg Score: ${flow.avgScore.toFixed(1)}/10`);
    flow.pages.forEach(page => {
      console.log(`   - ${page.pageType}: ${page.url}`);
    });
  });
  
  fs.writeFileSync('opencart-flows-playwright.json', JSON.stringify(result, null, 2));
  console.log('💾 Saved JSON: opencart-flows-playwright.json');
  
  // Generate CSV files from discovered flows
  console.log('\n📄 GENERATING CSV FILES:');
  result.flows.forEach((flow) => {
    const csv = ['Step,UserAction,Transaction,TestData'];
    flow.pages.forEach((page, index) => {
      const step = index + 1;
      let action = '';
      let transaction = page.pageType.replace(/-/g, '');
      
      // Generate action based on page type
      if (page.pageType === 'home') {
        action = 'Navigate to home';
      } else if (page.pageType === 'product-listing') {
        action = 'Browse products';
      } else if (page.pageType === 'product-detail') {
        action = 'View product';
      } else if (page.pageType === 'cart') {
        action = 'View cart';
      } else if (page.pageType === 'checkout') {
        action = 'Proceed to checkout';
      } else if (page.pageType === 'login') {
        action = 'Login';
      } else if (page.pageType === 'register') {
        action = 'Register';
      } else if (page.pageType === 'account') {
        action = 'View account';
      } else if (page.pageType === 'search') {
        action = 'Search products';
      } else {
        action = `Navigate to ${page.pageType}`;
      }
      
      csv.push(`${step},${action},${transaction},`);
    });
    
    const filename = `discovered-${flow.name.toLowerCase().replace(/\s+/g, '-').replace(/&/g, 'and')}.csv`;
    fs.writeFileSync(filename, csv.join('\n'));
    console.log(`   ✅ ${filename} (${flow.pages.length} steps)`);
  });
  
  return result;
}

// ============================================
// APPROACH 3: Template-Based (Fastest)
// ============================================

function generateTemplateFlows() {
  console.log('\n📋 Approach 3: Template-Based Flows (Instant)');
  console.log('='.repeat(60));
  
  const flows = {
    'Product Browse & Purchase': {
      priority: 'critical',
      description: 'User browses products and completes checkout',
      steps: [
        { step: 1, action: 'Navigate to home', transaction: 'Start', url: 'https://demo.opencart.com/' },
        { step: 2, action: 'Browse category', transaction: 'Browse', url: 'https://demo.opencart.com/index.php?route=product/category&path=20' },
        { step: 3, action: 'View product', transaction: 'ViewProduct', url: 'https://demo.opencart.com/index.php?route=product/product&product_id=40' },
        { step: 4, action: 'Add to cart', transaction: 'AddToCart', testData: 'quantity=1' },
        { step: 5, action: 'View cart', transaction: 'Cart', url: 'https://demo.opencart.com/index.php?route=checkout/cart' },
        { step: 6, action: 'Proceed to checkout', transaction: 'Checkout', url: 'https://demo.opencart.com/index.php?route=checkout/checkout' }
      ]
    },
    'User Registration & Login': {
      priority: 'high',
      description: 'New user registers and logs in',
      steps: [
        { step: 1, action: 'Navigate to home', transaction: 'Start', url: 'https://demo.opencart.com/' },
        { step: 2, action: 'Go to register', transaction: 'Register', url: 'https://demo.opencart.com/index.php?route=account/register' },
        { step: 3, action: 'Fill registration form', transaction: 'FillRegister', testData: 'firstname=John,lastname=Doe,email=john@example.com,password=Test123' },
        { step: 4, action: 'Submit registration', transaction: 'SubmitRegister' },
        { step: 5, action: 'Logout', transaction: 'Logout', url: 'https://demo.opencart.com/index.php?route=account/logout' },
        { step: 6, action: 'Login again', transaction: 'Login', url: 'https://demo.opencart.com/index.php?route=account/login' },
        { step: 7, action: 'Fill login form', transaction: 'FillLogin', testData: 'email=john@example.com,password=Test123' },
        { step: 8, action: 'Submit login', transaction: 'SubmitLogin' }
      ]
    },
    'Product Search': {
      priority: 'medium',
      description: 'User searches for products',
      steps: [
        { step: 1, action: 'Navigate to home', transaction: 'Start', url: 'https://demo.opencart.com/' },
        { step: 2, action: 'Enter search term', transaction: 'Search', testData: 'query=macbook' },
        { step: 3, action: 'Submit search', transaction: 'SubmitSearch' },
        { step: 4, action: 'View search results', transaction: 'ViewResults' },
        { step: 5, action: 'View product from results', transaction: 'ViewProduct' }
      ]
    }
  };
  
  console.log('\n🎯 TEMPLATE FLOWS:');
  Object.entries(flows).forEach(([name, flow], i) => {
    console.log(`\n${i + 1}. ${name} (${flow.priority} priority)`);
    console.log(`   Description: ${flow.description}`);
    console.log(`   Steps: ${flow.steps.length}`);
  });
  
  // Convert to CSV format for CSV Flow executor
  Object.entries(flows).forEach(([name, flow]) => {
    const csv = ['Step,UserAction,Transaction,TestData'];
    flow.steps.forEach(step => {
      csv.push(`${step.step},${step.action},${step.transaction},${step.testData || ''}`);
    });
    
    const filename = `opencart-${name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    fs.writeFileSync(filename, csv.join('\n'));
    console.log(`\n💾 Saved CSV: ${filename}`);
  });
  
  fs.writeFileSync('opencart-flows-template.json', JSON.stringify(flows, null, 2));
  console.log('💾 Saved JSON: opencart-flows-template.json');
  
  return flows;
}

// ============================================
// MAIN: Choose Your Approach
// ============================================

async function main() {
  const approach = process.argv[2] || 'template';
  
  console.log('🔍 OpenCart Flow Discovery Tool');
  console.log('='.repeat(60));
  console.log('\nUsage: node discover-opencart-flows.js [approach]');
  console.log('\nApproaches:');
  console.log('  ai         - AI-Powered (Crawlee + Claude Vision) - Most intelligent');
  console.log('  playwright - Smart Crawler (Playwright only) - Fast, rule-based');
  console.log('  template   - Pre-defined templates - Instant');
  console.log('='.repeat(60));
  console.log(`\nSelected: ${approach}\n`);
  
  try {
    if (approach === 'ai') {
      await discoverWithAI();
    } else if (approach === 'playwright') {
      await discoverWithPlaywright();
    } else if (approach === 'template') {
      generateTemplateFlows();
    } else {
      console.log('❌ Unknown approach. Use: ai, playwright, or template');
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  discoverWithAI,
  discoverWithPlaywright,
  generateTemplateFlows
};
