# Quick Start Guide: HAR Correlation Analysis

## 🎯 What We've Built

A complete HAR correlation analyzer matching the Java har-correlation-generator app, with these **5 key features**:

1. ✅ **Intelligent Correlation Engine** - Detects dynamic parameters automatically
2. ✅ **Interactive Correlation Table** - View all correlations with source/destination mapping
3. ✅ **One-Click Export** - Download Modified HAR, JMeter .jmx, or Correlation Rules JSON
4. ✅ **Side-by-Side Request Viewer** - Compare original vs. modified requests with variable highlighting
5. ✅ **Variables Sidebar** - Extracted variables with download buttons

---

## 🚀 Quick Start (3 Steps)

### Step 1: Start the Server
```powershell
cd c:\Users\rkavi\playwright
node server.js
```

**Expected Output:**
```
Server is running on http://localhost:3001
Socket.IO ready for real-time updates
```

### Step 2: Open Browser
Navigate to: **http://localhost:3001**

### Step 3: Record & Analyze
1. Enter your automation flow (or use the pre-filled example)
2. Check "Headless Mode" if you don't want to see the browser
3. Click **"▶️ Start Recording"**
4. Wait for completion (~30-60 seconds)
5. **Results automatically appear!**

---

## 📊 What You'll See

### Upload Section (Initial View)
```
┌────────────────────────────────────┐
│  🎬 Playwright HAR Recorder        │
│  Intelligent Correlation           │
├────────────────────────────────────┤
│  📝 Flow Input                     │
│  ┌──────────────────────────────┐  │
│  │ https://example.com          │  │
│  │ username: user@email.com     │  │
│  │ password: myPassword         │  │
│  │ click all sidebar links      │  │
│  │ signout                      │  │
│  └──────────────────────────────┘  │
│  ☑ Headless Mode                   │
│  [▶️ Start Recording]              │
└────────────────────────────────────┘
```

### Results Section (After Recording)
```
┌──────────────────────────────────────────────────────┐
│  Variables Sidebar  │  Main Pane                     │
├─────────────────────┼────────────────────────────────┤
│ [Download HAR]      │  📊 Statistics:                │
│ [JMeter .jmx]       │  ┌────┬────┬────┬────┐        │
│ [Rules JSON]        │  │ 88 │ 12 │ 45 │ 23 │        │
│                     │  └────┴────┴────┴────┘        │
│ Extracted Variables │                                │
│ ┌─────────────────┐ │  📊 Correlation Table:        │
│ │ sessionid       │ │  ┌──────────────────────────┐ │
│ │ xyz123...       │ │  │Variable│Source│Dest│Type│ │
│ ├─────────────────┤ │  ├────────┼──────┼────┼────┤ │
│ │ authtoken       │ │  │session │R1    │R5  │BODY│ │
│ │ abc456...       │ │  └──────────────────────────┘ │
│ ├─────────────────┤ │                                │
│ │ userid          │ │  🔄 Modified Requests:        │
│ │ 789             │ │  ┌──────────────────────────┐ │
│ └─────────────────┘ │  │Original: /users/123      │ │
│                     │  │Modified: /users/${userid}│ │
│                     │  └──────────────────────────┘ │
└─────────────────────┴────────────────────────────────┘
```

---

## 🔧 API Endpoints Reference

### Recording
```
POST /api/record
Body: {
  "sessionId": "1775451287539",
  "flow": "https://example.com\nusername: test",
  "headless": false
}
```

### Analysis
```
GET /api/analyze-har/:sessionId
Returns: {
  "success": true,
  "analysis": {
    "modifiedHarJson": {...},      // HAR with ${variables}
    "variablesJson": {...},         // Variable→value mapping
    "regexByVariable": {...},       // Variable→regex patterns
    "correlations": [...],          // Correlation details
    "rewrittenRequests": [...]      // Before/after comparisons
  }
}
```

### Downloads
```
GET /api/download/har/:sessionId      → session-123-modified.har
GET /api/download/jmx/:sessionId      → session-123.jmx
GET /api/download/rules/:sessionId    → correlation-rules-123.json
```

---

## 📥 Download Formats

### 1. Modified HAR (with ${variables})
**File**: `session-{id}-modified.har`

**Example**:
```json
{
  "log": {
    "entries": [
      {
        "request": {
          "url": "https://api.example.com/users/${userid}",
          "postData": {
            "text": "{\"sessionId\":\"${sessionid}\"}"
          }
        }
      }
    ]
  }
}
```

**Use Case**: Import into load testing tools that support HAR with variables

---

### 2. JMeter .jmx Test Plan
**File**: `session-{id}.jmx`

**Structure**:
```xml
<jmeterTestPlan>
  <TestPlan>
    <Arguments>
      <Argument name="sessionid" value="xyz123"/>
      <Argument name="userid" value="789"/>
    </Arguments>
  </TestPlan>
  <ThreadGroup testname="SC01_01-Login">
    <HTTPSamplerProxy testname="R1 POST /login">
      <RegexExtractor refname="sessionid" regex="&quot;sessionId&quot;\\s*:\\s*&quot;(.+?)&quot;"/>
    </HTTPSamplerProxy>
    <HTTPSamplerProxy testname="R2 GET /users/${userid}">
      <HeaderManager>
        <Header name="Authorization" value="Bearer ${sessionid}"/>
      </HeaderManager>
    </HTTPSamplerProxy>
  </ThreadGroup>
</jmeterTestPlan>
```

