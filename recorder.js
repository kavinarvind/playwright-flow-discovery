const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');
const { findElement, clickAllLinksRobust, navigateRobust, clickRobust } = require('./robust-traversal');
const { findElementWithLLMFallback } = require('./llm-fallback');

/**
 * Playwright HAR Recorder with Smart Error Handling
 * Automatically traverses flow and records to HAR file
 */

// Configuration
const CONFIG = {
  headless: false,           // Show browser window
  slowMo: 300,              // Delay between actions (ms)
  timeout: 30000,           // Default timeout per action (ms)
  retryAttempts: 2,         // Retry failed steps
  waitAfterClick: 1000,     // Wait after clicks (ms)
  waitAfterNavigate: 2000,  // Wait after navigation (ms)
  screenshotOnError: true,  // Take screenshot when step fails
  continueOnError: false,   // Continue if a step fails
  useRobustTraversal: true, // Use smart selector strategies
  useLLMFallback: true     // Use Claude 3.5 Sonnet when patterns fail (costs ~$0.002/call)
};

async function executeFlow() {
  const flowFile = process.argv[2] || 'flow.txt';
  const harFile = process.argv[3] || 'output.har';
  
  console.log('🎬 Playwright HAR Recorder');
  console.log('==========================');
  console.log(`📖 Flow file: ${flowFile}`);
  console.log(`💾 HAR file: ${harFile}`);
  console.log('');

  // Read the flow file
  const flowContent = await fs.readFile(flowFile, 'utf-8');
  const steps = parseFlow(flowContent);
  
  console.log(`📋 Found ${steps.length} steps to execute\n`);

  // Launch browser with HAR recording
  const browser = await chromium.launch({ 
    headless: CONFIG.headless,
    slowMo: CONFIG.slowMo
  });
  
  const context = await browser.newContext({
    recordHar: { 
      path: harFile,
      mode: 'full'
    },
    ignoreHTTPSErrors: true
  });
  
  const page = await context.newPage();
  page.setDefaultTimeout(CONFIG.timeout);

  let successCount = 0;
  let failCount = 0;

  try {
    // Execute each step
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const stepNum = i + 1;
      
      console.log(`\n[${stepNum}/${steps.length}] ${step.action} ${step.param1 || ''}`);
      
      const success = await executeStepWithRetry(page, step, stepNum);
      
      if (success) {
        successCount++;
        console.log(`  ✅ Success`);
      } else {
        failCount++;
        console.log(`  ❌ Failed`);
        
        if (!CONFIG.continueOnError) {
          console.log(`\n⚠️  Stopping execution (continueOnError = false)`);
          break;
        }
      }
    }
    
    console.log('\n' + '='.repeat(50));
    console.log(`📊 Results: ${successCount} successful, ${failCount} failed`);
    
    if (failCount === 0) {
      console.log('✅ All steps completed successfully!');
    }
    
  } catch (error) {
    console.error('\n💥 Fatal error:', error.message);
  } finally {
    // Always save HAR file
    console.log('\n💾 Saving HAR file...');
    await context.close();
    await browser.close();
    
    console.log(`✅ HAR file saved: ${path.resolve(harFile)}`);
  }
}

/**
 * Execute a step with retry logic
 */
async function executeStepWithRetry(page, step, stepNum) {
  for (let attempt = 1; attempt <= CONFIG.retryAttempts; attempt++) {
    try {
      if (attempt > 1) {
        console.log(`  🔄 Retry attempt ${attempt}/${CONFIG.retryAttempts}`);
      }
      
      await executeStep(page, step);
      return true;
      
    } catch (error) {
      console.log(`  ⚠️  Attempt ${attempt} failed: ${error.message}`);
      
      if (CONFIG.screenshotOnError && attempt === CONFIG.retryAttempts) {
        const filename = `error-step-${stepNum}.png`;
        await page.screenshot({ path: filename }).catch(() => {});
        console.log(`  📸 Error screenshot: ${filename}`);
      }
      
      if (attempt === CONFIG.retryAttempts) {
        return false;
      }
      
      await page.waitForTimeout(1000);
    }
  }
  return false;
}

/**
 * Parse the flow file into executable steps
 */
function parseFlow(content) {
  const lines = content.split('\n');
  const steps = [];
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Skip empty lines and comments
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    
    // Parse step (format: ACTION | PARAM1 | PARAM2)
    const parts = trimmed.split('|').map(p => p.trim());
    
    steps.push({
      action: parts[0],
      param1: parts[1] || null,
      param2: parts[2] || null
    });
  }
  
  return steps;
}

/**
 * Execute a single step with smart waiting
 */
