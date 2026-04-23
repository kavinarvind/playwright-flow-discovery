/**
 * Vision-Enhanced Flow Discovery using Claude Vision
 * Analyzes page screenshots to identify ALL interactive elements and test scenarios
 */

const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

class VisionEnhancedDiscovery {
  constructor() {
    this.bedrockClient = new BedrockRuntimeClient({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials: fromIni({ profile: process.env.AWS_PROFILE || 'default' })
    });
  }

  /**
   * Analyze a page screenshot and/or user instructions to identify interactive elements
   * @param {string|null} screenshotBase64 - Base64 encoded screenshot (optional)
   * @param {string} url - Page URL
   * @param {string} pageTitle - Page title
   * @param {string|null} userInstructions - Optional user instructions about the page/flow
   */
  async analyzePageWithVision(screenshotBase64, url, pageTitle, userInstructions = null) {
    // Build context section
    let contextSection = `Page: ${url}\nTitle: ${pageTitle}`;
    
    if (userInstructions && userInstructions.trim()) {
      contextSection += `\n\n**USER INSTRUCTIONS:**\n${userInstructions}`;
    }
    
    // Build analysis prompt
    const analysisPrompt = screenshotBase64 
      ? `Analyze this web page screenshot${userInstructions ? ' combined with the user instructions' : ''} and identify ALL interactive elements for test automation.`
      : `Based on the user instructions and page context, generate test flow elements and scenarios.`;
    
    const prompt = `${analysisPrompt}

IMPORTANT: Respond with ONLY valid JSON. No markdown code blocks, no explanations, just pure JSON.

Required JSON structure:
{
  "elements": [
    {
      "type": "button",
      "text": "Add to Cart",
      "action": "Adds product to cart",
      "selector_hint": "button.add-cart",
      "priority": "high"
    }
  ],
  "scenarios": [
    {
      "name": "Add Product to Cart", 
      "description": "Verify user can add items",
      "steps": ["Navigate to product", "Click Add to Cart", "Verify cart count"],
      "priority": "high"
    }
  ],
  "page_type": "product",
  "insights": "E-commerce product page with checkout flow"
}

JSON Rules:
- NO trailing commas
- Use double quotes only
- IMPORTANT: Limit to maximum 15 elements total
- Prioritize high-value interactive elements only
- Skip navigation links, footers, and low-priority items

Element types to find (prioritize): buttons, input fields, dropdowns, forms, search boxes, "Add to Cart", checkout buttons, login/register, filters.

${contextSection}

Be thorough and find all interactive elements!`;

    try {
      // Build content array for Claude
      const content = [];
      
      // Add screenshot if provided
      if (screenshotBase64) {
        content.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: 'image/jpeg',
            data: screenshotBase64
          }
        });
      }
      
      // Add text prompt
      content.push({
        type: 'text',
        text: prompt
      });
      
      const payload = {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 16384, // Claude Opus 4 supports much higher limits
        temperature: 0.2,
        messages: [
          {
            role: 'user',
            content: content
          }
        ]
      };

      const command = new InvokeModelCommand({
        modelId: 'arn:aws:bedrock:us-east-1:940881760319:inference-profile/us.anthropic.claude-opus-4-6-v1',
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(payload)
      });

      console.log('\n🚀 Calling Claude Opus 4 with max_tokens:', payload.max_tokens);
      
      const response = await this.bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      const text = responseBody.content[0].text;

      console.log('\n📊 CLAUDE RESPONSE DEBUG:');
      console.log('   Length:', text.length, 'characters');
      console.log('   Stop reason:', responseBody.stop_reason);
      console.log('   Usage tokens:', JSON.stringify(responseBody.usage || {}));
      console.log('\n📝 FULL RAW RESPONSE:');
      console.log('━'.repeat(80));
      console.log(text);
      console.log('━'.repeat(80));
      
      // Check if response seems truncated
      if (text.endsWith('...') || !text.trim().endsWith('}')) {
        console.log('⚠️  Response appears truncated!');
      }
      
      // Extract JSON from response (handle markdown code blocks)
      let jsonText = null;
      const codeBlockMatch = text.match(/```json\n([\s\S]*?)\n```/);
      if (codeBlockMatch) {
        jsonText = codeBlockMatch[1];
        console.log('✅ Found JSON in code block');
      } else {
        // Try to find JSON object (handle truncated responses)
        const jsonMatch = text.match(/(\{[\s\S]*\})/);
        if (jsonMatch) {
          jsonText = jsonMatch[1];
          console.log('✅ Found JSON object');
        } else {
          console.log('❌ No JSON structure found');
        }
      }
      
      // Try to repair truncated JSON
      if (jsonText && !jsonText.trim().endsWith('}')) {
        console.log('🔧 Attempting to repair truncated JSON...');
        // Count open braces/brackets
        const openBraces = (jsonText.match(/\{/g) || []).length;
        const closeBraces = (jsonText.match(/\}/g) || []).length;
        const openBrackets = (jsonText.match(/\[/g) || []).length;
        const closeBrackets = (jsonText.match(/\]/g) || []).length;
        
        // Add missing closing characters
        for (let i = 0; i < (openBrackets - closeBrackets); i++) {
          jsonText += ']';
        }
        for (let i = 0; i < (openBraces - closeBraces); i++) {
          jsonText += '}';
        }
        console.log('🔧 Added closing brackets/braces');
      }
      
      if (jsonText) {
        try {
          // Clean common JSON issues
          jsonText = jsonText
            .replace(/,(\s*[}\]])/g, '$1')  // Remove trailing commas
            .replace(/,\s*,/g, ',')          // Remove double commas
            .trim();
          
          console.log('✨ Attempting to parse JSON...');
          const parsed = JSON.parse(jsonText);
          console.log('✅ JSON parsed successfully!');
          console.log(`   - Elements: ${parsed.elements?.length || 0}`);
          console.log(`   - Scenarios: ${parsed.scenarios?.length || 0}`);
          return parsed;
          
        } catch (parseError) {
          console.error('❌ JSON parse failed:', parseError.message);
          console.error('📄 First 500 chars of JSON:', jsonText.substring(0, 500));
          console.error('📄 Last 500 chars of JSON:', jsonText.substring(jsonText.length - 500));
          
          // Return error with raw text for debugging
          return {
            elements: [],
            scenarios: [],
            page_type: 'unknown',
            insights: `JSON Parse Error: ${parseError.message}\n\nRaw response: ${text.substring(0, 500)}...`
          };
        }
      }

      // If no JSON found, return raw text as insight
      console.log('⚠️ No JSON structure found in response');
      return {
        elements: [],
        scenarios: [],
        page_type: 'unknown',
        insights: text.substring(0, 1000)
      };

    } catch (error) {
      console.error('Vision analysis error:', error.message);
      return {
        elements: [],
        scenarios: [],
        page_type: 'unknown',
        insights: `Error: ${error.message}`
      };
    }
  }

  /**
   * Enhance discovered flows with vision analysis
   */
  enhanceFlowsWithVision(visionResults) {
    const enhancedSteps = [];
    let stepNumber = 1;

    visionResults.forEach((result, pageIndex) => {
      // Add navigation to page
      enhancedSteps.push({
        step: stepNumber++,
        userAction: `Navigate to ${result.pageType || 'page'}`,
        transaction: result.pageType || 'Page',
        testData: '',
        url: result.url,
        visionInsights: result.insights
      });

      // Add high-priority interactive elements as separate steps
      const highPriorityElements = result.elements
        .filter(el => el.priority === 'high')
        .slice(0, 5); // Limit to top 5

      highPriorityElements.forEach(element => {
        let action = '';
        let transaction = '';
        let testData = '';

        if (element.type === 'button') {
          action = `Click "${element.text}" button`;
          transaction = `Click_${element.text.replace(/\s+/g, '_')}`;
        } else if (element.type === 'link') {
          action = `Click "${element.text}" link`;
          transaction = `Navigate_${element.text.replace(/\s+/g, '_')}`;
        } else if (element.type === 'input') {
          action = `Fill "${element.text}" field`;
          transaction = `Fill_${element.text.replace(/\s+/g, '_')}`;
          testData = this.generateTestData(element.text);
        } else if (element.type === 'dropdown') {
          action = `Select from "${element.text}" dropdown`;
          transaction = `Select_${element.text.replace(/\s+/g, '_')}`;
          testData = '"option=value"';
        }

        if (action) {
          enhancedSteps.push({
            step: stepNumber++,
            userAction: action,
            transaction: transaction,
            testData: testData,
            selector: element.selector_hint,
            elementType: element.type
          });
        }
      });
    });

    return enhancedSteps;
  }

  /**
   * Generate smart test data based on field name
   */
  generateTestData(fieldName) {
    const nameLower = fieldName.toLowerCase();
    
    if (nameLower.includes('search') || nameLower.includes('query') || nameLower.includes('keyword')) {
      return '"keyword=laptop"';
    } else if (nameLower.includes('email')) {
      return '"email=user@example.com"';
    } else if (nameLower.includes('username') || nameLower.includes('user')) {
      return '"username=testuser"';
    } else if (nameLower.includes('password')) {
      return '"password=Test123!"';
    } else if (nameLower.includes('quantity')) {
      return '"quantity=2"';
    } else if (nameLower.includes('zip') || nameLower.includes('postal')) {
      return '"zip=10001"';
    }
    
    return '"value=test"';
  }

  /**
   * Convert vision results to CSV format
   */
  generateCSVFromVision(visionSteps) {
    const csvLines = ['Step,UserAction,Transaction,TestData'];
    
    visionSteps.forEach(step => {
      csvLines.push(`${step.step},${step.userAction},${step.transaction},${step.testData || ''}`);
    });

    return csvLines.join('\n');
  }
}

module.exports = { VisionEnhancedDiscovery };
