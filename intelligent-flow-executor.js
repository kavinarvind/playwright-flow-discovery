const { chromium } = require('playwright');

/**
 * Intelligent Flow Executor
 * 
 * Executes CSV-defined flows with automatic field discovery and mapping
 * No AI needed - uses smart heuristics
 */

class IntelligentFlowExecutor {
  constructor() {
    this.browser = null;
    this.context = null;
    this.page = null;
    this.discoveredMappings = new Map(); // Learned field mappings
    this.generatedScript = []; // Generated Playwright script
    this.cancelled = false; // Cancellation flag
  }
  
  /**
   * Stop execution
   */
  async stop() {
    this.cancelled = true;
    if (this.browser) {
      await this.browser.close().catch(console.error);
    }
  }

  /**
   * Execute flow from CSV data
   */
  async executeFlow(startUrl, flowData, options = {}) {
    const { headless = true, sessionId, onProgress = () => {}, checkCancelled = () => false } = options;

    onProgress({ type: 'info', message: 'Launching browser...' });

    this.browser = await chromium.launch({ headless, slowMo: headless ? 0 : 300 });
    this.context = await this.browser.newContext({
      recordHar: { 
        path: `outputs/session-${sessionId}.har`,
        mode: 'full'
      }
    });

    await this.context.tracing.start({ 
      screenshots: true, 
      snapshots: true 
    });

    this.page = await this.context.newPage();

    // Start generated script
    this.generatedScript = [
      `const { chromium } = require('playwright');`,
      ``,
      `(async () => {`,
      `  const browser = await chromium.launch({ headless: false });`,
      `  const context = await browser.newContext();`,
      `  const page = await context.newPage();`,
      ``,
      `  // Test Data - Modify these values`,
      `  const testData = {`
    ];

    try {
      // Navigate to start URL
      onProgress({ type: 'info', message: `Navigating to ${startUrl}` });
      await this.page.goto(startUrl);
      this.addToScript(`  await page.goto('${startUrl}');`);

      // Execute each step
      for (let i = 0; i < flowData.length; i++) {
        // Check if cancelled
        if (this.cancelled || checkCancelled()) {
          onProgress({ type: 'error', message: 'Execution cancelled by user' });
          if (this.browser) {
            await this.browser.close().catch(console.error);
          }
          return { success: false, cancelled: true };
        }
        
        const step = flowData[i];
        onProgress({ 
          type: 'progress', 
          current: i + 1, 
          total: flowData.length,
          step: `${step.userAction} (${step.transaction})` 
        });

        await this.executeStep(step, onProgress);
      }

      // Close script
      this.generatedScript.push(
        ``,
        `  await browser.close();`,
        `})();`
      );

      // Save trace
      await this.context.tracing.stop({ path: `outputs/trace-${sessionId}.zip` });

      // Save generated script
      const fs = require('fs').promises;
      await fs.writeFile(
        `outputs/generated-flow-${sessionId}.js`,
        this.generatedScript.join('\n')
      );

      onProgress({ 
        type: 'complete', 
        sessionId,
        mappings: Object.fromEntries(this.discoveredMappings),
        scriptPath: `generated-flow-${sessionId}.js`
      });

      return {
        success: true,
        sessionId,
        mappings: Object.fromEntries(this.discoveredMappings),
        scriptGenerated: true
      };

    } catch (error) {
      onProgress({ type: 'error', message: error.message });
      throw error;
    } finally {
      if (this.browser) {
        await this.browser.close();
      }
    }
  }

  /**
   * Execute a single step based on user action description
   */
  async executeStep(step, onProgress) {
    const intent = this.parseIntent(step.userAction);

    onProgress({ type: 'info', message: `Executing: ${step.userAction}` });
    this.addToScript(``, `  // Step ${step.step}: ${step.userAction}`);

    if (step.transaction) {
      this.addToScript(`  console.log('[Transaction Start] ${step.transaction}');`);
    }

    switch (intent.type) {
      case 'fill':
        await this.smartFill(step, onProgress);
        break;

      case 'click':
      case 'submit':
        await this.smartClick(step, onProgress);
        break;

      case 'navigate':
        if (intent.target) {
          await this.smartNavigate(intent.target, onProgress);
        }
        break;

      case 'wait':
        await this.page.waitForTimeout(intent.duration || 2000);
        this.addToScript(`  await page.waitForTimeout(${intent.duration || 2000});`);
        break;

      default:
        onProgress({ type: 'info', message: `Unknown action type, attempting smart detection...` });
        // Try to infer action from test data presence
        if (step.testData) {
          await this.smartFill(step, onProgress);
        } else {
          await this.smartClick(step, onProgress);
        }
    }

    if (step.transaction) {
      this.addToScript(`  console.log('[Transaction End] ${step.transaction}');`);
    }

    // Take screenshot
    const screenshotFile = `outputs/step-${step.step}-${step.transaction || 'action'}.png`;
    await this.page.screenshot({ path: screenshotFile, fullPage: false });
    this.addToScript(`  await page.screenshot({ path: 'step-${step.step}.png' });`);

    // Wait for page to stabilize
    await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  }

