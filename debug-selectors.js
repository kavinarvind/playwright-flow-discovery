const { chromium } = require('playwright');

/**
 * Debug script to find the correct selectors on iLead Tax Vault
 */

async function debugSelectors() {
  console.log('🔍 Starting selector debugger...\n');

  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 1000
  });
  
  const page = await browser.newPage();

  try {
    // Navigate to login page
    console.log('📍 Navigating to login page...');
    await page.goto('https://secure.ileadtaxvault.com/accounts/login/?next=/');
    await page.waitForTimeout(3000);
    
    // Find email field
    console.log('\n📧 Looking for email field...');
    const emailSelectors = [
      'input[type="email"]',
      'input[name="email"]',
      'input[name="username"]',
      '#id_username',
      '#email',
      'input[placeholder*="email" i]',
      'input[autocomplete="email"]'
    ];
    
    for (const selector of emailSelectors) {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const attrs = await page.locator(selector).first().evaluate(el => ({
          tag: el.tagName,
          type: el.type,
          name: el.name,
          id: el.id,
          class: el.className,
          placeholder: el.placeholder
        }));
        console.log(`  ✅ ${selector} - Found ${count} element(s)`);
        console.log(`     Details:`, attrs);
      }
    }
    
    // Find password field
    console.log('\n🔒 Looking for password field...');
    const passwordSelectors = [
      'input[type="password"]',
      'input[name="password"]',
      '#id_password',
      '#password'
    ];
    
    for (const selector of passwordSelectors) {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const attrs = await page.locator(selector).first().evaluate(el => ({
          tag: el.tagName,
          type: el.type,
          name: el.name,
          id: el.id,
          class: el.className
        }));
        console.log(`  ✅ ${selector} - Found ${count} element(s)`);
        console.log(`     Details:`, attrs);
      }
    }
    
    // Find submit button
    console.log('\n🔘 Looking for submit button...');
    const buttonSelectors = [
      'button[type="submit"]',
      'input[type="submit"]',
      'button:has-text("Log")',
      'button:has-text("Sign")',
      'input[value*="Log"]',
      '.btn-primary',
      'form button',
      'form input[type="submit"]'
    ];
    
    for (const selector of buttonSelectors) {
      const count = await page.locator(selector).count();
      if (count > 0) {
        for (let i = 0; i < count; i++) {
          const attrs = await page.locator(selector).nth(i).evaluate(el => ({
            tag: el.tagName,
            type: el.type,
            text: el.textContent?.trim(),
            value: el.value,
            id: el.id,
            class: el.className
          }));
          console.log(`  ✅ ${selector} [${i}] - Found`);
          console.log(`     Details:`, attrs);
        }
      }
    }
    
    // Get all form elements
    console.log('\n📋 All form elements:');
    const formInfo = await page.evaluate(() => {
      const forms = Array.from(document.querySelectorAll('form'));
      return forms.map(form => ({
        action: form.action,
        method: form.method,
        inputs: Array.from(form.querySelectorAll('input, button')).map(el => ({
          tag: el.tagName,
          type: el.type,
          name: el.name,
          id: el.id,
          class: el.className,
          value: el.value,
          text: el.textContent?.trim()
        }))
      }));
    });
    
    console.log(JSON.stringify(formInfo, null, 2));
    
    // Fill the form
    console.log('\n📝 Attempting to fill form...');
    await page.fill('input[type="email"], input[name="email"], input[name="username"]', 'rkavinarvind@gmail.com');
    console.log('  ✅ Email filled');
    
    await page.fill('input[type="password"]', 'Kavin#il01');
    console.log('  ✅ Password filled');
    
    await page.screenshot({ path: 'debug-before-submit.png' });
    console.log('  📸 Screenshot saved: debug-before-submit.png');
    
    console.log('\n⏸️  Script paused. Browser will stay open for 30 seconds.');
    console.log('   Inspect the page to find the correct submit button selector.');
    console.log('   Press Ctrl+C to exit early.\n');
    
    await page.waitForTimeout(30000);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
  } finally {
    await browser.close();
  }
}

debugSelectors().catch(console.error);
