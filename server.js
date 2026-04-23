const express = require('express');
const { Server } = require('socket.io');
const http = require('http');
const fs = require('fs').promises;
const path = require('path');
const { chromium } = require('playwright');
const { findElement, clickAllLinksRobust, navigateRobust, clickRobust } = require('./robust-traversal');
const { VisionEnhancedDiscovery } = require('./vision-discovery');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3001;

// Middleware - increased limit for base64 screenshots
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// CORS for API routes
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', 'http://localhost:5173');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Set UTF-8 encoding for all responses
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  next();
});

app.use(express.static('public', {
  setHeaders: (res, path) => {
    if (path.endsWith('.html')) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
    }
  }
}));
app.use('/outputs', express.static('outputs', {
  setHeaders: (res, path) => {
    if (path.endsWith('.zip')) {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    if (path.endsWith('.har')) {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
  }
}));
app.use('/trace-viewer', express.static('node_modules/@playwright/test/lib/vite/traceViewer'));

// Store active sessions
const sessions = new Map();

// Store active operations for cancellation
const activeOperations = new Map(); // sessionId -> { type, browser, context, page, cancelled: false }
const activeCsvExecutions = new Map(); // sessionId -> { executor, cancelled: false }
const activeDiscoveries = new Map(); // sessionId -> { browser, context, page, cancelled: false }

// Home page
app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Convert human input to flow
app.post('/api/convert', async (req, res) => {
  try {
    const { input } = req.body;
    const flow = convertInputToFlow(input);
    res.json({ success: true, flow });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start recording
app.post('/api/record', async (req, res) => {
  try {
    const { flow, sessionId, headless = false, waitTime = 1000 } = req.body;
    
    // Convert input to flow
    const flowLines = convertInputToFlow(flow);
    
    // Save flow file
    const flowFile = `outputs/flow-${sessionId}.txt`;
    await fs.mkdir('outputs', { recursive: true });
    await fs.writeFile(flowFile, flowLines.join('\n'));
    
    // Send generated flow to client
    io.emit('generatedFlow', { sessionId, flow: flowLines.join('\n') });
    
    // Start recording in background
    startRecording(sessionId, flowLines, headless, waitTime);
    
    res.json({ success: true, sessionId });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stop recording
app.post('/api/stop-recording/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const operation = activeOperations.get(sessionId);
    
    if (!operation) {
      return res.status(404).json({ success: false, error: 'No active recording found' });
    }
    
    console.log(`[${sessionId}] Stopping recording...`);
    operation.cancelled = true;
    
    // Cleanup will happen in the recording function
    io.emit('log', { sessionId, type: 'warning', message: '🛑 Stopping recording...' });
    
    res.json({ success: true, message: 'Recording stopped' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stop CSV execution
app.post('/api/stop-csv-execution/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const execution = activeCsvExecutions.get(sessionId);
    
    if (!execution) {
      return res.status(404).json({ success: false, error: 'No active CSV execution found' });
    }
    
    console.log(`[${sessionId}] Stopping CSV execution...`);
    execution.cancelled = true;
    
    // Stop the executor if it has a stop method
    if (execution.executor && typeof execution.executor.stop === 'function') {
      await execution.executor.stop();
    }
    
    io.emit('log', { sessionId, type: 'warning', message: '🛑 Stopping CSV execution...' });
    
    res.json({ success: true, message: 'CSV execution stopped' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stop flow discovery
app.post('/api/stop-discovery/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const discovery = activeDiscoveries.get(sessionId);
    
    if (!discovery) {
      return res.status(404).json({ success: false, error: 'No active discovery found' });
    }
    
    console.log(`[${sessionId}] Stopping flow discovery...`);
    discovery.cancelled = true;
    
    io.emit('log', { sessionId, type: 'warning', message: '🛑 Stopping flow discovery...' });
    
    res.json({ success: true, message: 'Flow discovery stopped' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get HAR file
app.get('/api/har/:sessionId', async (req, res) => {
  try {
    const harFile = `outputs/session-${req.params.sessionId}.har`;
    const harContent = await fs.readFile(harFile, 'utf-8');
    res.json({ success: true, har: JSON.parse(harContent) });
  } catch (error) {
    res.status(404).json({ success: false, error: 'HAR file not found' });
  }
});

// Download HAR
app.get('/api/download/har/:sessionId', async (req, res) => {
  try {
    const harFile = `outputs/session-${req.params.sessionId}.har`;
    res.download(harFile);
  } catch (error) {
    res.status(404).send('HAR file not found');
  }
});

// Download trace
app.get('/api/download/trace/:sessionId', async (req, res) => {
  try {
    const traceFile = `outputs/trace-${req.params.sessionId}.zip`;
    res.download(traceFile);
  } catch (error) {
    res.status(404).send('Trace file not found');
  }
});

// View trace in browser
app.get('/trace/:sessionId', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'trace-viewer.html'));
});

// Get trace file path
app.get('/api/trace/:sessionId/file', (req, res) => {
  const traceFile = `trace-${req.params.sessionId}.zip`;
  res.json({ traceFile });
});

// Get trace summary for timeline view
app.get('/api/trace-summary/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const flowFile = `outputs/flow-${sessionId}.txt`;
    
    // Read the flow file to get actions
    const flowContent = await fs.readFile(flowFile, 'utf-8');
    const lines = flowContent.split('\n');
    
    const actions = [];
    const screenshots = [];
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const parts = trimmed.split('|').map(p => p.trim());
      const action = {
        type: parts[0],
        startTime: Date.now(), // Approximate
        duration: null
      };
      
      if (parts[0] === 'NAVIGATE') {
        action.description = `Navigate to ${parts[1]}`;
        action.url = parts[1];
      } else if (parts[0] === 'FILL') {
        action.description = `Fill ${parts[1]} with value`;
        action.selector = parts[1];
      } else if (parts[0] === 'CLICK') {
        action.description = `Click ${parts[1]}`;
        action.selector = parts[1];
      } else if (parts[0] === 'CLICK_ALL_LINKS') {
        action.description = `Click all links in ${parts[1]}`;
        action.selector = parts[1];
      } else if (parts[0] === 'SCREENSHOT') {
        screenshots.push(parts[1]);
        action.description = `Screenshot: ${parts[1]}`;
      } else if (parts[0] === 'WAIT') {
        action.description = `Wait ${parts[1]}ms`;
        action.duration = parseInt(parts[1]);
      }
      
      actions.push(action);
    }
    
    res.json({ 
      success: true, 
      summary: {
        actions,
        screenshots,
        totalSteps: actions.length
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// List sessions
app.get('/api/sessions', async (req, res) => {
  try {
    const files = await fs.readdir('outputs').catch(() => []);
    const sessions = files
      .filter(f => f.startsWith('session-') && f.endsWith('.har'))
      .map(f => f.replace('session-', '').replace('.har', ''));
    res.json({ success: true, sessions });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Analyze HAR for correlations
const { HarAnalysisService } = require('./har-analyzer');
const { JMeterExportService } = require('./jmeter-export');
const { IntelligentFlowExecutor } = require('./intelligent-flow-executor');
const harAnalyzer = new HarAnalysisService();
const jmeterExporter = new JMeterExportService();

app.get('/api/analyze-har/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const harFile = `outputs/session-${sessionId}.har`;
    
    // Check if HAR file exists
    try {
      await fs.access(harFile);
    } catch (e) {
      // List available HAR files for debugging
      const files = await fs.readdir('outputs').catch(() => []);
      const availableHars = files.filter(f => f.startsWith('session-') && f.endsWith('.har'));
      
      return res.status(404).json({ 
        success: false, 
        error: `HAR file not found: session-${sessionId}.har`,
        message: 'The recording may not have completed successfully or the HAR file was not created.',
        availableHarFiles: availableHars,
        tip: 'Make sure the recording completes before analyzing. Check the logs for any errors during recording.'
      });
    }
    
    // Read HAR file
    const harContent = await fs.readFile(harFile, 'utf-8');
    const harData = JSON.parse(harContent);
    
    // Analyze for correlations
    const analysis = harAnalyzer.analyze(harData);
    
    res.json({ 
      success: true, 
      sessionId,
      analysis 
    });
  } catch (error) {
    console.error('HAR analysis error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Download modified HAR file
app.get('/api/download/har/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const harFile = `outputs/session-${sessionId}.har`;
    
    // Read and analyze HAR
    const harContent = await fs.readFile(harFile, 'utf-8');
    const harData = JSON.parse(harContent);
    const analysis = harAnalyzer.analyze(harData);
    
    // Send modified HAR as download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="session-${sessionId}-modified.har"`);
    res.send(JSON.stringify(analysis.modifiedHarJson, null, 2));
  } catch (error) {
    console.error('HAR download error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Download JMeter .jmx file
app.get('/api/download/jmx/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const harFile = `outputs/session-${sessionId}.har`;
    
    // Read and analyze HAR
    const harContent = await fs.readFile(harFile, 'utf-8');
    const harData = JSON.parse(harContent);
    const analysis = harAnalyzer.analyze(harData);
    
    // Generate JMeter .jmx
    const jmxContent = jmeterExporter.toJmx(
      analysis.rewrittenRequests,
      analysis.variablesJson,
      analysis.regexByVariable
    );
    
    // Send JMX as download
    res.setHeader('Content-Type', 'application/xml');
    res.setHeader('Content-Disposition', `attachment; filename="session-${sessionId}.jmx"`);
    res.send(jmxContent);
  } catch (error) {
    console.error('JMX download error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Download correlation rules JSON
app.get('/api/download/rules/:sessionId', async (req, res) => {
  try {
    const sessionId = req.params.sessionId;
    const harFile = `outputs/session-${sessionId}.har`;
    
    // Read and analyze HAR
    const harContent = await fs.readFile(harFile, 'utf-8');
    const harData = JSON.parse(harContent);
    const analysis = harAnalyzer.analyze(harData);
    
    // Create correlation rules (variable -> regex mapping)
    const correlationRules = analysis.regexByVariable;
    
    // Send rules as download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="correlation-rules-${sessionId}.json"`);
    res.send(JSON.stringify(correlationRules, null, 2));
  } catch (error) {
    console.error('Rules download error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Flow Discovery - Playwright crawler with optional Vision enhancement
app.post('/api/discover-flows', async (req, res) => {
  try {
    const { sessionId, startUrl, maxPages = 10, maxDepth = 2, username = null, password = null, useVision = false } = req.body;
    
    if (!startUrl) {
      return res.status(400).json({ 
        success: false, 
        error: 'Start URL is required' 
      });
    }

    console.log(`[Flow Discovery] Starting from ${startUrl}`);
    console.log(`[Flow Discovery] Max pages: ${maxPages}, Max depth: ${maxDepth}`);
    console.log(`[Flow Discovery] Vision Mode: ${useVision ? 'ENABLED ✨' : 'disabled'}`);
    if (username) console.log(`[Flow Discovery] Credentials provided for login`);

    // Initialize vision discovery if enabled
    const visionDiscovery = useVision ? new VisionEnhancedDiscovery() : null;
    const visionResults = [];

    // Start discovery in background
    (async () => {
      // Anti-bot detection browser launch
      const browser = await chromium.launch({ 
        headless: false,  // Make browser visible (helps bypass detection)
        args: [
          '--disable-blink-features=AutomationControlled',  // Remove webdriver flag
          '--disable-features=IsolateOrigins,site-per-process',  // Bypass iframe restrictions
          '--disable-web-security',  // Allow cross-origin requests
          '--disable-site-isolation-trials',
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      });

      // Realistic browser context with proper fingerprinting
      const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        viewport: { width: 1920, height: 1080 },  // Common desktop resolution
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
        locale: 'en-US',
        timezoneId: 'America/New_York',
        permissions: ['geolocation', 'notifications'],
        colorScheme: 'light',
        extraHTTPHeaders: {
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'DNT': '1',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        }
      });

      const page = await context.newPage();

      // Inject anti-detection scripts before any page loads
      await page.addInitScript(() => {
        // Override the navigator.webdriver property
        Object.defineProperty(navigator, 'webdriver', {
          get: () => undefined
        });

        // Mock plugins to look like a real browser
        Object.defineProperty(navigator, 'plugins', {
          get: () => [
            { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
            { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
          ]
        });

        // Mock languages
        Object.defineProperty(navigator, 'languages', {
          get: () => ['en-US', 'en']
        });

        // Mock chrome object
        window.chrome = {
          runtime: {},
          loadTimes: function() {},
          csi: function() {},
          app: {}
        };

        // Remove headless detection
        const originalQuery = window.navigator.permissions.query;
        window.navigator.permissions.query = (parameters) => (
          parameters.name === 'notifications' ?
            Promise.resolve({ state: Notification.permission }) :
            originalQuery(parameters)
        );
      });
      
      // Track this operation
      activeDiscoveries.set(sessionId, { browser, context, page, cancelled: false });

      const visited = new Set();
      const flows = new Map();
      flows.set('Product Browsing', []);
      flows.set('Cart & Checkout', []);
      flows.set('User Account', []);
      flows.set('Search & Filter', []);
      flows.set('Other', []);
      
      let isLoggedIn = false;

      const classifyPage = (url, title) => {
        const urlLower = url.toLowerCase();
        const titleLower = title.toLowerCase();
        
        // High priority pages
        if (urlLower.includes('checkout')) return { flowName: 'Cart & Checkout', pageType: 'checkout', score: 10 };
        if (urlLower.includes('cart') || urlLower.includes('basket') || urlLower.includes('/order')) return { flowName: 'Cart & Checkout', pageType: 'cart', score: 9 };
        
        // Account pages
        if (urlLower.includes('login') || urlLower.includes('signin') || urlLower.includes('signon')) return { flowName: 'User Account', pageType: 'login', score: 9 };
        if (urlLower.includes('register') || urlLower.includes('signup') || urlLower.includes('createaccount')) return { flowName: 'User Account', pageType: 'register', score: 9 };
        if (urlLower.includes('account') || urlLower.includes('profile') || urlLower.includes('myaccount')) return { flowName: 'User Account', pageType: 'account', score: 8 };
        
        // Product detail pages (specific item)
        if (urlLower.match(/\/(product|item|p|detail)\/[a-z0-9\-]+/i)) return { flowName: 'Product Browsing', pageType: 'product-detail', score: 9 };
        if (urlLower.includes('/productdetails') || urlLower.includes('/itemdetails')) return { flowName: 'Product Browsing', pageType: 'product-detail', score: 9 };
        
        // Category/catalog pages (listing pages)
        if (urlLower.match(/\/(catalog|category|browse|shop|collection)\/[a-z0-9\-]+/i)) return { flowName: 'Product Browsing', pageType: 'category', score: 8 };
        if (urlLower.includes('productlist') || urlLower.includes('itemlist')) return { flowName: 'Product Browsing', pageType: 'category', score: 8 };
        
        // Search pages
        if (urlLower.includes('search') || urlLower.includes('?q=') || urlLower.includes('query=') || urlLower.includes('keyword=')) return { flowName: 'Search & Filter', pageType: 'search', score: 7 };
        
        // Home page detection
        const pathParts = url.split('/').filter(p => p && p !== 'index.html' && p !== 'index.php' && p !== 'index.jsp');
        const isHomePage = pathParts.length <= 3 || urlLower.includes('/home') || urlLower.match(/\/(index|default|main)\./);
        if (isHomePage) return { flowName: 'Product Browsing', pageType: 'home', score: 9 };
        
        // Check title for hints
        if (titleLower.includes('cart')) return { flowName: 'Cart & Checkout', pageType: 'cart', score: 7 };
        if (titleLower.includes('login') || titleLower.includes('sign in')) return { flowName: 'User Account', pageType: 'login', score: 7 };
        if (titleLower.includes('category') || titleLower.includes('products')) return { flowName: 'Product Browsing', pageType: 'category', score: 6 };
        
        // Default fallback
        return { flowName: 'Other', pageType: 'page', score: 5 };
      };

      const crawl = async (url, depth = 0) => {
        // Check if cancelled
        const discovery = activeDiscoveries.get(sessionId);
        if (discovery && discovery.cancelled) {
          io.emit('log', { sessionId, type: 'warning', message: '🛑 Discovery cancelled by user' });
          return;
        }
        
        if (depth > maxDepth || visited.has(url) || visited.size >= maxPages) return;
        visited.add(url);

        // Update progress
        const progressPercent = Math.round((visited.size / maxPages) * 100);
        io.emit('progress', { sessionId, current: visited.size, total: maxPages, step: `Crawling page ${visited.size}/${maxPages}` });

        io.emit('log', { sessionId, type: 'info', message: `📄 [${visited.size}/${maxPages}] Crawling: ${url}` });

        try {
          // Random delay before navigation (human-like behavior)
          const randomDelay = Math.floor(Math.random() * 1000) + 500; // 500-1500ms
          await page.waitForTimeout(randomDelay);

          // Try navigation with multiple strategies and longer timeouts
          io.emit('log', { sessionId, type: 'info', message: `   ⏳ Loading page...` });
          try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          } catch (navError) {
            io.emit('log', { sessionId, type: 'warning', message: `   ⚠️ First load failed: ${navError.message}. Retrying...` });
            await page.goto(url, { waitUntil: 'load', timeout: 30000 });
          }
          
          io.emit('log', { sessionId, type: 'success', message: `   ✅ Page loaded` });
          
          // Check for Cloudflare challenge BEFORE waiting
          const isCloudflare = await page.evaluate(() => {
            const bodyText = document.body.innerText.toLowerCase();
            const title = document.title.toLowerCase();
            const cfKeywords = [
              'performing security verification',
              'checking your browser',
              'cloudflare',
              'just a moment',
              'ddos protection',
              'security check'
            ];
            return cfKeywords.some(keyword => bodyText.includes(keyword) || title.includes(keyword));
          });

          if (isCloudflare) {
            io.emit('log', { sessionId, type: 'warning', message: `   🛡️ Cloudflare challenge detected! Waiting for automatic verification...` });
            io.emit('log', { sessionId, type: 'info', message: `   ⏳ This usually takes 5-10 seconds...` });
            
            try {
              // Wait for Cloudflare to redirect (it changes URL or updates page)
              await page.waitForLoadState('networkidle', { timeout: 20000 });
              await page.waitForTimeout(3000); // Extra wait for safety
              
              // Check if we're still on Cloudflare page
              const stillCloudflare = await page.evaluate(() => {
                return document.body.innerText.toLowerCase().includes('performing security verification');
              });
              
              if (stillCloudflare) {
                io.emit('log', { sessionId, type: 'warning', message: `   ⚠️ Cloudflare challenge still active. Waiting additional 10 seconds...` });
                await page.waitForTimeout(10000);
              }
              
              // Re-capture page state after Cloudflare passes
              await page.waitForTimeout(2000);
              io.emit('log', { sessionId, type: 'success', message: `   ✅ Cloudflare challenge passed! Re-capturing page...` });
              
              // Take fresh screenshot
              try {
                const screenshot = await page.screenshot({ type: 'jpeg', quality: 60 });
                io.emit('screenshot', { sessionId, image: screenshot.toString('base64'), url: page.url() });
              } catch (screenshotError) {
                console.log('Screenshot failed:', screenshotError.message);
              }
            } catch (cfError) {
              io.emit('log', { sessionId, type: 'error', message: `   ❌ Cloudflare challenge timeout: ${cfError.message}` });
              io.emit('log', { sessionId, type: 'warning', message: `   ⚠️ Skipping this page...` });
              return; // Skip this page
            }
          } else {
            // Normal page - standard wait
            await page.waitForTimeout(2000);
            
            // Take screenshot for live view (only if not Cloudflare, as we took it above)
            try {
              const screenshot = await page.screenshot({ type: 'jpeg', quality: 60 });
              const base64Screenshot = screenshot.toString('base64');
              io.emit('screenshot', { sessionId, image: base64Screenshot, url: page.url() });
              
              // Vision Analysis (if enabled)
              if (visionDiscovery) {
                io.emit('log', { sessionId, type: 'info', message: `   🔮 Analyzing page with Claude Vision...` });
                const visionAnalysis = await visionDiscovery.analyzePageWithVision(
                  base64Screenshot,
                  page.url(),
                  title
                );
                
                if (visionAnalysis && visionAnalysis.elements) {
                  io.emit('log', { sessionId, type: 'success', message: `   ✨ Vision found ${visionAnalysis.elements.length} interactive elements!` });
                  io.emit('log', { sessionId, type: 'info', message: `      High Priority: ${visionAnalysis.elements.filter(e => e.priority === 'high').length} elements` });
                  
                  visionResults.push({
                    url: page.url(),
                    title,
                    pageType: visionAnalysis.page_type,
                    ...visionAnalysis
                  });
                  
                  // Store vision elements for this page to use for navigation
                  page._visionElements = visionAnalysis.elements;
                }
              }
            } catch (screenshotError) {
              console.log('Screenshot failed:', screenshotError.message);
            }
          }

          // Check for CAPTCHA or bot detection (excluding Cloudflare auto-challenge)
          const isCaptcha = await page.evaluate(() => {
            const bodyText = document.body.innerText.toLowerCase();
            const captchaKeywords = [
              'captcha', 
              'robot', 
              'verify you are human',
              'recaptcha',
              'hcaptcha',
              'i am not a robot'
            ];
            // Exclude Cloudflare auto-challenge (we handle that separately)
            const isCloudflareChallenge = bodyText.includes('performing security verification');
            return !isCloudflareChallenge && captchaKeywords.some(keyword => bodyText.includes(keyword));
          });

          if (isCaptcha) {
            io.emit('log', { sessionId, type: 'error', message: `   🤖 CAPTCHA detected (requires manual solving)!` });
            io.emit('log', { sessionId, type: 'warning', message: `   ⚠️ Please solve CAPTCHA in the browser window manually` });
            io.emit('log', { sessionId, type: 'info', message: `   ⏸️ Waiting 60 seconds for manual CAPTCHA resolution...` });
            await page.waitForTimeout(60000);  // Wait 1 minute for user to solve CAPTCHA
            io.emit('log', { sessionId, type: 'info', message: `   ▶️ Resuming after CAPTCHA wait...` });
          }

          // Handle cookie consent popups
          try {
            const cookieSelectors = [
              'button:has-text("Accept")',
              'button:has-text("Accept All")',
              'button:has-text("I Accept")',
              'button:has-text("Allow All")',
              'button:has-text("Got it")',
              'button:has-text("OK")',
              '[id*="accept"][role="button"]',
              '[class*="accept"][role="button"]'
            ];
            for (const selector of cookieSelectors) {
              try {
                await page.click(selector, { timeout: 2000 });
                io.emit('log', { sessionId, type: 'info', message: `   🍪 Accepted cookies` });
                await page.waitForTimeout(500);
                break;
              } catch {}
            }
          } catch {}  // Ignore if no cookie popup

          // Get fresh title and classify AFTER all challenges/redirects
          const title = await page.title().catch(() => 'Untitled');
          const classification = classifyPage(page.url(), title);
          
          io.emit('log', { sessionId, type: 'success', message: `   ✅ ${classification.pageType} → ${classification.flowName} (score: ${classification.score}/10)` });
          io.emit('log', { sessionId, type: 'info', message: `      Title: "${title.substring(0, 60)}${title.length > 60 ? '...' : ''}"` });
          
          // Detect form fields on this page
          const fields = await page.evaluate(() => {
            const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
            return inputs.map(input => {
              const name = input.name || input.id || input.placeholder || '';
              const type = input.type || input.tagName.toLowerCase();
              const label = input.labels && input.labels[0] ? input.labels[0].textContent.trim() : '';
              return { name, type, label };
            }).filter(f => f.name && !['hidden', 'submit', 'button'].includes(f.type));
          }).catch(() => []);
          
          if (fields.length > 0) {
            io.emit('log', { sessionId, type: 'info', message: `      Fields detected: ${fields.map(f => f.name).join(', ')}` });
          }
          
          // Handle login if this is a login page and we have credentials
          if (!isLoggedIn && username && password && classification.pageType === 'login') {
            io.emit('log', { sessionId, type: 'info', message: `   🔐 Attempting login...` });
            try {
              // Try to find username field
              const usernameFields = ['input[name*="user"]', 'input[name*="email"]', 'input[type="email"]', 'input[id*="user"]', 'input[placeholder*="email"]'];
              for (const selector of usernameFields) {
                try {
                  await page.fill(selector, username, { timeout: 2000 });
                  break;
                } catch {}
              }
              
              // Try to find password field
              const passwordFields = ['input[type="password"]', 'input[name*="pass"]', 'input[id*="pass"]'];
              for (const selector of passwordFields) {
                try {
                  await page.fill(selector, password, { timeout: 2000 });
                  break;
                } catch {}
              }
              
              // Try to find and click submit button
              const submitButtons = ['button[type="submit"]', 'input[type="submit"]', 'button:has-text("Login")', 'button:has-text("Sign in")'];
              for (const selector of submitButtons) {
                try {
                  await page.click(selector, { timeout: 2000 });
                  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
                  isLoggedIn = true;
                  io.emit('log', { sessionId, type: 'success', message: `   ✅ Login successful!` });
                  break;
                } catch {}
              }
            } catch (loginError) {
              io.emit('log', { sessionId, type: 'warning', message: `   ⚠️ Login failed: ${loginError.message}` });
            }
          }

          flows.get(classification.flowName).push({
            url: page.url(),
            title,
            pageType: classification.pageType,
            score: classification.score,
            depth,
            fields
          });

          if (depth < maxDepth) {
            // Use vision-based navigation if available, otherwise fall back to link extraction
            if (useVision && page._visionElements && page._visionElements.length > 0) {
              io.emit('log', { sessionId, type: 'info', message: `   🎯 Using Vision-guided navigation...` });
              
              // Get high-priority actionable elements (links and buttons, not inputs)
              const highPriorityActions = page._visionElements
                .filter(el => el.priority === 'high' && (el.type === 'link' || el.type === 'button'))
                .slice(0, 5);  // Top 5 high-priority elements
              
              io.emit('log', { sessionId, type: 'info', message: `   Found ${highPriorityActions.length} high-priority actions to try` });
              
              for (const element of highPriorityActions) {
                if (visited.size >= maxPages) break;
                
                io.emit('log', { sessionId, type: 'info', message: `   🎯 Trying to ${element.action}: "${element.text}"` });
                
                // Build selectors from vision hints
                const selectors = [];
                if (element.selector_hint) {
                  selectors.push(...element.selector_hint.split(',').map(s => s.trim()));
                }
                if (element.text) {
                  selectors.push(`text="${element.text}"`);
                  selectors.push(`a:has-text("${element.text}")`);
                  selectors.push(`button:has-text("${element.text}")`);
                }
                
                // Try each selector
                let clicked = false;
                for (const selector of selectors) {
                  try {
                    // Try to get the href before clicking (for links)
                    let targetUrl = null;
                    try {
                      const href = await page.$eval(selector, el => el.href || el.onclick).catch(() => null);
                      if (href && typeof href === 'string') {
                        targetUrl = new URL(href, page.url()).href;
                      }
                    } catch {}
                    
                    // Skip if we've already visited this URL
                    if (targetUrl && visited.has(targetUrl)) {
                      io.emit('log', { sessionId, type: 'info', message: `      ⏭️ Skipping (already visited destination)` });
                      clicked = true; // Mark as handled
                      break;
                    }
                    
                    // Try to click
                    await page.click(selector, { timeout: 3000 });
                    io.emit('log', { sessionId, type: 'success', message: `      ✅ Clicked using selector: ${selector}` });
                    
                    // Wait for navigation
                    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
                    await page.waitForTimeout(1500);
                    
                    const newUrl = page.url();
                    
                    // Check if we navigated to a new page
                    if (newUrl !== url && !visited.has(newUrl)) {
                      io.emit('log', { sessionId, type: 'success', message: `      🚀 Navigated to: ${newUrl}` });
                      // Recursively crawl the new page
                      await crawl(newUrl, depth + 1);
                      
                      // Navigate back to continue exploring other elements
                      try {
                        await page.goBack({ waitUntil: 'networkidle', timeout: 10000 });
                        await page.waitForTimeout(1000);
                        io.emit('log', { sessionId, type: 'info', message: `      ⬅️ Returned to previous page` });
                      } catch (backError) {
                        io.emit('log', { sessionId, type: 'warning', message: `      ⚠️ Could not go back, re-loading: ${url}` });
                        await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
                        await page.waitForTimeout(1500);
                      }
                    } else if (newUrl === url) {
                      io.emit('log', { sessionId, type: 'info', message: `      📍 Stayed on same page (possibly opened modal/accordion)` });
                    }
                    
                    clicked = true;
                    break; // Successfully clicked, move to next element
                    
                  } catch (clickError) {
                    // Try next selector
                    continue;
                  }
                }
                
                if (!clicked) {
                  io.emit('log', { sessionId, type: 'warning', message: `      ⚠️ Could not interact with element` });
                }
              }
              
            } else {
              // Fallback to traditional link extraction if vision not enabled
              io.emit('log', { sessionId, type: 'info', message: `   🔗 Extracting links...` });
              const links = await page.$$eval('a[href]', anchors =>
                anchors.map(a => {
                  try {
                    return new URL(a.href, window.location.href).href;
                  } catch {
                    return null;
                  }
                }).filter(href => href && !href.match(/\.(jpg|jpeg|png|gif|css|js|ico|svg|woff|pdf|zip)$/i))
              ).catch((err) => {
                console.log('Link extraction error:', err.message);
                return [];
              });

              io.emit('log', { sessionId, type: 'info', message: `   Found ${links.length} links` });

              const baseUrl = new URL(startUrl);
              const sameDomainLinks = links
                .filter(link => {
                  try {
                    return new URL(link).hostname === baseUrl.hostname;
                  } catch {
                    return false;
                  }
                })
                .slice(0, 10);  // Increased from 5 to 10 links per page

              io.emit('log', { sessionId, type: 'info', message: `   Will crawl ${sameDomainLinks.length} same-domain links` });

              for (const link of sameDomainLinks) {
                if (!visited.has(link) && visited.size < maxPages) {
                  io.emit('log', { sessionId, type: 'info', message: `   🔗 Queueing: ${link.substring(0, 70)}...` });
                  await crawl(link, depth + 1);
                } else if (visited.has(link)) {
                  io.emit('log', { sessionId, type: 'info', message: `   ⏭️ Skipping (already visited): ${link.substring(0, 50)}...` });
                }
              }
            }
          }
        } catch (error) {
          io.emit('log', { sessionId, type: 'error', message: `   ❌ Error crawling ${url}: ${error.message}` });
          io.emit('log', { sessionId, type: 'error', message: `   Stack: ${error.stack?.substring(0, 200)}` });
          console.error('Crawl error details:', error);
        }
      };

      try {
        await crawl(startUrl);
        
        // Check if cancelled before generating results
        const discovery = activeDiscoveries.get(sessionId);
        if (discovery && discovery.cancelled) {
          await browser.close().catch(console.error);
          activeDiscoveries.delete(sessionId);
          io.emit('log', { sessionId, type: 'error', message: '❌ Discovery stopped' });
          return;
        }
        
        await browser.close();
        activeDiscoveries.delete(sessionId);

        const results = { flows: [] };
        flows.forEach((pages, flowName) => {
          if (pages.length > 0) {
            const avgScore = pages.reduce((sum, p) => sum + p.score, 0) / pages.length;
            const priority = avgScore >= 9 ? 'critical' : avgScore >= 7 ? 'high' : 'medium';

            const csvLines = ['Step,UserAction,Transaction,TestData'];
            pages.forEach((step, index) => {
              // Extract meaningful action from URL and title
              let action = '';
              let transaction = '';
              const url = step.url;
              const title = step.title;
              
              // Map page types to better actions
              if (step.pageType === 'home') {
                action = index === 0 ? 'Navigate to home page' : 'Return to home';
                transaction = 'HomePage';
              } else if (step.pageType === 'product-listing' || step.pageType === 'category') {
                // Extract category name from URL or title
                const categoryMatch = url.match(/\/(catalog|category)\/([^\/\?]+)/i) || title.match(/(\w+)\s*(category|catalog)/i);
                const categoryName = categoryMatch ? categoryMatch[categoryMatch.length - 1].replace(/-|_/g, ' ') : 'products';
                action = `Browse ${categoryName} category`;
                transaction = `Browse_${categoryName.replace(/\s+/g, '')}`;
              } else if (step.pageType === 'product-detail') {
                // Extract product name/ID from URL or title
                const productMatch = url.match(/\/product\/([^\/\?]+)/i) || url.match(/\/item\/([^\/\?]+)/i);
                const productName = productMatch ? productMatch[1].replace(/-|_/g, ' ') : title.split(/[-|:]/)[0].trim();
                action = `View product: ${productName.substring(0, 40)}`;
                transaction = `ViewProduct`;
              } else if (step.pageType === 'cart') {
                action = 'View shopping cart';
                transaction = 'ViewCart';           
              } else if (step.pageType === 'checkout') {
                action = 'Proceed to checkout';
                transaction = 'Checkout';
              } else if (step.pageType === 'login') {
                action = 'Navigate to login page';
                transaction = 'Login';
              } else if (step.pageType === 'register') {
                action = 'Navigate to registration';
                transaction = 'Register';
              } else if (step.pageType === 'account') {
                action = 'View account dashboard';
                transaction = 'AccountDashboard';
              } else if (step.pageType === 'search') {
                const searchMatch = url.match(/[?&](q|query|search|keyword)=([^&]+)/i);
                const searchTerm = searchMatch ? decodeURIComponent(searchMatch[2]) : 'products';
                action = `Search for "${searchTerm}"`;
                transaction = 'Search';
              } else {
                // Generic fallback - extract from URL path
                const pathParts = url.split('/').filter(p => p && !p.match(/^\d+$/) && p.length > 2);
                const lastPart = pathParts[pathParts.length - 1]?.replace(/\.(html|php|jsp|aspx?)$/i, '').replace(/-|_/g, ' ') || 'page';
                action = `Navigate to ${lastPart}`;
                transaction = lastPart.replace(/\s+/g, '').substring(0, 20);
              }
              
              // Generate test data from detected fields
              let testData = '';
              if (step.fields && step.fields.length > 0) {
                const fieldData = step.fields.map(f => {
                  let value = '';
                  const nameLower = f.name.toLowerCase();
                  
                  // Smart defaults based on field name
                  if (nameLower.includes('email') || nameLower.includes('user')) value = 'user@example.com';
                  else if (nameLower.includes('pass')) value = 'password123';
                  else if (nameLower.includes('name') && nameLower.includes('first')) value = 'John';
                  else if (nameLower.includes('name') && nameLower.includes('last')) value = 'Doe';
                  else if (nameLower.includes('phone')) value = '555-1234';
                  else if (nameLower.includes('zip') || nameLower.includes('postal')) value = '10001';
                  else if (nameLower.includes('age')) value = '35';
                  else if (nameLower.includes('address')) value = '123 Main St';
                  else if (nameLower.includes('city')) value = 'New York';
                  else if (nameLower.includes('country')) value = 'USA';
                  else if (nameLower.includes('state')) value = 'NY';
                  else if (nameLower.includes('card') || nameLower.includes('credit')) value = '4111111111111111';
                  else if (nameLower.includes('cvv')) value = '123';
                  else if (nameLower.includes('quantity') || nameLower.includes('qty')) value = '1';
                  else if (f.type === 'select') value = 'option1';
                  else if (f.type === 'checkbox') value = 'true';
                  else value = 'test';
                  
                  return `${f.name}=${value}`;
                }).join(',');
                testData = `\"${fieldData}\"`;
              } else if (step.pageType === 'search') {
                // Default search test data
                testData = '\"keyword=laptop\"';
              }
              
              // Add URL as comment for reference
              const escapedUrl = url.length > 100 ? url.substring(0, 100) + '...' : url;
               csvLines.push(`${index + 1},${action},${transaction},${testData}`);
            });

            results.flows.push({
              name: flowName,
              priority,
              pages: pages.length,
              avgScore: avgScore.toFixed(1),
              steps: pages,
              csv: csvLines.join('\n')
            });
          }
        });

        io.emit('log', { sessionId, type: 'success', message: `\n✅ Discovery complete! Found ${visited.size} pages, ${results.flows.length} flows` });
        
        // Add Vision-Enhanced Flow if vision was used
        if (visionDiscovery && visionResults.length > 0) {
          io.emit('log', { sessionId, type: 'success', message: `\n🔮 Generating Vision-Enhanced Test Scenarios...` });
          
          const visionSteps = visionDiscovery.enhanceFlowsWithVision(visionResults);
          const visionCSV = visionDiscovery.generateCSVFromVision(visionSteps);
          
          results.flows.unshift({  // Add at the beginning (highest priority)
            name: '🔮 Vision-Enhanced Scenarios',
            priority: 'critical',
            pages: visionResults.length,
            avgScore: '10.0',
            steps: visionSteps.map(s => ({
              url: s.url || '',
              title: s.userAction,
              pageType: s.elementType || 'action',
              score: 10,
              depth: 0,
              fields: []
            })),
            csv: visionCSV,
            isVisionEnhanced: true
          });
          
          io.emit('log', { sessionId, type: 'success', message: `   ✨ Vision generated ${visionSteps.length} smart test steps!` });
        }
        
        io.emit('discoveryComplete', { sessionId, results });

      } catch (error) {
        console.error('[Flow Discovery] Error:', error);
        io.emit('error', { sessionId, error: error.message });
        
        // Cleanup
        const discovery = activeDiscoveries.get(sessionId);
        if (discovery) {
          await discovery.browser.close().catch(console.error);
          activeDiscoveries.delete(sessionId);
        }
      }
    })();

    res.json({ 
      success: true, 
      sessionId,
      message: 'Flow discovery started'
    });

  } catch (error) {
    console.error('Flow discovery error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// CSV-based Intelligent Flow Execution
app.post('/api/execute-csv-flow', async (req, res) => {
  try {
    const { sessionId, startUrl, flowData, headless = true } = req.body;
    
    if (!startUrl || !flowData || flowData.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Start URL and flow data are required' 
      });
    }

    console.log(`[CSV Flow] Starting execution from ${startUrl}`);
    console.log(`[CSV Flow] ${flowData.length} steps to execute`);

    // Start execution in background
    const executor = new IntelligentFlowExecutor();
    
    // Track this execution
    activeCsvExecutions.set(sessionId, { executor, cancelled: false });
    
    // Progress callback for real-time updates
    const onProgress = (data) => {
      if (data.type === 'progress') {
        io.emit('progress', { sessionId, ...data });
      } else if (data.type === 'info') {
        io.emit('log', { sessionId, type: 'info', message: data.message });
      } else if (data.type === 'error') {
        io.emit('error', { sessionId, error: data.message });
      } else if (data.type === 'complete') {
        io.emit('log', { sessionId, type: 'success', message: 'Flow execution complete!' });
        io.emit('log', { sessionId, type: 'success', message: `Generated script: ${data.scriptPath}` });
        io.emit('complete', { sessionId });
      }
    };

    // Execute flow (async, don't wait)
    executor.executeFlow(startUrl, flowData, {
      headless,
      sessionId,
      onProgress,
      checkCancelled: () => {
        const execution = activeCsvExecutions.get(sessionId);
        return execution && execution.cancelled;
      }
    }).then(() => {
      activeCsvExecutions.delete(sessionId);
    }).catch(error => {
      console.error('[CSV Flow] Execution error:', error);
      io.emit('error', { sessionId, error: error.message });
      activeCsvExecutions.delete(sessionId);
    });

    // Respond immediately
    res.json({ 
      success: true, 
      sessionId,
      message: 'Flow execution started'
    });

  } catch (error) {
    console.error('CSV flow error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Socket.IO connection
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Convert human input to flow
function convertInputToFlow(input) {
  const lines = input.split('\n').map(l => l.trim()).filter(l => l);
  const flow = ['# Auto-generated flow', ''];
  
  let stepNum = 1;
  let email = null;
  let password = null;
  
  for (const line of lines) {
    if (line.startsWith('#')) {
      flow.push(line);
      continue;
    }
    
    const lower = line.toLowerCase();
    
    // Email/Username line - handle FIRST before URL check (username: email or just email)
    if ((lower.includes('username:') || lower.includes('email:') || (line.includes('@') && !line.startsWith('http'))) && !email) {
      // Extract value after colon if present, otherwise use whole line
      const emailValue = line.includes(':') ? line.split(':')[1].trim() : line;
      if (emailValue.includes('@')) {
        email = emailValue;
        flow.push(`# Step ${stepNum++}: Login`);
        flow.push(`FILL | email-input | ${emailValue}`);
        flow.push('WAIT | 500');
        continue;
      }
    }
    
    // URL - handle both full URLs and bare domains (but NOT email addresses)
    if ((line.match(/^https?:\/\//i) || (line.match(/\.(com|org|net|edu|gov|io|co|dev|app|ai)\b/i) && !line.includes('@') && !line.includes(':'))) && !email) {
      const url = line.match(/^https?:\/\//i) ? line : `https://${line}`;
      flow.push(`# Step ${stepNum++}: Navigate`);
      flow.push(`NAVIGATE | ${url}`);
      flow.push('WAIT | 2000');
      flow.push('SCREENSHOT | 01-start.png');
      flow.push('');
      continue;
    }
    
    // Password (handle "password: value" or just special char string after email)
    if (!password && (lower.includes('password:') || (line.match(/[!@#$%^&*(),.?":{}|<>]/) && email))) {
      // Extract value after colon if present, otherwise use whole line  
      const passwordValue = line.includes(':') && lower.includes('password') ? line.split(':')[1].trim() : line;
      if (passwordValue && email) {
        password = passwordValue;
        flow.push(`FILL | input[type="password"] | ${passwordValue}`);
        flow.push('WAIT | 500');
        flow.push('SCREENSHOT | 02-login.png');
        flow.push('CLICK | submit-button');
        flow.push('WAIT | 3000');
        flow.push('SCREENSHOT | 03-logged-in.png');
        flow.push('');
        continue;
      }
    }
    
    // Commands
    if (lower.includes('click') && (lower.includes('link') || lower.includes('all'))) {
      flow.push(`# Step ${stepNum++}: Navigate links`);
      // Detect which area to click links in
      if (lower.includes('sidebar') || lower.includes('side')) {
        flow.push('CLICK_ALL_LINKS | .sidebar a, aside a, nav a');
      } else if (lower.includes('footer')) {
        flow.push('CLICK_ALL_LINKS | footer a');
      } else if (lower.includes('nav') || lower.includes('menu')) {
        flow.push('CLICK_ALL_LINKS | nav-links');
      } else {
        flow.push('CLICK_ALL_LINKS | nav-links'); // Default
      }
      flow.push('WAIT | 2000');
      flow.push('');
      continue;
    }
    
    if (lower.match(/sign\s*out|logout/)) {
      flow.push(`# Step ${stepNum++}: Logout`);
      flow.push('CLICK | logout');
      flow.push('WAIT | 2000');
      flow.push('SCREENSHOT | 99-logout.png');
      continue;
    }
    
    if (lower.startsWith('click ')) {
      flow.push(`CLICK | text=${line.substring(6)}`);
      flow.push('WAIT | 1000');
    }
  }
  
  return flow;
}

// Start recording session  
async function startRecording(sessionId, flowLines, headless = false, waitTime = 1000) {
  try {
    console.log(`[${sessionId}] Starting recording... (Headless: ${headless}, Wait Time: ${waitTime}ms)`);
    io.emit('log', { sessionId, type: 'info', message: `Starting browser (${headless ? 'headless' : 'headed'})...` });
    
    const browser = await chromium.launch({ 
      headless: headless,
      slowMo: headless ? 0 : 300
    });
    
    const context = await browser.newContext({
      recordHar: { 
        path: `outputs/session-${sessionId}.har`,
        mode: 'full'
      },
      recordVideo: {
        dir: `outputs/videos`,
        size: { width: 1280, height: 720 }
      }
    });
    
    // Start tracing
    await context.tracing.start({ 
      screenshots: true, 
      snapshots: true 
    });
    
    const page = await context.newPage();
    sessions.set(sessionId, { browser, context, page });
    
    // Track this operation
    activeOperations.set(sessionId, { type: 'recording', browser, context, page, cancelled: false });
    
    io.emit('log', { sessionId, type: 'success', message: 'Browser started' });
    
    // Stream screenshots to web UI (works in headless and headed mode)
    let screenshotInterval = setInterval(async () => {
      try {
        const screenshot = await page.screenshot({ type: 'jpeg', quality: 60 });
        io.emit('screenshot', { 
          sessionId, 
          image: screenshot.toString('base64')
        });
      } catch (e) {
        // Page might be navigating, ignore
      }
    }, 1000); // Screenshot every 1 second
    
    // Parse and execute flow
    const steps = parseFlow(flowLines);
    
    for (let i = 0; i < steps.length; i++) {
      // Check if cancelled
      const operation = activeOperations.get(sessionId);
      if (operation && operation.cancelled) {
        io.emit('log', { sessionId, type: 'warning', message: '🛑 Recording cancelled by user' });
        clearInterval(screenshotInterval);
        await browser.close().catch(console.error);
        activeOperations.delete(sessionId);
        sessions.delete(sessionId);
        return;
      }
      
      const step = steps[i];
      
      // Create descriptive action message
      let actionDesc = '';
      switch (step.action.toUpperCase()) {
        case 'NAVIGATE':
          actionDesc = `Navigate to ${step.param1}`;
          break;
        case 'FILL':
          actionDesc = `Fill ${step.param1}`;
          break;
        case 'CLICK':
          actionDesc = `Click ${step.param1}`;
          break;
        case 'CLICK_ALL_LINKS':
          actionDesc = `Click all links in ${step.param1}`;
          break;
        case 'SCREENSHOT':
          actionDesc = `Take screenshot: ${step.param1}`;
          break;
        case 'WAIT':
          actionDesc = `Wait ${step.param1}ms`;
          break;
        default:
          actionDesc = `${step.action} ${step.param1 || ''}`;
      }
      
      io.emit('progress', { 
        sessionId, 
        current: i + 1, 
        total: steps.length,
        step: actionDesc
      });
      
      io.emit('log', { sessionId, type: 'info', message: `[${i + 1}/${steps.length}] ${actionDesc}...` });
      
      try {
        await executeStep(page, step);
        console.log(`  [${i + 1}/${steps.length}] ✓ ${actionDesc}`);
        io.emit('log', { sessionId, type: 'success', message: `✓ ${actionDesc} - Success` });
        
        // Add configurable wait time between steps (except for WAIT commands)
        if (step.action.toUpperCase() !== 'WAIT' && waitTime > 0) {
          await page.waitForTimeout(waitTime);
        }
      } catch (error) {
        console.error(`  [${i + 1}/${steps.length}] ✗ ${actionDesc}: ${error.message}`);
        io.emit('log', { sessionId, type: 'error', message: `✗ ${actionDesc} - ${error.message}` });
      }
    }
    
    // Stop tracing
    await context.tracing.stop({ path: `outputs/trace-${sessionId}.zip` });
    
    // Stop screenshot streaming
    clearInterval(screenshotInterval);
    
    io.emit('log', { sessionId, type: 'success', message: 'Recording complete! Saving HAR file...' });
    
    // Close context (this saves the HAR file) with timeout
    try {
      await Promise.race([
        context.close(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Context close timeout')), 10000))
      ]);
    } catch (error) {
      console.log('Context close error (continuing anyway):', error.message);
    }
    
    // Close browser with timeout
    try {
      await Promise.race([
        browser.close(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Browser close timeout')), 5000))
      ]);
    } catch (error) {
      console.log('Browser close error (will force kill):', error.message);
      // Force kill browser process if it hangs
      try {
        await browser.close({ timeout: 0 });
      } catch {}
    }
    
    // Cleanup operation tracking
    activeOperations.delete(sessionId);
    
    // Wait for HAR file to be written to disk
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Verify HAR file was created
    const harPath = `outputs/session-${sessionId}.har`;
    try {
      await fs.access(harPath);
      io.emit('log', { sessionId, type: 'success', message: `✓ HAR file saved: ${harPath}` });
      
      // NOW emit complete event (AFTER HAR file is confirmed to exist)
      io.emit('complete', { 
        sessionId,
        harFile: `session-${sessionId}.har`,
        traceFile: `trace-${sessionId}.zip`,
        videoFile: null
      });
    } catch (e) {
      io.emit('log', { sessionId, type: 'error', message: `⚠ HAR file not created: ${e.message}` });
      io.emit('error', { sessionId, error: 'HAR file was not created' });
    }
    
    sessions.delete(sessionId);
    
  } catch (error) {
    console.error(`[${sessionId}] Error:`, error);
    io.emit('log', { sessionId, type: 'error', message: `Error: ${error.message}` });
    io.emit('error', { sessionId, error: error.message });
    
    // Cleanup
    activeOperations.delete(sessionId);
    sessions.delete(sessionId);
  }
}

// Parse flow lines
function parseFlow(lines) {
  const steps = [];
  
  // Check if it's pipe-delimited format or simple text format
  const isPipeFormat = lines.some(line => line.includes('|'));
  
  if (isPipeFormat) {
    // Original pipe-delimited format: NAVIGATE | url
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const parts = trimmed.split('|').map(p => p.trim());
      steps.push({
        action: parts[0],
        param1: parts[1] || null,
        param2: parts[2] || null
      });
    }
  } else {
    // Simple text format - intelligent parsing
    let url = null;
    let email = null;
    
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      // First line or line with http/domain = URL
      if (!url && (trimmed.startsWith('http') || trimmed.includes('.com') || trimmed.includes('.org') || trimmed.includes('.net'))) {
        url = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
        steps.push({ action: 'NAVIGATE', param1: url, param2: null });
        steps.push({ action: 'WAIT', param1: '2000', param2: null });
      }
      // Email detection
      else if (trimmed.includes('@') && !email) {
        email = trimmed;
        steps.push({ action: 'FILL', param1: 'email-input', param2: email });
        steps.push({ action: 'WAIT', param1: '500', param2: null });
      }
      // Password (line after email, not containing @ or special keywords)
      else if (email && !trimmed.match(/^(click|signout|logout|wait|navigate)/i)) {
        steps.push({ action: 'FILL', param1: 'password-input', param2: trimmed });
        steps.push({ action: 'WAIT', param1: '500', param2: null });
        steps.push({ action: 'CLICK', param1: 'submit-button', param2: null });
        steps.push({ action: 'WAIT', param1: '3000', param2: null });
        email = null; // Reset to allow multiple logins
      }
      // Logout/signout
      else if (trimmed.match(/^(signout|logout)$/i)) {
        steps.push({ action: 'CLICK', param1: 'logout', param2: null });
      }
      // Click all links
      else if (trimmed.match(/click.*links/i)) {
        steps.push({ action: 'CLICK_ALL_LINKS', param1: null, param2: null });
      }
    }
  }
  
  return steps;
}

// Execute step
async function executeStep(page, step) {
  switch (step.action.toUpperCase()) {
    case 'NAVIGATE':
      await navigateRobust(page, step.param1);
      break;
    case 'CLICK':
      await clickRobust(page, step.param1);
      break;
    case 'FILL':
      const selector = await findElement(page, step.param1);
      await page.fill(selector, step.param2);
      console.log(`  ✓ Filled ${step.param1} with value`);
      break;
    case 'WAIT':
      await page.waitForTimeout(parseInt(step.param1));
      break;
    case 'SCREENSHOT':
      await page.screenshot({ path: `outputs/${step.param1}` });
      break;
    case 'CLICK_ALL_LINKS':
      await clickAllLinksRobust(page, step.param1, { waitBetween: 1000 });
      break;
    default:
      console.warn('Unknown action:', step.action);
  }
}

// Manual Vision Analysis Endpoint
app.post('/api/analyze-vision', async (req, res) => {
  const { 
    image = null, 
    url = 'manual-test', 
    title = 'Manual Upload',
    userInstructions = null 
  } = req.body;
  
  // At least one input source required
  if (!image && !userInstructions) {
    return res.status(400).json({ 
      error: 'Either image or userInstructions (or both) must be provided' 
    });
  }
  
  try {
    const vision = new VisionEnhancedDiscovery();
    const startTime = Date.now();
    
    const result = await vision.analyzePageWithVision(
      image, 
      url, 
      title, 
      userInstructions
    );
    const analysisTime = ((Date.now() - startTime) / 1000).toFixed(2);
    
    // Generate test steps and CSV
    const steps = vision.enhanceFlowsWithVision([{
      url,
      title,
      pageType: result.page_type,
      ...result
    }]);
    
    const csv = vision.generateCSVFromVision(steps);
    
    res.json({
      ...result,
      analysis_time: `${analysisTime}s`,
      test_steps: steps,
      csv
    });
    
  } catch (error) {
    console.error('Vision analysis error:', error);
    res.status(500).json({ 
      error: 'Vision analysis failed', 
      message: error.message 
    });
  }
});

// Vision-based flow discovery endpoint
app.post('/api/discover-flows-vision', async (req, res) => {
  try {
    const { url, instructions, maxSteps = 5 } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    console.log(`\n🔍 Starting vision-based flow discovery for: ${url}`);
    
    // Import VisionFlowExplorer
    const { VisionFlowExplorer } = require('./vision-flow-explorer');
    const explorer = new VisionFlowExplorer();
    
    // Run discovery (returns after completion)
    const result = await explorer.discoverFlows(url, instructions);
    
    res.json({
      success: true,
      ...result
    });
    
  } catch (error) {
    console.error('Vision flow discovery error:', error);
    res.status(500).json({ 
      error: 'Flow discovery failed', 
      message: error.message 
    });
  }
});

// Start server
server.listen(PORT, '0.0.0.0', () => {
  // Get local IP address for LAN access
  const os = require('os');
  const networkInterfaces = os.networkInterfaces();
  let localIP = 'localhost';
  
  // Find the first non-internal IPv4 address
  for (const interfaceName in networkInterfaces) {
    const addresses = networkInterfaces[interfaceName];
    for (const addr of addresses) {
      if (addr.family === 'IPv4' && !addr.internal) {
        localIP = addr.address;
        break;
      }
    }
    if (localIP !== 'localhost') break;
  }
  
  console.log('');
  console.log('🎬 Playwright HAR Recorder Web Portal');
  console.log('=====================================');
  console.log(`🌐 Local:  http://localhost:${PORT}`);
  console.log(`🌐 LAN:    http://${localIP}:${PORT}`);
  console.log('📂 Output directory: ./outputs/');
  console.log(`🔮 Vision test page: http://${localIP}:${PORT}/test-vision.html`);
  console.log('');
  console.log('✨ Access from other devices on your network:');
  console.log(`   http://${localIP}:${PORT}`);
  console.log('');
  console.log('Press Ctrl+C to stop');
  console.log('');
});