**Features**:
- Transaction grouping (>1 second gap = new transaction)
- User-defined variables
- HTTP samplers with all headers
- Regex extractors for variable capture
- Request/response correlation

**Use Case**: Open in Apache JMeter for load testing

---

### 3. Correlation Rules JSON
**File**: `correlation-rules-{id}.json`

**Example**:
```json
{
  "sessionid": "\"sessionId\"\\s*:\\s*\"(.+?)\"",
  "userid": "\"id\":\\s*(\\d+)",
  "authtoken": "\"token\":\\s*\"([^\"]+)\""
}
```

**Use Case**: Import into other testing tools or use for documentation

---

## 💡 Example Flow Patterns

### Basic Login Flow
```
https://example.com/login
username: test@example.com
password: mypassword123
```

### Complete E-Commerce Flow
```
https://shop.example.com
username: buyer@test.com
password: SecurePass123
click all category links
Add to cart
Proceed to checkout
signout
```

### API Testing Flow
```
https://api.example.com/auth/login
{"username": "api_user", "password": "api_pass"}
https://api.example.com/users
https://api.example.com/orders
```

---

## 🎨 UI Features (Matching Java App)

### Color Coding
- **Blue** - Total requests
- **Green** - Variables detected
- **Orange** - Correlations found
- **Blue** - Modified requests

### Variable Highlighting
- Yellow striped background: `${variableName}`
- Green badge: SOURCE (request that extracts variable)
- Blue badge: DESTINATION (request that uses variable)

### Sidebar (Sticky, 300px)
- Download buttons at top
- Variables list below
- Scrollable when many variables
- Matches Java app design exactly

---

## 🔬 How Correlation Detection Works

### 1. Request Classification
- Filters out static resources (.css, .js, .png)
- Filters out third-party domains
- Keeps only dynamic API requests

### 2. Response Indexing
- Indexes all response bodies
- Creates searchable value map
- Stores location of each unique value

### 3. Correlation Detection
- Scans request URLs, headers, bodies
- Searches for values in response index
- Creates variable mappings

### 4. HAR Modification
- Replaces values with ${variableName}
- Rewrites URLs: `/users/123` → `/users/${userid}`
- Rewrites bodies: `{"id": 123}` → `{"id": ${userid}}`
- Generates regex patterns for extraction

---

## 📊 Statistics Explained

### Total Requests
- All HTTP requests in the HAR file
- Includes modified and unmodified requests

### Variables Detected
- Unique dynamic values found
- Each variable has a regex extraction pattern

### Correlations Found
- Mappings between source and destination
- Shows data flow through the application

### Modified Requests
- Requests where URLs or bodies were rewritten
- Contains ${variableName} substitutions

---

## 🎯 Best Practices

### 1. Recording Tips
- ✅ Use headless mode for faster recording
- ✅ Keep flows focused (5-10 steps max)
- ✅ Include login/logout for complete sessions
- ❌ Avoid recording too many redundant actions

### 2. JMeter Usage
- Open .jmx file in JMeter
- Review thread groups (one per transaction)
- Check regex extractors are correct
- Adjust user variables if needed
- Run test with multiple threads

### 3. HAR Import
- Modified HAR works with tools supporting variables
- Use for K6, Gatling, or custom scripts
- Variables follow ${name} convention
- Import into performance testing tools

---

## 🐛 Troubleshooting

### HAR File Not Found
**Error**: "HAR file not found: session-123.har"

**Solution**:
- Wait for recording to complete
- Check `outputs/` folder for HAR file
- Ensure browser closed properly
- Check server logs for errors

### No Variables Detected
**Possible Causes**:
- All requests are to static resources
- Responses don't contain reusable values
- Third-party domains were filtered out

**Solution**:
- Record dynamic API interactions
- Include login flows with tokens
- Check that requests have JSON responses

### JMeter File Won't Open
**Check**:
- File extension is `.jmx`
- XML structure is valid
- JMeter version is 5.x or higher

---

## 📚 Documentation Files

1. **COMPLETE-FEATURES.md** - Feature comparison with Java app
2. **HAR-ANALYSIS.md** - Detailed correlation analysis documentation
3. **WEB-PORTAL.md** - Web portal usage guide
4. **QUICK-START.md** - This file

---

## 🎉 Success!

You now have a complete HAR correlation analyzer with:
- ✅ Live browser automation
- ✅ Real-time progress monitoring
- ✅ Automatic correlation detection
- ✅ JMeter test plan generation
- ✅ Modern dark UI matching Java app
- ✅ All 5 key features from the original app

**Next Steps**:
1. Start the server: `node server.js`
2. Open http://localhost:3001
3. Record your first session
4. Download JMeter .jmx file
5. Load test your application!

---

**Questions?** Check the other documentation files or review the example HAR analysis results.