  /**
   * Parse user action into intent
   */
  parseIntent(userAction) {
    const action = userAction.toLowerCase();

    if (action.match(/fill|enter|input|type/)) {
      return { type: 'fill' };
    }

    if (action.match(/click|press|tap/)) {
      return { type: 'click' };
    }

    if (action.match(/submit|send|continue|next/)) {
      return { type: 'submit' };
    }

    if (action.match(/navigate|go to|visit/)) {
      const target = action.replace(/navigate|go to|visit/g, '').trim();
      return { type: 'navigate', target };
    }

    if (action.match(/wait/)) {
      const match = action.match(/(\d+)/);
      return { type: 'wait', duration: match ? parseInt(match[1]) : 2000 };
    }

    return { type: 'unknown' };
  }

  /**
   * Smart form filling with auto field discovery
   */
  async smartFill(step, onProgress) {
    const testData = this.parseTestData(step.testData);
    if (Object.keys(testData).length === 0) {
      onProgress({ type: 'info', message: 'No test data to fill' });
      return;
    }

    // Add test data to generated script (first occurrence only)
    for (const [key, value] of Object.entries(testData)) {
      if (!this.generatedScript.some(line => line.includes(`${key}:`))) {
        this.addToScript(`    ${key}: '${value}',`);
      }
    }

    // Discover fields on current page
    const fields = await this.discoverFields();
    onProgress({ type: 'info', message: `Discovered ${fields.length} fields on page` });

    // Match test data to fields
    for (const [key, value] of Object.entries(testData)) {
      const field = await this.findFieldForData(key, value, fields);
      
      if (!field) {
        throw new Error(`Cannot find field for "${key}". Page might not have this field, or add explicit selector.`);
      }

      onProgress({ type: 'info', message: `Filling ${key} → ${field.selector}` });
      
      // Fill the field
      await this.page.fill(field.selector, value.toString());
      
      // Save mapping
      this.discoveredMappings.set(key, field.selector);
      
      // Add to generated script
      this.addToScript(`  await page.fill('${field.selector}', testData.${key});`);
    }
  }

  /**
   * Smart button/link clicking
   */
  async smartClick(step, onProgress) {
    const buttonText = this.extractButtonText(step.userAction);
    
    // Try to find button by common patterns
    const button = await this.findButton(buttonText);
    
    if (!button) {
      throw new Error(`Cannot find clickable element. Try adding explicit selector or button text.`);
    }

    onProgress({ type: 'info', message: `Clicking: ${button.text || button.selector}` });
    
    await this.page.click(button.selector);
    this.addToScript(`  await page.click('${button.selector}');`);
    
    // Wait for navigation if triggered
    await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    this.addToScript(`  await page.waitForLoadState('networkidle');`);
  }

  /**
   * Smart navigation to internal pages
   */
  async smartNavigate(target, onProgress) {
    // Try to find link matching target
    const link = await this.findLink(target);
    
    if (link) {
      onProgress({ type: 'info', message: `Navigating via link: ${link.text}` });
      await this.page.click(link.selector);
      this.addToScript(`  await page.click('${link.selector}');`);
    } else {
      throw new Error(`Cannot find navigation link for "${target}"`);
    }
  }

  /**
   * Discover all fields on current page
   */
  async discoverFields() {
    const fields = await this.page.locator('input, select, textarea').all();
    const discovered = [];

    for (const field of fields) {
      try {
        const type = await field.getAttribute('type');
        
        // Skip hidden, submit, button fields
        if (type === 'hidden' || type === 'submit' || type === 'button') continue;

        discovered.push({
          selector: await this.generateSelector(field),
          type: type || 'text',
          name: await field.getAttribute('name'),
          id: await field.getAttribute('id'),
          placeholder: await field.getAttribute('placeholder'),
          label: await this.findLabel(field)
        });
      } catch (e) {
        // Field might not be accessible, skip it
      }
    }

    return discovered;
  }

