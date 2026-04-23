/**
 * AWS Bedrock LLM fallback for element detection
 * Uses Claude 3.5 Sonnet via AWS Bedrock
 */

const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

// Configuration
const AWS_PROFILE = process.env.AWS_PROFILE || 'nft';
const AWS_REGION = 'us-east-1';
const NFT_ACCOUNT_ID = '940881760319';

// Claude 3.5 Sonnet v2 ARN
const MODEL_ID = `arn:aws:bedrock:${AWS_REGION}:${NFT_ACCOUNT_ID}:inference-profile/us.anthropic.claude-3-5-sonnet-20241022-v2:0`;

// Create Bedrock client
let bedrockClient = null;

function getBedrockClient() {
  if (!bedrockClient) {
    bedrockClient = new BedrockRuntimeClient({
      region: AWS_REGION,
      credentials: fromIni({ profile: AWS_PROFILE })
    });
  }
  return bedrockClient;
}

/**
 * Call Claude 3.5 Sonnet via AWS Bedrock
 */
async function callClaude(prompt, maxTokens = 500) {
  const client = getBedrockClient();
  
  const payload = {
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: prompt
          }
        ]
      }
    ],
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: maxTokens,
    temperature: 0,
    top_k: 250,
    top_p: 0.9,
    stop_sequences: []
  };

  try {
    const command = new InvokeModelCommand({
      modelId: MODEL_ID,
      body: JSON.stringify(payload),
      accept: 'application/json',
      contentType: 'application/json'
    });

    const response = await client.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    
    console.log('  ✓ Claude response received');
    
    // Extract text from Claude response
    let reply = '';
    for (const content of responseBody.content || []) {
      reply += content.text || '';
    }
    
    return reply.trim();
    
  } catch (error) {
    console.error('  ❌ Bedrock call failed:', error.message);
    throw new Error(`Bedrock API error: ${error.message}`);
  }
}

/**
 * Use Claude to find element when pattern matching fails
 */
async function findElementWithLLM(page, intent) {
  console.log(`  🤖 Using Claude 3.5 Sonnet for: ${intent}`);
  
  // Get all interactive elements
  const elements = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('a, button, [role="button"], input[type="submit"]'))
      .slice(0, 50) // Limit to save tokens
      .map((el, idx) => ({
        index: idx,
        tag: el.tagName,
        text: el.textContent?.trim().substring(0, 50) || '',
        href: el.getAttribute('href') || '',
        id: el.id || '',
        class: el.className || '',
        ariaLabel: el.getAttribute('aria-label') || '',
        type: el.getAttribute('type') || ''
      }));
  });
  
  if (elements.length === 0) {
    throw new Error('No interactive elements found on page');
  }

  // Create prompt for Claude
  const prompt = `You are analyzing a web page to find a specific element.

TASK: Find the element that matches this intent: "${intent}"

AVAILABLE ELEMENTS:
${elements.map((el, i) => `${i}. <${el.tag}> text="${el.text}" href="${el.href}" id="${el.id}" class="${el.class}" aria-label="${el.ariaLabel}" type="${el.type}"`).join('\n')}

INSTRUCTIONS:
- Respond with ONLY the index number (0-${elements.length - 1}) of the best matching element
- If no element matches, respond with: -1
- Examples:
  - For "logout" intent, choose elements with text like "Sign out", "Logout", "Signout"
  - For "submit" intent, choose submit buttons or primary action buttons
  - For "email-input" intent, choose email or username input fields

Your response (number only):`;

  try {
    const response = await callClaude(prompt, 50);
    const index = parseInt(response.trim());
    
    if (isNaN(index) || index === -1 || index >= elements.length) {
      throw new Error('Claude could not find matching element');
    }
    
    const element = elements[index];
    console.log(`  ✓ Claude selected [${index}]: "${element.text}" (${element.tag})`);
    
    // Build selector for the best match
    if (element.id) {
      return `#${element.id}`;
    } else if (element.href) {
      return `[href="${element.href}"]`;
    } else if (element.text) {
      const cleanText = element.text.substring(0, 30);
      return `${element.tag.toLowerCase()}:has-text("${cleanText}")`;
    }
    
    return `${element.tag.toLowerCase()}`;
    
  } catch (error) {
    console.error('  ❌ Claude LLM fallback failed:', error.message);
    throw error;
  }
}

/**
 * Enhanced findElement with optional Claude fallback
 */
async function findElementWithLLMFallback(page, selector, useLLM = false) {
  // Import findElement from robust-traversal
  const { findElement } = require('./robust-traversal');
  
  try {
    // Try pattern-based first
    return await findElement(page, selector);
  } catch (error) {
    if (useLLM) {
      console.log('  ⚠️  Pattern matching failed, trying Claude...');
      return await findElementWithLLM(page, selector);
    }
    throw error;
  }
}

module.exports = {
  callClaude,
  findElementWithLLM,
  findElementWithLLMFallback,
  getBedrockClient
};
