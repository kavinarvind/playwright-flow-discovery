const { PlaywrightCrawler, Configuration } = require('crawlee');
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

/**
 * Phase 1: Intelligent Flow Discovery
 * 
 * Uses Crawlee + Claude Vision to:
 * 1. Crawl a website from a given URL
 * 2. Take screenshots of each page
 * 3. Use Claude Vision to classify pages (login, checkout, search, etc.)
 * 4. Score pages for performance testing worthiness (1-10)
 * 5. Discover flows automatically (sequences of pages that represent user journeys)
 */

class IntelligentFlowDiscovery {
  constructor() {
    this.bedrockClient = null;
    this.MODEL_ID = 'us.anthropic.claude-3-sonnet-20240229-v1:0';
    this.AWS_PROFILE = 'nft';
    this.AWS_REGION = 'us-east-1';
    this.discoveredPages = [];
    this.discoveredFlows = [];
  }

  /**
   * Get Bedrock client with configured credentials
   */
  getBedrockClient() {
    if (!this.bedrockClient) {
      this.bedrockClient = new BedrockRuntimeClient({
        region: this.AWS_REGION,
        credentials: fromIni({ profile: this.AWS_PROFILE })
      });
    }
    return this.bedrockClient;
  }

  /**
   * Analyze a page screenshot with Claude Vision
   * Returns page classification and performance testing score
   */
  async analyzePageWithVision(screenshot, url, pageTitle) {
    const client = this.getBedrockClient();
    
    const prompt = `Analyze this web page screenshot and provide:

1. Page Type: What type of page is this? (e.g., login, checkout, product listing, search results, home page, account settings, cart, product detail)
2. Performance Testing Score: Rate 1-10 how important this page is for performance testing (10 = critical for load testing like checkout/login, 1 = not important like privacy policy)
3. Key Elements: List the key interactive elements (forms, buttons, links) that are important for user flows
4. Suggested Flow: What user journey/flow does this page belong to? (e.g., "Login Flow", "Checkout Flow", "Search Flow")

URL: ${url}
Page Title: ${pageTitle || 'Unknown'}

Respond in this exact JSON format:
{
  "pageType": "...",
  "performanceScore": X,
  "keyElements": ["...", "..."],
  "suggestedFlow": "...",
  "reasoning": "..."
}`;

    const payload = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 1000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/png',
                data: screenshot.toString('base64')
              }
            },
            {
              type: 'text',
              text: prompt
            }
          ]
        }
      ]
    };

    const command = new InvokeModelCommand({
      modelId: this.MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload)
    });

    const response = await client.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const text = responseBody.content[0].text;
    
    // Extract JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error('Failed to parse Claude Vision response');
  }

  /**
   * Discover flows from a URL with optional credentials
   * 
   * @param {string} url - Starting URL to crawl
   * @param {Object} options - Configuration options
   * @param {number} options.maxPages - Maximum pages to crawl (default: 20)
   * @param {number} options.maxDepth - Maximum crawl depth (default: 3)
   * @param {Object} options.credentials - Optional login credentials
   * @param {function} options.onProgress - Progress callback
   * @returns {Promise<Object>} Discovered flows and pages
   */
  async discoverFlows(url, options = {}) {
    const {
      maxPages = 20,
      maxDepth = 3,
      credentials = null,
      onProgress = () => {}
    } = options;

    this.discoveredPages = [];
    this.discoveredFlows = [];

    onProgress({ type: 'info', message: `Starting flow discovery from ${url}` });
    onProgress({ type: 'info', message: `Max pages: ${maxPages}, Max depth: ${maxDepth}` });

    const configuration = new Configuration({
      persistStorage: false,
      maxRequestRetries: 2
    });

    const crawler = new PlaywrightCrawler({
      configuration,
      maxRequestsPerCrawl: maxPages,
      maxConcurrency: 2, // Lower concurrency for better screenshot/analysis
      headless: true,
      
      async requestHandler({ request, page, enqueueLinks, log }) {
        const currentUrl = request.url;
        const depth = request.userData.depth || 0;

        onProgress({ 
          type: 'info', 
          message: `Crawling: ${currentUrl} (depth: ${depth})` 
        });

        // Wait for page to load
        try {
          await page.waitForLoadState('networkidle', { timeout: 10000 });
        } catch (e) {
          log.warning(`Timeout waiting for networkidle on ${currentUrl}`);
        }

        // Get page title
        const pageTitle = await page.title();

        // Take screenshot
        const screenshot = await page.screenshot({ 
          fullPage: false,
          type: 'png'
        });

        onProgress({ 
          type: 'screenshot', 
          screenshot: screenshot.toString('base64'),
          url: currentUrl 
        });

        // Analyze with Claude Vision
        onProgress({ type: 'info', message: `Analyzing page with Claude Vision...` });
        
        let analysis;
        try {
          analysis = await this.analyzePageWithVision(screenshot, currentUrl, pageTitle);
          onProgress({ 
            type: 'analysis', 
            url: currentUrl,
            analysis 
          });
        } catch (error) {
          log.error(`Failed to analyze ${currentUrl}: ${error.message}`);
          analysis = {
            pageType: 'unknown',
            performanceScore: 5,
            keyElements: [],
            suggestedFlow: 'Unknown Flow',
            reasoning: 'Analysis failed'
          };
        }

        // Store discovered page
        this.discoveredPages.push({
          url: currentUrl,
          title: pageTitle,
          depth,
          ...analysis
        });

        // Enqueue links if not at max depth
        if (depth < maxDepth) {
          await enqueueLinks({
            userData: { depth: depth + 1 },
            strategy: 'same-domain',
            transformRequestFunction: (req) => {
              // Skip static resources
              if (req.url.match(/\.(jpg|jpeg|png|gif|css|js|ico|svg|woff|woff2|ttf)$/i)) {
                return false;
              }
              return req;
            }
          });
        }
      },

      failedRequestHandler({ request, log }) {
        log.error(`Request ${request.url} failed`);
      }
    });

    // Run crawler
    await crawler.run([{ url, userData: { depth: 0 } }]);

    // Group pages into flows
    this.discoveredFlows = this.groupPagesIntoFlows();

    onProgress({ type: 'info', message: `Discovery complete! Found ${this.discoveredPages.length} pages` });
    onProgress({ type: 'info', message: `Identified ${this.discoveredFlows.length} potential flows` });

    return {
      pages: this.discoveredPages,
      flows: this.discoveredFlows,
      summary: {
        totalPages: this.discoveredPages.length,
        totalFlows: this.discoveredFlows.length,
        averageScore: this.calculateAverageScore(),
        highPriorityFlows: this.discoveredFlows.filter(f => f.priority === 'critical' || f.priority === 'high').length
      }
    };
  }

  /**
   * Group discovered pages into logical flows
   */
  groupPagesIntoFlows() {
    const flowMap = new Map();

    // Group pages by suggested flow
    this.discoveredPages.forEach(page => {
      const flowName = page.suggestedFlow || 'Unknown Flow';
      
      if (!flowMap.has(flowName)) {
        flowMap.set(flowName, {
          name: flowName,
          pages: [],
          avgScore: 0,
          priority: 'medium'
        });
      }

      flowMap.get(flowName).pages.push(page);
    });

    // Calculate flow priorities and scores
    const flows = Array.from(flowMap.values()).map(flow => {
      // Calculate average performance score
      const avgScore = flow.pages.reduce((sum, p) => sum + p.performanceScore, 0) / flow.pages.length;
      flow.avgScore = Math.round(avgScore * 10) / 10;

      // Determine priority
      if (avgScore >= 8) {
        flow.priority = 'critical';
      } else if (avgScore >= 6) {
        flow.priority = 'high';
      } else if (avgScore >= 4) {
        flow.priority = 'medium';
      } else {
        flow.priority = 'low';
      }

      // Add flow steps (ordered by depth and score)
      flow.steps = flow.pages
        .sort((a, b) => a.depth - b.depth || b.performanceScore - a.performanceScore)
        .map((p, idx) => ({
          step: idx + 1,
          url: p.url,
          title: p.title,
          pageType: p.pageType,
          score: p.performanceScore
        }));

      return flow;
    });

    // Sort flows by priority and score
    return flows.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return priorityOrder[a.priority] - priorityOrder[b.priority] || b.avgScore - a.avgScore;
    });
  }

  /**
   * Calculate average performance score across all pages
   */
  calculateAverageScore() {
    if (this.discoveredPages.length === 0) return 0;
    const total = this.discoveredPages.reduce((sum, p) => sum + p.performanceScore, 0);
    return Math.round((total / this.discoveredPages.length) * 10) / 10;
  }
}

module.exports = { IntelligentFlowDiscovery };
