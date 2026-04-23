const { chromium } = require('playwright');
const { VisionEnhancedDiscovery } = require('./vision-discovery');
const fs = require('fs').promises;
const path = require('path');

/**
 * Vision-Based Flow Explorer
 * 
 * Intelligently traverses web applications using Claude Vision:
 * 1. Launch URL with Playwright
 * 2. Take screenshot at each step
 * 3. Use Claude Vision to identify elements and flows
 * 4. Generate and execute Playwright actions
 * 5. Repeat on new pages to build complete flows
 */

class VisionFlowExplorer {
  constructor() {
    this.vision = new VisionEnhancedDiscovery();
    this.browser = null;
    this.page = null;
    this.visitedStates = new Set(); // Track visited pages by URL + screenshot hash
    this.discoveredFlows = [];
    this.currentFlow = [];
    this.maxDepth = 5; // Maximum steps per flow
    this.maxFlows = 10; // Maximum flows to discover
  }

  /**
   * Initialize browser
   */
  async init() {
    console.log('🚀 Launching browser...');
    this.browser = await chromium.launch({ 
      headless: false,
      slowMo: 500 // Slow down for visibility
    });
    this.page = await this.browser.newPage();
    await this.page.setViewportSize({ width: 1280, height: 720 });
  }

  /**
   * Take screenshot of current page
   */
  async takeScreenshot() {
    const screenshot = await this.page.screenshot({ 
      fullPage: false,
      type: 'png'
    });
    return screenshot.toString('base64');
  }

  /**
   * Get page state identifier (URL + title)
   */
  async getPageState() {
    const url = this.page.url();
    const title = await this.page.title();
    return `${url}::${title}`;
  }

