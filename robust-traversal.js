const { chromium } = require('playwright');
const fs = require('fs').promises;

/**
 * Advanced Traversal Strategies
 * Handles dynamic content, missing elements, and navigation issues
 */

// Multiple selector strategies to try in order
const SELECTOR_STRATEGIES = {
  // Try multiple common patterns for navigation links
  'nav-links': [
    'nav a',
    '.sidebar a',
    'aside a',
    '[role="navigation"] a',
    '.nav a',
    '.menu a',
    'ul.navigation a',
    '#sidebar a',
    '.side-nav a'
  ],
  
  // Common submit button patterns
  'submit-button': [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:has-text("Submit")',
    'button:has-text("Sign in")',
    'button:has-text("Log in")',
    '[role="button"]:has-text("Submit")'
  ],
  
  // Common email input patterns
  'email-input': [
    'input[type="email"]',
    'input[name="email"]',
    'input[name="username"]',
    'input[name="login"]',
    '#email',
    '#username',
    'input[autocomplete="email"]',
    '#id_username',  // Django default
    'input[placeholder*="email" i]',  // Placeholder contains "email"
    'input[placeholder*="user" i]',   // Placeholder contains "user"
    'input[type="text"][name*="user" i]',  // Name contains "user"
    'input[type="text"][name*="login" i]', // Name contains "login"
    'form input[type="text"]:first-of-type', // First text input in form
    'input[type="text"]:visible:first'  // First visible text input (last resort)
  ],
  
  // Common logout/signout patterns
  'logout': [
    'text=Sign out',
    'text=Signout',
    'text=Sign Out',
    'text=SIGN OUT',
    'text=Logout',
    'text=Log out',
    'text=Log Out',
    'text=LOG OUT',
    'a:has-text("Sign out")',
    'a:has-text("Signout")',
    'a:has-text("sign out")',
    'a:has-text("signout")',
    'button:has-text("Sign out")',
    'button:has-text("Signout")',
    'button:has-text("sign out")',
    'button:has-text("signout")',
    '[href*="logout"]',
    '[href*="signout"]',
    '[href*="sign-out"]',
    '[aria-label*="logout" i]',
    '[aria-label*="signout" i]',
    '[aria-label*="sign out" i]'
  ]
};

/**
 * Smart selector that tries multiple strategies
 */
async function findElement(page, selector) {
  // If it's a strategy name, try all patterns
  if (SELECTOR_STRATEGIES[selector]) {
    for (const pattern of SELECTOR_STRATEGIES[selector]) {
      try {
        await page.waitForSelector(pattern, { timeout: 2000, state: 'visible' });
        console.log(`  ✓ Found using: ${pattern}`);
        return pattern;
      } catch (e) {
        // Try next pattern
      }
    }
    
    // If no pattern found, try a broader search
    console.log(`  ⚠️  Trying broader search for ${selector}...`);
    
    // For logout, try finding any link/button with these keywords
    if (selector === 'logout') {
      const keywords = ['sign', 'out', 'logout', 'log out'];
      for (const keyword of keywords) {
        try {
          const elements = await page.locator(`a, button`).evaluateAll((elements, kw) => {
            return elements.filter(el => {
              const text = el.textContent?.toLowerCase() || '';
              return text.includes(kw);
            });
          }, keyword);
          
          if (elements.length > 0) {
            const selector = `text=${keyword}`;
            console.log(`  ✓ Found element containing "${keyword}"`);
            return `a:has-text("${keyword}"), button:has-text("${keyword}")`;
          }
        } catch (e) {
          // Continue
        }
      }
    }
    
    throw new Error(`None of the ${selector} strategies found an element`);
  }
  
  // Regular selector
  await page.waitForSelector(selector, { state: 'visible' });
  return selector;
}

/**
 * Click all links with smart detection and recovery
 */