  /**
   * Find best matching field for test data
   */
  async findFieldForData(dataKey, dataValue, fields) {
    const normalizedKey = dataKey.toLowerCase().replace(/[_-]/g, '');

    let bestMatch = null;
    let bestScore = 0;

    for (const field of fields) {
      let score = 0;

      // Exact name match (highest priority)
      if (field.name && field.name.toLowerCase().replace(/[_-]/g, '') === normalizedKey) {
        score += 100;
      }

      // Exact ID match
      if (field.id && field.id.toLowerCase().replace(/[_-]/g, '') === normalizedKey) {
        score += 90;
      }

      // Label contains key
      if (field.label && field.label.toLowerCase().includes(normalizedKey)) {
        score += 80;
      }

      // Placeholder contains key
      if (field.placeholder && field.placeholder.toLowerCase().includes(normalizedKey)) {
        score += 70;
      }

      // Partial name match
      if (field.name && field.name.toLowerCase().includes(normalizedKey)) {
        score += 40;
      }

      // Partial ID match
      if (field.id && field.id.toLowerCase().includes(normalizedKey)) {
        score += 30;
      }

      // Type matching
      if (this.isTypeMatch(dataKey, dataValue, field.type)) {
        score += 50;
      }

      if (score > bestScore) {
        bestScore = score;
        bestMatch = field;
      }
    }

    return bestScore > 0 ? bestMatch : null;
  }

  /**
   * Check if field type matches data
   */
  isTypeMatch(key, value, fieldType) {
    const keyLower = key.toLowerCase();
    
    if (keyLower.includes('email') && fieldType === 'email') return true;
    if (keyLower.includes('password') && fieldType === 'password') return true;
    if (keyLower.match(/age|year|zip/) && fieldType === 'number') return true;
    if (keyLower.includes('phone') && fieldType === 'tel') return true;
    
    return false;
  }

  /**
   * Find label for field
   */
  async findLabel(field) {
    try {
      const id = await field.getAttribute('id');
      if (id) {
        const label = await this.page.locator(`label[for="${id}"]`).first().textContent();
        if (label) return label.trim();
      }

      const parentLabel = await field.locator('xpath=ancestor::label').first().textContent();
      if (parentLabel) return parentLabel.trim();

    } catch (e) {
      // No label found
    }
    return '';
  }

  /**
   * Generate unique selector for field
   */
  async generateSelector(field) {
    const id = await field.getAttribute('id');
    if (id && !id.match(/^[0-9]/)) return `#${id}`;

    const name = await field.getAttribute('name');
    if (name) return `[name="${name}"]`;

    // Fallback to data-testid or nth-of-type
    const testId = await field.getAttribute('data-testid');
    if (testId) return `[data-testid="${testId}"]`;

    return null;
  }

  /**
   * Find button by text or type
   */
  async findButton(text) {
    const selectors = [
      'button[type="submit"]',
      'input[type="submit"]',
      'button:has-text("Next")',
      'button:has-text("Continue")',
      'button:has-text("Submit")',
      'button:has-text("Send")',
      'button:has-text("Get")',
      'button:has-text("Go")',
      '[role="button"]'
    ];

    if (text) {
      selectors.unshift(`button:has-text("${text}")`);
      selectors.unshift(`a:has-text("${text}")`);
    }

    for (const selector of selectors) {
      const count = await this.page.locator(selector).count();
      if (count > 0) {
        return { selector, text };
      }
    }

    return null;
  }

  /**
   * Find link by text
   */
  async findLink(text) {
    const selector = `a:has-text("${text}")`;
    const count = await this.page.locator(selector).count();
    
    if (count > 0) {
      const linkText = await this.page.locator(selector).first().textContent();
      return { selector, text: linkText };
    }

    return null;
  }

  /**
   * Parse test data from CSV format
   */
  parseTestData(testDataString) {
    if (!testDataString || testDataString === '-') return {};

    const data = {};
    const pairs = testDataString.split(',');

    for (const pair of pairs) {
      const [key, value] = pair.split('=').map(s => s.trim());
      if (key && value) {
        data[key] = value;
      }
    }

    return data;
  }

  /**
   * Extract button text from user action
   */
  extractButtonText(userAction) {
    const match = userAction.match(/click ["']?(.+?)["']?$/i);
    return match ? match[1] : null;
  }

  /**
   * Add line to generated Playwright script
   */
  addToScript(line) {
    this.generatedScript.push(line);
  }
}

module.exports = { IntelligentFlowExecutor };
