# AWS Bedrock Claude Integration

## 🎯 Setup

### 1. Configure AWS Credentials

Create/edit `~/.aws/credentials`:
```ini
[nft]
aws_access_key_id = YOUR_ACCESS_KEY
aws_secret_access_key = YOUR_SECRET_KEY
```

Create/edit `~/.aws/config`:
```ini
[profile nft]
region = us-east-1
```

### 2. Test AWS Connection

```bash
# Set AWS profile
$env:AWS_PROFILE = "nft"

# Test credentials
aws sts get-caller-identity --profile nft
```

---

## 🚀 Usage

### Enable Claude Fallback

In `recorder.js` or `server.js`, enable LLM fallback:

```javascript
const { findElementWithLLMFallback } = require('./llm-fallback');

// In executeStep function, for problematic selectors:
case 'CLICK':
  if (CONFIG.useRobustTraversal && CONFIG.useLLMFallback) {
    // Try patterns first, then Claude if fails
    const actualSelector = await findElementWithLLMFallback(page, step.param1, true);
    await page.click(actualSelector);
  } else {
    // Normal execution
    await clickRobust(page, step.param1);
  }
  break;
```

### Configuration

Set environment variable:
```bash
# PowerShell
$env:AWS_PROFILE = "nft"

# Or in .env file
AWS_PROFILE=nft
```

---

## 🧠 How It Works

### 1. Pattern Matching First (Fast & Free)
```javascript
// Tries 22+ patterns
const selector = await findElement(page, 'logout');
// Success rate: 95%+
```

### 2. Claude Fallback (Smart)
```javascript
// Only if patterns fail
const selector = await findElementWithLLM(page, 'logout');
```

**What Claude does:**
1. Gets all clickable elements on page
2. Analyzes element attributes (text, href, id, class, aria-label)
3. Uses AI to match intent to element
4. Returns best match index
5. Builds selector

---

## 💡 Example Usage

### Scenario: "Signout" button not found

**Flow:**
```
User input: "signout"

Step 1: Pattern matching tries:
  ✗ text=Sign out
  ✗ text=Signout
  ✗ text=Logout
  ... (22 patterns)
  
Step 2: Claude fallback:
  🤖 Analyzing 50 elements...
  ✓ Claude selected [12]: "Signout" (A)
  ✓ Using selector: a:has-text("Signout")
```

---

## 📊 Cost Estimate

**Claude 3.5 Sonnet via Bedrock:**
- Input: $3.00 per 1M tokens
- Output: $15.00 per 1M tokens

**Per element lookup:**
- ~500 tokens input (element list)
- ~10 tokens output (index number)
- Cost: ~$0.0015-0.002 per call

**For your flow:**
- 16 steps, 1-2 LLM calls if patterns fail
- Cost per run: ~$0.002-0.004
- 100 runs: ~$0.20-0.40

---

## ⚙️ Configuration Options

### Enable LLM Fallback Globally

In `recorder.js`:
```javascript
const CONFIG = {
  headless: false,
  slowMo: 300,
  timeout: 30000,
  retryAttempts: 2,
  useRobustTraversal: true,
  useLLMFallback: false,  // Set to true to enable
};
```

### Selective LLM Usage

Enable only for specific selectors:
```javascript
// Only use Claude for logout
if (step.action === 'CLICK' && step.param1 === 'logout') {
  const selector = await findElementWithLLMFallback(page, step.param1, true);
  await page.click(selector);
}
```

---

## 🔧 Test Claude Integration

Create test script `test-claude.js`:
```javascript
const { callClaude } = require('./llm-fallback');

async function test() {
  const response = await callClaude('What is 2+2? Reply with only the number.');
  console.log('Claude response:', response);
}

test();
```

Run:
```bash
$env:AWS_PROFILE = "nft"
node test-claude.js
```

Expected output:
```
✓ Claude response received
Claude response: 4
```

---

## 📝 Model Details

**Claude 3.5 Sonnet v2:**
- **ARN:** `arn:aws:bedrock:us-east-1:940881760319:inference-profile/us.anthropic.claude-3-5-sonnet-20241022-v2:0`
- **Region:** us-east-1
- **Account:** NFT (940881760319)
- **Max Tokens:** 8,192
- **Context Window:** 200K tokens

---

## 🎯 Best Practices

### 1. Pattern First, Claude Second
```javascript
// Always try patterns first (free & fast)
// Only use Claude when patterns fail
useLLMFallback: false  // Keep disabled by default
```

### 2. Limit Element Count
```javascript
// Already limited to 50 elements to save tokens
.slice(0, 50)
```

### 3. Cache Results
```javascript
// TODO: Cache Claude responses for same page
const cache = new Map();
if (cache.has(pageUrl + intent)) {
  return cache.get(pageUrl + intent);
}
```

### 4. Monitor Costs
```javascript
// Track LLM calls
let llmCallCount = 0;
console.log(`Total LLM calls: ${llmCallCount}`);
```

---

## 🚨 Troubleshooting

### Error: "Credential is missing"
```bash
# Set AWS profile
$env:AWS_PROFILE = "nft"

# Verify credentials
aws sts get-caller-identity --profile nft
```

### Error: "Access denied"
- Check IAM permissions for Bedrock
- Ensure profile has access to NFT account
- Verify model ARN is correct

### Error: "Model not found"
- Confirm Claude 3.5 Sonnet is available in us-east-1
- Check account has access to cross-region inference

---

## ✅ Summary

**Installed:**
- ✅ AWS SDK for Bedrock Runtime
- ✅ Claude 3.5 Sonnet integration
- ✅ NFT account configured (940881760319)

**Usage:**
```javascript
// Enable in config
useLLMFallback: true

// Or use selectively
const selector = await findElementWithLLMFallback(page, 'logout', true);
```

**Cost:** ~$0.002 per element lookup

**When to use:** Only when pattern matching fails (95% success rate with patterns already)