async function clickAllLinksRobust(page, baseSelector, options = {}) {
  const {
    maxLinks = 50,
    waitBetween = 1000,
    screenshot = false,
    excludePatterns = ['logout', 'signout', 'sign-out'],
    requireVisible = true
  } = options;
  
  console.log(`  🔍 Finding links with strategy: ${baseSelector}`);
  
  // Find actual selector using strategy
  const actualSelector = await findElement(page, baseSelector).catch(() => baseSelector);
  
  // Get all visible links
  const links = await page.locator(actualSelector).evaluateAll((elements, opts) => {
    return elements
      .filter(el => {
        // Must be visible
        if (opts.requireVisible && el.offsetParent === null) return false;
        
        // Must have href
        if (!el.href || el.href === '#' || el.href === 'javascript:void(0)') return false;
        
        // Exclude logout/signout links
        const text = el.textContent?.toLowerCase() || '';
        const href = el.href?.toLowerCase() || '';
        if (opts.excludePatterns.some(p => text.includes(p) || href.includes(p))) return false;
        
        return true;
      })
      .map((el, index) => ({
        index,
        text: el.textContent?.trim(),
        href: el.href,
        id: el.id,
        className: el.className
      }));
  }, { requireVisible, excludePatterns });
  
  console.log(`  📌 Found ${links.length} valid links`);
  
  if (links.length === 0) {
    console.log(`  ⚠️  No links found. Trying alternative selectors...`);
    
    // Try alternative selectors
    const alternatives = ['a[href]', 'nav a', '.nav-item a', 'ul li a'];
    for (const alt of alternatives) {
      const count = await page.locator(alt).count();
      if (count > 0) {
        console.log(`  ✓ Found ${count} links with ${alt}`);
        return await clickAllLinksRobust(page, alt, options);
      }
    }
    
    throw new Error('No clickable links found with any selector');
  }
  
  const visited = new Set();
  let clickCount = 0;
  
  for (let i = 0; i < Math.min(links.length, maxLinks); i++) {
    const link = links[i];
    
    // Skip if already visited this URL
    if (visited.has(link.href)) {
      console.log(`  ⏭️  [${i + 1}/${links.length}] Skipping duplicate: ${link.text}`);
      continue;
    }
    
    try {
      console.log(`  [${i + 1}/${links.length}] Clicking: "${link.text}"`);
      
      // Build a unique selector for this specific link
      const uniqueSelector = buildUniqueSelector(link, actualSelector, i);
      
      // Wait for element to be ready
      await page.waitForSelector(uniqueSelector, { state: 'visible', timeout: 5000 });
      
      // Click and wait for navigation
      await Promise.all([
        page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {}),
        page.click(uniqueSelector)
      ]);
      
      // Wait for page to settle
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(waitBetween);
      
      visited.add(link.href);
      clickCount++;
      
      // Take screenshot if requested
      if (screenshot) {
        const filename = `link-${i + 1}-${sanitizeFilename(link.text)}.png`;
        await page.screenshot({ path: filename });
        console.log(`    📸 ${filename}`);
      }
      
      console.log(`    ✓ Success`);
      
    } catch (error) {
      console.log(`    ⚠️  Failed: ${error.message}`);
      
      // Try to recover by going back or refreshing
      try {
        const currentUrl = page.url();
        await page.goto(currentUrl);
        await page.waitForTimeout(1000);
      } catch (e) {
        console.log(`    ⚠️  Recovery failed, continuing...`);
      }
    }
  }
  
  console.log(`  ✅ Clicked ${clickCount} links successfully`);
  return clickCount;
}

/**
 * Build a unique selector for a specific link
 */
function buildUniqueSelector(link, baseSelector, index) {
  // Try ID first
  if (link.id) return `#${link.id}`;
  
  // Try href
  if (link.href) return `a[href="${link.href}"]`;
  
  // Try text content
  if (link.text) return `${baseSelector}:has-text("${link.text.substring(0, 30)}")`;
  
  // Fallback to nth
  return `${baseSelector}:nth-child(${index + 1})`;
}

/**
 * Sanitize filename for screenshots
 */
function sanitizeFilename(text) {
  return text
    .substring(0, 30)
    .replace(/[^a-z0-9]/gi, '-')
    .replace(/-+/g, '-')
    .toLowerCase();
}

/**
 * Smart wait for page to be ready
 */
async function waitForPageReady(page, timeout = 10000) {
  try {
    // Wait for DOM to be loaded
    await page.waitForLoadState('domcontentloaded', { timeout });
    
    // Wait for network to be mostly idle
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    
    // Wait for common loading indicators to disappear
    const loadingSelectors = [
      '.loading',
      '.spinner',
      '[class*="loading"]',
      '[class*="spinner"]',
      '.loader'
    ];
    
    for (const selector of loadingSelectors) {
      await page.waitForSelector(selector, { state: 'hidden', timeout: 2000 }).catch(() => {});
    }
    
    return true;
  } catch (error) {
    console.log(`  ⚠️  Page not fully ready: ${error.message}`);
    return false;
  }
}

