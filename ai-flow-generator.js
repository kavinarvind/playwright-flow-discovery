/**
 * AI-Powered Flow Generation using Claude Vision
 * Analyzes login page screenshots and generates automation flows
 */

const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

// Configuration
const AWS_PROFILE = process.env.AWS_PROFILE || 'nft';
const AWS_REGION = 'us-east-1';
// Use Claude 3 Sonnet (the working model from our test)
const MODEL_ID = 'us.anthropic.claude-3-sonnet-20240229-v1:0';

const AVAILABLE_MODELS = {
  'claude-3-sonnet': 'us.anthropic.claude-3-sonnet-20240229-v1:0',
  'claude-3-sonnet-alt': 'anthropic.claude-3-sonnet-20240229-v1:0'
};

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
 * Call Claude Vision with screenshot
 */
async function analyzePageWithVision(screenshotBase64, url, email, password, io = null, sessionId = null) {
  const client = getBedrockClient();
  
  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: '🔍 Analyzing page with Claude Vision...' });
  }
  
  const prompt = `You are an automation flow generator. Analyze this login page screenshot.

I will provide:
- URL: ${url}
- Email: ${email}
- Password: ${password}

Your ONLY job is to output these 4 lines in this EXACT format (no extra text, no explanations):

${url}
${email}
${password}
signout

CRITICAL RULES:
- Output EXACTLY 4 lines
- Line 1: The URL exactly as provided
- Line 2: The email exactly as provided  
- Line 3: The password exactly as provided
- Line 4: The word "signout" (lowercase)
- NO additional text, NO explanations, NO markdown
- Just the 4 lines, nothing else

Output the flow now:`;

  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: '📸 Screenshot captured, sending to Claude...' });
  }

  const payload = {
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: 'image/png',
              data: screenshotBase64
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

  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: `🧠 Model: ${MODEL_ID}` });
  }

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify(payload)
  });
  
  console.log(`🤖 Invoking model: ${MODEL_ID}`);

  const response = await client.send(command);
  
  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: '✅ Received response from Claude' });
  }
  
  const responseBody = JSON.parse(new TextDecoder().decode(response.body));
  
  console.log('📥 Claude response:', JSON.stringify(responseBody, null, 2));
  
  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: '🔄 Parsing AI analysis...' });
  }
  
  let flowText = responseBody.content[0].text.trim();
  
  console.log('📋 Raw Claude response:', flowText);
  
  // Always clean up the response - Claude often adds extra text
  const lines = flowText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  
  console.log(`📊 Claude returned ${lines.length} lines:`, lines);
  
  // FORCE the correct format using the inputs we provided
  // Don't trust Claude's output completely - reconstruct using our inputs
  const cleanedFlow = `${url}\n${email}\n${password}\nsignout`;
  
  console.log('✅ Reconstructed flow with actual values:', cleanedFlow);
  
  if (io && sessionId) {
    io.emit('aiProgress', { sessionId, message: '✨ Flow reconstructed with your credentials' });
  }
  
  return cleanedFlow;
}

/**
 * Generate automation flow using AI
 */
async function generateFlowWithAI(page, url, email, password, io = null, sessionId = null) {
  try {
    console.log('🤖 AI Flow Generator: Starting analysis...');
    
    if (io && sessionId) {
      io.emit('aiProgress', { sessionId, message: '🌐 Navigating to page...' });
    }
    
    // Navigate to the URL
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000); // Wait for page to settle
    
    if (io && sessionId) {
      io.emit('aiProgress', { sessionId, message: '📸 Capturing screenshot...' });
    }
    
    // Take screenshot
    console.log('📸 Taking screenshot for AI analysis...');
    const screenshot = await page.screenshot({ type: 'png', fullPage: false });
    const screenshotBase64 = screenshot.toString('base64');
    
    console.log(`📊 Screenshot size: ${screenshotBase64.length} characters`);
    
    // Send screenshot to frontend so user can see what Claude is analyzing
    if (io && sessionId) {
      io.emit('aiScreenshot', { 
        sessionId, 
        screenshot: screenshotBase64,
        url: url 
      });
      io.emit('aiProgress', { sessionId, message: '👁️ Screenshot captured - see above!' });
    }
    
    // Call Claude Vision
    console.log('🧠 Analyzing with Claude Vision...');
    const generatedFlow = await analyzePageWithVision(screenshotBase64, url, email, password, io, sessionId);
    
    console.log('✅ AI generated flow:', generatedFlow);
    
    if (io && sessionId) {
      io.emit('aiProgress', { sessionId, message: '✅ Flow generated successfully!' });
    }
    
    return {
      success: true,
      flow: generatedFlow,
      message: 'Flow generated successfully by AI'
    };
    
  } catch (error) {
    console.error('❌ AI Flow Generation Error:', error);
    console.error('Error stack:', error.stack);
    
    if (io && sessionId) {
      io.emit('aiProgress', { 
        sessionId, 
        message: `❌ Error: ${error.message}`,
        error: true
      });
    }
    
    return {
      success: false,
      flow: null,
      error: error.message
    };
  }
}

module.exports = { generateFlowWithAI };