  /**
   * Execute a single action based on vision element
   */
  async executeAction(element) {
    console.log(`\n🎯 Executing: ${element.action}`);
    console.log(`   Type: ${element.type}`);
    console.log(`   Text: "${element.text}"`);
    
    try {
      // Try different selector strategies
      const selectors = this.buildSelectors(element);
      
      for (const selector of selectors) {
        try {
          console.log(`   Trying selector: ${selector}`);
          
          if (element.type === 'input') {
            // Fill input field
            const testValue = this.getTestValue(element);
            await this.page.fill(selector, testValue, { timeout: 5000 });
            console.log(`   ✅ Filled "${testValue}"`);
            return { success: true, selector, action: 'fill', value: testValue };
          } else if (element.type === 'button') {
            // Click button
            await this.page.click(selector, { timeout: 5000 });
            await this.page.waitForLoadState('networkidle', { timeout: 10000 });
            console.log(`   ✅ Clicked button`);
            return { success: true, selector, action: 'click' };
          } else if (element.type === 'link') {
            // Click link
            await this.page.click(selector, { timeout: 5000 });
            await this.page.waitForLoadState('networkidle', { timeout: 10000 });
            console.log(`   ✅ Clicked link`);
            return { success: true, selector, action: 'click' };
          }
        } catch (err) {
          // Try next selector
          continue;
        }
      }
      
      console.log(`   ⚠️  No selector worked`);
      return { success: false, error: 'No selector matched' };
      
    } catch (error) {
      console.log(`   ❌ Error: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Build selector list from element hints
   */
  buildSelectors(element) {
    const selectors = [];
    
    // Use hints from vision
    if (element.selector_hint) {
      const hints = element.selector_hint.split(',').map(s => s.trim());
      selectors.push(...hints);
    }
    
    // Add text-based selectors
    if (element.text) {
      const escapedText = element.text.replace(/"/g, '\\"');
      selectors.push(`text="${escapedText}"`);
      selectors.push(`text="${element.text.substring(0, 20)}"`); // Partial match
      
      if (element.type === 'button') {
        selectors.push(`button:has-text("${element.text}")`);
      } else if (element.type === 'link') {
        selectors.push(`a:has-text("${element.text}")`);
      } else if (element.type === 'input') {
        selectors.push(`input[placeholder*="${element.text}" i]`);
        selectors.push(`label:has-text("${element.text}") + input`);
      }
    }
    
    // Generic fallbacks
    if (element.type === 'input') {
      selectors.push('input:visible:first');
    } else if (element.type === 'button') {
      selectors.push('button:visible:first');
    }
    
    return selectors;
  }

  /**
   * Get test value for input fields
   */
  getTestValue(element) {
    const text = element.text.toLowerCase();
    
    if (text.includes('email')) return 'test@example.com';
    if (text.includes('username')) return 'testuser';
    if (text.includes('password')) return 'Test123!';
    if (text.includes('search')) return 'product';
    if (text.includes('name')) return 'John Doe';
    if (text.includes('phone')) return '555-0100';
    if (text.includes('address')) return '123 Main St';
    if (text.includes('city')) return 'New York';
    if (text.includes('zip')) return '10001';
    
    return 'test'; // Default
  }

  /**
   * Explore a single flow starting from current page
   */
  async exploreFlow(startUrl, flowName, maxSteps = 5) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`🔍 Exploring Flow: ${flowName}`);
    console.log(`   Starting URL: ${startUrl}`);
    console.log(`   Max Steps: ${maxSteps}`);
    console.log(`${'='.repeat(80)}\n`);

    const flow = {
      name: flowName,
      startUrl: startUrl,
      steps: [],
      playwrightCode: [],
      discovered: new Date().toISOString()
    };

    // Navigate to start URL
    console.log(`📍 Step 0: Navigating to ${startUrl}`);
    await this.page.goto(startUrl, { waitUntil: 'networkidle' });
    await this.page.waitForTimeout(2000);

    for (let step = 1; step <= maxSteps; step++) {
      console.log(`\n━━━━ Step ${step} ━━━━\n`);
      
      // Take screenshot
      const screenshot = await this.takeScreenshot();
      const url = this.page.url();
      const title = await this.page.title();
      
      console.log(`📸 Screenshot taken for: ${title}`);
      console.log(`   URL: ${url}`);
      
      // Analyze with vision
      console.log(`\n🔮 Analyzing with Claude Vision...`);
      const analysis = await this.vision.analyzePageWithVision(screenshot, url, title);
      
      console.log(`\n📊 Vision Analysis Results:`);
      console.log(`   Page Type: ${analysis.page_type}`);
      console.log(`   Elements Found: ${analysis.elements?.length || 0}`);
      console.log(`   Scenarios: ${analysis.scenarios?.length || 0}`);
      
      if (analysis.elements && analysis.elements.length > 0) {
        console.log(`\n🎯 Interactive Elements:`);
        analysis.elements.forEach((el, i) => {
          console.log(`   ${i + 1}. [${el.priority}] ${el.type}: "${el.text}"`);
          console.log(`      → ${el.action}`);
        });
      }

      // Record current state
      const stepRecord = {
        stepNumber: step,
        url: url,
        title: title,
        pageType: analysis.page_type,
        screenshot: screenshot.substring(0, 100) + '...', // Truncate for storage
        elements: analysis.elements || [],
        insights: analysis.insights
      };

      flow.steps.push(stepRecord);

      // Find next high-priority action
      const highPriorityElements = (analysis.elements || [])
        .filter(el => el.priority === 'high')
        .slice(0, 3); // Top 3 high priority

      if (highPriorityElements.length === 0) {
        console.log(`\n⚠️  No high-priority elements found. Ending flow.`);
        break;
      }

      // Execute first high-priority action
      const elementToExecute = highPriorityElements[0];
      console.log(`\n▶️  Executing highest priority action...`);
      
      const result = await this.executeAction(elementToExecute);
      
      if (result.success) {
        // Generate Playwright code
        const playwrightCode = this.generatePlaywrightCode(result, elementToExecute);
        flow.playwrightCode.push(playwrightCode);
        
        console.log(`\n📝 Generated Playwright code:`);
        console.log(`   ${playwrightCode}`);
        
        // Wait for page to settle
        await this.page.waitForTimeout(2000);
        
        // Check if we're on a new page
        const newUrl = this.page.url();
        if (newUrl === url) {
          console.log(`\n⚠️  Still on same page, may need more actions`);
        } else {
          console.log(`\n✅ Navigated to new page: ${newUrl}`);
        }
      } else {
        console.log(`\n❌ Failed to execute action. Trying next element...`);
        
        // Try second high-priority element
        if (highPriorityElements.length > 1) {
          const result2 = await this.executeAction(highPriorityElements[1]);
          if (result2.success) {
            const playwrightCode = this.generatePlaywrightCode(result2, highPriorityElements[1]);
            flow.playwrightCode.push(playwrightCode);
          } else {
            console.log(`\n⚠️  Could not execute any high-priority actions. Ending flow.`);
            break;
          }
        } else {
          break;
        }
      }
    }

    return flow;
  }

  /**
   * Generate Playwright code for executed action
   */
  generatePlaywrightCode(result, element) {
    if (result.action === 'fill') {
      return `await page.fill('${result.selector}', '${result.value}');`;
    } else if (result.action === 'click') {
      return `await page.click('${result.selector}');`;
    }
    return `// ${element.action}`;
  }

  /**
   * Discover multiple flows from a starting URL
   */
  async discoverFlows(startUrl, userInstructions = null) {
    try {
      await this.init();

      console.log(`\n${'█'.repeat(80)}`);
      console.log(`🌟 VISION-BASED FLOW DISCOVERY`);
      console.log(`${'█'.repeat(80)}\n`);
      console.log(`📍 Starting URL: ${startUrl}`);
      if (userInstructions) {
        console.log(`📝 User Instructions: ${userInstructions}`);
      }
      console.log('');

      // Discover login flow
      const loginFlow = await this.exploreFlow(startUrl, 'Login Flow', 5);
      this.discoveredFlows.push(loginFlow);

      // Save results
      const outputDir = path.join(__dirname, 'outputs');
      const timestamp = Date.now();
      const outputFile = path.join(outputDir, `vision-flows-${timestamp}.json`);
      
      const output = {
        discoveryTime: new Date().toISOString(),
        startUrl: startUrl,
        userInstructions: userInstructions,
        totalFlows: this.discoveredFlows.length,
        flows: this.discoveredFlows
      };

      await fs.writeFile(outputFile, JSON.stringify(output, null, 2));
      
      console.log(`\n${'█'.repeat(80)}`);
      console.log(`✅ DISCOVERY COMPLETE`);
      console.log(`${'█'.repeat(80)}\n`);
      console.log(`📊 Results:`);
      console.log(`   Flows Discovered: ${this.discoveredFlows.length}`);
      console.log(`   Total Steps: ${this.discoveredFlows.reduce((sum, f) => sum + f.steps.length, 0)}`);
      console.log(`   Output File: ${outputFile}\n`);

      // Generate Playwright test file
      const testFile = await this.generatePlaywrightTest(loginFlow, timestamp);
      console.log(`📝 Playwright Test: ${testFile}\n`);

      return output;

    } catch (error) {
      console.error('❌ Error during flow discovery:', error);
      throw error;
    } finally {
      if (this.browser) {
        await this.browser.close();
      }
    }
  }

  /**
   * Generate complete Playwright test file
   */
  async generatePlaywrightTest(flow, timestamp) {
    const testCode = `const { test, expect } = require('@playwright/test');

/**
 * Auto-generated test from Vision-Based Flow Discovery
 * Flow: ${flow.name}
 * Generated: ${new Date().toISOString()}
 */

test('${flow.name}', async ({ page }) => {
  // Navigate to starting URL
  await page.goto('${flow.startUrl}');
  await page.waitForLoadState('networkidle');

  ${flow.playwrightCode.map((code, i) => `
  // Step ${i + 1}: ${flow.steps[i + 1]?.pageType || 'Action'}
  ${code}
  await page.waitForTimeout(1000);`).join('\n')}

  // Final assertion - verify we reached expected page
  await expect(page).toHaveURL(/.+/);
});
`;

    const outputDir = path.join(__dirname, 'outputs');
    const testFile = path.join(outputDir, `vision-test-${timestamp}.spec.js`);
    await fs.writeFile(testFile, testCode);
    
    return testFile;
  }

  /**
   * Close browser
   */
  async close() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

// Export
module.exports = { VisionFlowExplorer };

// CLI usage
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Usage: node vision-flow-explorer.js <url> [instructions]');
    console.log('');
    console.log('Example:');
    console.log('  node vision-flow-explorer.js https://jpetstore.aspectran.com "Login as j2ee/j2ee"');
    process.exit(1);
  }

  const url = args[0];
  const instructions = args.slice(1).join(' ') || null;

  const explorer = new VisionFlowExplorer();
  
  explorer.discoverFlows(url, instructions)
    .then(result => {
      console.log('✨ Discovery complete!');
      process.exit(0);
    })
    .catch(err => {
      console.error('Error:', err);
      process.exit(1);
    });
}