/**
 * Handle cookie consent popups automatically
 */
async function handleCookieConsent(page) {
  try {
    // Common cookie consent button patterns
    const cookieButtonSelectors = [
      // Text-based (most reliable)
      'button:has-text("Accept")',
      'button:has-text("Agree")',
      'button:has-text("Accept All")',
      'button:has-text("Accept Cookies")',
      'button:has-text("I Agree")',
      'button:has-text("Allow")',
      'button:has-text("Allow All")',
      'button:has-text("Got it")',
      'button:has-text("OK")',
      'a:has-text("Accept")',
      'a:has-text("Agree")',
      // ID/Class based
      '#accept-cookies',
      '#cookie-accept',
      '#cookie-consent-accept',
      '.accept-cookies',
      '.cookie-accept',
      '.cookie-consent-button',
      '[id*="cookie"][id*="accept"]',
      '[class*="cookie"][class*="accept"]',
      '[data-testid*="cookie-accept"]',
      '[data-testid*="accept-cookies"]',
      // Generic consent buttons
      'button[aria-label*="Accept"]',
      'button[aria-label*="Agree"]',
      'button[title*="Accept"]',
      'button[title*="Agree"]'
    ];
    
    // Try to find and click cookie consent button
    for (const selector of cookieButtonSelectors) {
      try {
        const button = await page.locator(selector).first();
        if (await button.isVisible({ timeout: 1000 })) {
          await button.click({ timeout: 2000 });
          console.log(`  🍪 Cookie consent accepted via: ${selector}`);
          await page.waitForTimeout(1000); // Wait for popup to close
          return true;
        }
      } catch (e) {
        // Try next selector
      }
    }
    
    return false;
  } catch (error) {
    // Cookie consent handling is best-effort, don't fail the flow
    return false;
  }
}

/**
 * Navigate with retry and error recovery
 */
async function navigateRobust(page, url, options = {}) {
  const { maxRetries = 3, waitUntil = 'networkidle' } = options;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`  🌐 Navigating to: ${url} (attempt ${attempt})`);
      
      await page.goto(url, { 
        waitUntil,
        timeout: 30000 
      });
      
      await waitForPageReady(page);
      
      // Auto-handle cookie consent popups
      await handleCookieConsent(page);
      
      console.log(`  ✓ Navigation successful`);
      return true;
      
    } catch (error) {
      console.log(`  ⚠️  Navigation failed: ${error.message}`);
      
      if (attempt === maxRetries) {
        throw error;
      }
      
      // Wait before retry
      await page.waitForTimeout(2000);
    }
  }
  
  return false;
}

/**
 * Click with stale element retry and smart text matching
 */
async function clickRobust(page, selector, options = {}) {
  const { maxRetries = 3, waitAfter = 1000, useLLM = false } = options;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Find the actual selector if it's a strategy
      let actualSelector = selector;
      
      // Special handling for logout - try smart text search
      if (selector === 'logout') {
        actualSelector = await findLogoutElement(page);
      } else if (SELECTOR_STRATEGIES[selector]) {
        try {
          actualSelector = await findElement(page, selector);
        } catch (error) {
          // If LLM fallback enabled, try it
          if (useLLM) {
            const { findElementWithLLM } = require('./llm-fallback');
            console.log('  ⚠️  Pattern matching failed, trying Claude...');
            actualSelector = await findElementWithLLM(page, selector);
          } else {
            throw error;
          }
        }
      }
      
      // Wait for element (with state: 'attached' instead of 'visible' for hidden dropdowns)
      const locator = page.locator(actualSelector).first();
      
      // Try to make it visible first
      try {
        await locator.waitFor({ state: 'visible', timeout: 2000 });
      } catch (e) {
        // Element exists but might be in a hidden dropdown, scroll anyway
        console.log(`  ⚠️  Element not visible, attempting to interact anyway...`);
      }
      
      // Scroll into view and click
      await locator.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
      await locator.click({ force: true }); // Use force click for hidden dropdown items
      
      console.log(`  ✓ Clicked: ${actualSelector}`);
      
      // Wait for any navigation or loading
      await page.waitForTimeout(waitAfter);
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      
      return true;
      
    } catch (error) {
      console.log(`  ⚠️  Click attempt ${attempt} failed: ${error.message}`);
      
      if (attempt === maxRetries) {
        throw error;
      }
      
      // Re-query the page
      await page.waitForTimeout(1000);
    }
  }
  
  return false;
}