async function executeStep(page, step) {
  switch (step.action.toUpperCase()) {
    case 'NAVIGATE':
      if (CONFIG.useRobustTraversal) {
        await navigateRobust(page, step.param1, { waitUntil: 'networkidle' });
      } else {
        await page.goto(step.param1, { waitUntil: 'networkidle' });
        await page.waitForTimeout(CONFIG.waitAfterNavigate);
      }
      break;
      
    case 'CLICK':
      if (CONFIG.useRobustTraversal) {
        if (CONFIG.useLLMFallback) {
          // Try robust patterns first, then Claude if fails
          await clickRobust(page, step.param1, { waitAfter: CONFIG.waitAfterClick, useLLM: true });
        } else {
          // Just robust patterns
          await clickRobust(page, step.param1, { waitAfter: CONFIG.waitAfterClick });
        }
      } else {
        // Wait for element to be visible and clickable
        await page.waitForSelector(step.param1, { state: 'visible' });
        await page.click(step.param1);
        await page.waitForTimeout(CONFIG.waitAfterClick);
        // Wait for any loading to complete
        await page.waitForLoadState('networkidle').catch(() => {});
      }
      break;
      
    case 'FILL':
      if (CONFIG.useRobustTraversal) {
        const actualSelector = await findElement(page, step.param1);
        await page.fill(actualSelector, step.param2);
      } else {
        await page.waitForSelector(step.param1, { state: 'visible' });
        await page.fill(step.param1, step.param2);
      }
      break;
      
    case 'TYPE':
      await page.waitForSelector(step.param1, { state: 'visible' });
      await page.type(step.param1, step.param2);
      break;
      
    case 'PRESS':
      await page.press(step.param1, step.param2);
      await page.waitForTimeout(CONFIG.waitAfterClick);
      break;
      
    case 'WAIT':
      await page.waitForTimeout(parseInt(step.param1));
      break;
      
    case 'WAIT_FOR_SELECTOR':
      await page.waitForSelector(step.param1, { state: 'visible' });
      break;
      
    case 'SCREENSHOT':
      await page.screenshot({ path: step.param1, fullPage: false });
      console.log(`  📸 Saved: ${step.param1}`);
      break;
      
    case 'SCROLL':
      if (step.param1) {
        await page.locator(step.param1).scrollIntoViewIfNeeded();
      } else {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      }
      await page.waitForTimeout(500);
      break;
      
    case 'SELECT':
      await page.waitForSelector(step.param1, { state: 'visible' });
      await page.selectOption(step.param1, step.param2);
      break;
      
    case 'HOVER':
      await page.waitForSelector(step.param1, { state: 'visible' });
      await page.hover(step.param1);
      break;
      
    case 'GO_BACK':
      await page.goBack();
      break;
      
    case 'GO_FORWARD':
      await page.goForward();
      break;
      
    case 'RELOAD':
      await page.reload();
      break;
      
    case 'CLICK_ALL_LINKS':
      if (CONFIG.useRobustTraversal) {
        await clickAllLinksRobust(page, step.param1, {
          waitBetween: CONFIG.waitAfterClick,
          screenshot: step.param2 === 'screenshot'
        });
      } else {
        // Original simple implementation
        await page.waitForSelector(step.param1).catch(() => {});
        await page.waitForTimeout(1000);
        
        const linkCount = await page.locator(step.param1).count();
        console.log(`  📌 Found ${linkCount} links`);
        
        if (linkCount === 0) {
          console.log(`  ⚠️  No links found with selector: ${step.param1}`);
          break;
        }
        
        for (let i = 0; i < linkCount; i++) {
          try {
            // Re-query each time to handle DOM changes
            const link = page.locator(step.param1).nth(i);
            const linkText = await link.textContent().catch(() => 'Unknown');
            
            console.log(`  [${i + 1}/${linkCount}] Clicking: "${linkText?.trim()}"`);
            
            // Click and wait for page to load
            await link.click();
            await page.waitForLoadState('domcontentloaded').catch(() => {});
            await page.waitForTimeout(CONFIG.waitAfterClick);
            
            // Take screenshot if requested
            if (step.param2 === 'screenshot') {
              const filename = `link-${i + 1}.png`;
              await page.screenshot({ path: filename });
              console.log(`    📸 ${filename}`);
            }
            
          } catch (error) {
            console.log(`  ⚠️  Link ${i + 1} failed: ${error.message}`);
            // Continue with next link
          }
        }
      }
      break;
      
    default:
      console.warn(`  ⚠️  Unknown action: ${step.action}`);
  }
}

// Run the script
executeFlow().catch(console.error);