/**
 * Smart logout element finder - searches for any logout/signout text
 */
async function findLogoutElement(page) {
  console.log('  🔍 Searching for logout/signout element...');
  
  // Get all clickable elements with their text and visibility
  const logoutInfo = await page.evaluate(() => {
    const elements = Array.from(document.querySelectorAll('a, button, [role="button"]'));
    const logoutKeywords = ['sign out', 'signout', 'logout', 'log out'];
    
    return elements
      .map((el, index) => {
        const text = el.textContent?.trim().toLowerCase() || '';
        const href = el.getAttribute('href') || '';
        const ariaLabel = el.getAttribute('aria-label')?.toLowerCase() || '';
        
        // Check if it matches logout keywords
        const matchesText = logoutKeywords.some(kw => text.includes(kw));
        const matchesHref = href.includes('logout') || href.includes('signout');
        const matchesAria = logoutKeywords.some(kw => ariaLabel.includes(kw));
        
        if (matchesText || matchesHref || matchesAria) {
          // Check if element is visible
          const rect = el.getBoundingClientRect();
          const isVisible = rect.width > 0 && rect.height > 0 && 
                           window.getComputedStyle(el).visibility !== 'hidden' &&
                           window.getComputedStyle(el).display !== 'none';
          
          return {
            index,
            tagName: el.tagName,
            text: el.textContent?.trim(),
            href,
            id: el.id,
            className: el.className,
            isVisible,
            score: (matchesText ? 2 : 0) + (matchesHref ? 1 : 0) + (matchesAria ? 1 : 0) + (isVisible ? 3 : 0)
          };
        }
        return null;
      })
      .filter(el => el !== null)
      .sort((a, b) => b.score - a.score); // Sort by relevance
  });
  
  if (logoutInfo.length === 0) {
    throw new Error('No logout/signout element found on page');
  }
  
  // Use the best match
  const best = logoutInfo[0];
  console.log(`  ✓ Found: "${best.text}" (${best.tagName}, visible: ${best.isVisible})`);
  
  // If not visible, try to find and click a dropdown trigger
  if (!best.isVisible) {
    console.log('  ⚠️  Logout element is hidden, looking for dropdown trigger...');
    await tryOpenDropdown(page);
    await page.waitForTimeout(500); // Wait for dropdown animation
  }
  
  // Build selector for the best match
  if (best.id) {
    return `#${best.id}`;
  } else if (best.href) {
    return `[href="${best.href}"]`;
  } else if (best.text) {
    // Use text with case-insensitive matching
    const cleanText = best.text.substring(0, 30);
    return `${best.tagName.toLowerCase()}:has-text("${cleanText}")`;
  }
  
  return `a, button`; // Fallback
}

/**
 * Try to open dropdown menus that might contain logout
 */
async function tryOpenDropdown(page) {
  const dropdownSelectors = [
    '.dropdown-toggle',
    '[data-toggle="dropdown"]',
    '.user-menu',
    '.account-menu',
    '[aria-haspopup="true"]',
    'button:has-text("Account")',
    'button:has-text("Profile")',
    'button:has-text("User")',
    'a:has-text("Account")',
    'a:has-text("Profile")'
  ];
  
  for (const selector of dropdownSelectors) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        console.log(`  ✓ Clicking dropdown trigger: ${selector}`);
        await page.locator(selector).first().click({ timeout: 2000 });
        return true;
      }
    } catch (e) {
      // Try next selector
    }
  }
  
  console.log('  ⚠️  No dropdown trigger found, element might be visible now');
  return false;
}

module.exports = {
  findElement,
  findLogoutElement,
  clickAllLinksRobust,
  navigateRobust,
  clickRobust,
  waitForPageReady,
  SELECTOR_STRATEGIES
};
