# 🎬 Playwright HAR Recorder with Correlation Analysis

Modern browser automation tool with real-time HAR recording and intelligent correlation detection. Automatically detects dynamic variables (session IDs, tokens, CSRF) and generates JMeter test plans.

## 🚀 Quick Start

### Prerequisites
- Node.js 20.x or higher
- npm

### Installation

```powershell
# Install backend dependencies
npm install

# Install frontend dependencies
cd client
npm install
cd ..
```

## 💻 Running the Application

### Development Mode (Recommended)

Run backend and frontend separately for development with hot reload:

#### Terminal 1 - Backend Server
```powershell
node server.js
```
✅ Server runs on: **http://localhost:3001**

#### Terminal 2 - React Frontend
```powershell
cd client
npm run dev
```
✅ Frontend runs on: **http://localhost:5173**

Then open your browser to **http://localhost:5173** 🎉

## 📋 Features

### ✨ Browser Recording
- ✅ **Playwright Automation** - Record browser interactions automatically
- ✅ **Natural Language Input** - Human-readable flow syntax
- ✅ **Live Screenshots** - Real-time browser feed during recording
- ✅ **Headless Mode** - Run browser in background
- ✅ **Robust Element Detection** - 22+ selector strategies

### 🔍 HAR Correlation Analysis
- ✅ **Auto Variable Detection** - Session IDs, tokens, CSRF, UUIDs
- ✅ **Source Matching** - Links variables to origin requests
- ✅ **Request Rewriting** - URLs, query params, POST bodies, JSON
- ✅ **Smart Filtering** - Excludes static resources (.js, .css, images)
- ✅ **Correlation Rules** - Regex patterns for value extraction

### 📥 Export Options
- ✅ **Modified HAR** - HAR file with ${variables} substituted
- ✅ **JMeter .jmx** - Ready-to-import test plan with extractors
- ✅ **Correlation Rules JSON** - Variable to regex mappings
- ✅ **Playwright Trace** - Timeline debugger file

### 🎨 Beautiful UI
- ✅ **Pink/Purple Gradient** - Modern dark theme with animations
- ✅ **Real-time Updates** - Live progress, logs, screenshots via Socket.IO
- ✅ **React Components** - Clean, maintainable architecture
- ✅ **Glassmorphism** - Backdrop blur effects
- ✅ **Demo Mode** - Preview features without recording

## 📝 Usage Example

1. **Open** http://localhost:5173
2. **Enter your flow** in the text area:
   ```
   https://example.com/login
   username: testuser@example.com
   password: MyPassword123
   Click all the links in sidebar
   signout
   ```
3. **Choose** Headless Mode (optional)
4. **Click** "▶️ Start Recording"
5. **Watch** real-time progress and live screenshots
6. **View** correlation analysis results
7. **Download** Modified HAR, JMeter .jmx, or Correlation Rules

## 🎯 Flow Syntax

The recorder understands natural language commands:

```
https://example.com                  → Navigate to URL
username: user@email.com             → Fill email/username input
password: MyPassword123              → Fill password input
click all footer links               → Click all links in footer
click all sidebar links              → Click all links in sidebar  
signout                              → Find and click logout button
```

**Auto-Detection Magic:**
- Email fields: Tries 14 different selectors (input[type="email"], #id_username, etc.)
- Password fields: Auto-detects password inputs
- Logout buttons: Finds "Sign Out", "Logout", href*="logout", etc.

## 🧪 Demo Mode

Click **"🎬 View Demo Results"** to see all features instantly:
- 7 sample variables detected
- Before/After URL comparison with ${variable} highlighting
- Full correlation analysis with source requests
- Download buttons ready to use

Perfect for exploring features without running a recording!

## 📁 Project Structure

```
playwright/
├── server.js                 # Express + Socket.IO backend (port 3001)
├── har-analyzer.js           # Correlation engine (complete Java port)
├── jmeter-export.js          # JMeter .jmx generator (600+ lines)
├── robust-traversal.js       # Element detection (22+ strategies)
├── llm-fallback.js           # AWS Bedrock Claude (optional, disabled)
├── client/                   # React frontend
│   ├── src/
│   │   ├── App.jsx                # Main React component with Socket.IO
│   │   ├── App.css                # Pink/purple gradient styles
│   │   └── components/
│   │       ├── FlowInput.jsx      # Flow input + recording controls
│   │       ├── ProgressView.jsx   # Live progress + logs + screenshots
│   │       └── ResultsView.jsx    # HAR analysis results display
│   ├── vite.config.js        # Vite config with proxy to backend
│   ├── index.html            # HTML entry point
│   └── package.json          # Frontend dependencies
├── outputs/                  # Generated files (HAR, traces, videos)
├── public/                   # Original vanilla JS UI (backup)
├── reference/                # Java HAR correlation app (reference)
└── package.json              # Backend dependencies
```

## 🔧 Tech Stack

### Backend
- **Node.js** 20.19.2
- **Express** 5.2.1 - Web server
- **Socket.IO** 4.8.3 - Real-time WebSocket updates
- **Playwright** 1.60.0 - Browser automation & HAR recording
- **AWS SDK** 3.1024.0 - Bedrock Claude 3.5 Sonnet (optional, disabled)

### Frontend  
- **React** 18.3.1 - UI framework
- **Vite** 5.4.2 - Fast build tool with HMR
- **Socket.IO Client** 4.8.3 - Real-time server connection

### Core Logic (Ported from Java)
- **HarAnalysisService** - 1100+ lines (complete port)
- **HarToJmxService** - 600+ lines (JMeter XML generation)
- **CorrelationRegexBuilder** - Regex pattern creation
- **SourceSearchIndex** - Response text indexing for correlation

## 📊 API Endpoints

### Recording
```http
POST /api/record
Content-Type: application/json

{
  "sessionId": "1234567890",
  "flow": "https://example.com\nusername: test@email.com\n...",
  "headless": false
}
```

### Analysis
```http
GET /api/analyze-har/:sessionId
```
Returns: `{ success: true, analysis: { variables, correlations, rewrittenRequests, ... } }`

### Downloads
```http
GET /api/download/har/:sessionId       # Modified HAR with ${variables}
GET /api/download/jmx/:sessionId       # JMeter .jmx test plan  
GET /api/download/rules/:sessionId     # Correlation rules JSON
GET /api/download/trace/:sessionId     # Playwright trace .zip
```

## 🐛 Troubleshooting

### Port Already in Use

```powershell
# Kill existing Node process
Get-Process -Name node | Stop-Process -Force

# Or change port in server.js (line 13)
const PORT = 3002;
```

### Element Detection Failing

The app tries 14+ strategies for email inputs. If it still fails:

1. **Run non-headless** - Uncheck "Headless Mode" to watch browser
2. **Check logs** - Look for "None of the email-input strategies found"
3. **Inspect HTML** - Right-click field → Inspect element
4. **Report selector** - Tell us what you find (we'll add it!)

Example: If field is `<input id="loginEmail">`, we can add `#loginEmail` to strategies.

### Empty HAR File

If analysis shows **"No entries found in HAR file"**:

**Cause:** Recording completed but no login occurred (element detection failed)

**Fix:**
1. Check execution logs for selector errors
2. Run in non-headless mode to debug
3. Verify the URL is correct
4. Check if website requires special interactions

### React Dev Server Not Starting

```powershell
cd client
Remove-Item -Recurse -Force node_modules, package-lock.json
npm install
npm run dev
```

### Backend HAR Analysis Error

If you see "variablesJson" errors:

**Fixed!** ✅ We already patched this:
- Changed `variablesJson: JSON.stringify({ variables }, null, 2)` 
- To: `variablesJson: variables`

Just restart the server: `node server.js`

## 🎯 Feature Comparison with Java App

See [FEATURE_COMPARISON.md](FEATURE_COMPARISON.md) for detailed analysis.

**TL;DR:** We have **95%+ parity** with the Java HAR correlation generator:
- ✅ All core correlation features
- ✅ JMeter export  
- ✅ Modified HAR export
- ✅ Correlation rules
- ✅ **PLUS** Beautiful UI, real-time monitoring, automated recording

## 🚀 Next Steps: LangGraph AI Integration

The React foundation is ready for AI agents:

1. **Chat Interface** - Add Copilot-style sidebar
2. **LangGraph** - Multi-agent workflow orchestration  
3. **Natural Language Planning** - Convert conversations to flows
4. **Agent Monitoring** - Visualize AI decision-making
5. **Memory System** - Context persistence across sessions

## 📄 Files Generated

After each recording in `outputs/` folder:

```
outputs/
├── session-1234567890.har          # Original HAR with all requests
├── trace-1234567890.zip            # Playwright trace for debugging
├── flow-1234567890.txt             # Generated flow steps
└── videos/                         # MP4 recordings (if enabled)
    └── video-1234567890.mp4
```

**Download via UI:**
- Modified HAR (with ${variables})
- JMeter .jmx (test plan)
- Correlation rules JSON
- Playwright trace

## 🔥 Quick Commands

```powershell
# Start everything
node server.js           # Terminal 1 (backend)
cd client; npm run dev   # Terminal 2 (frontend)

# Build for production
cd client
npm run build            # Creates public-react/ folder

# View demo without recording
# Open http://localhost:5173 → Click "🎬 View Demo Results"

# Analyze existing HAR
# GET http://localhost:3001/api/analyze-har/SESSION_ID
```

## 💡 Pro Tips

1. **Use Demo Mode First** - Understand features before recording
2. **Start with Simple Sites** - Test on sites without complex auth
3. **Non-Headless for Debugging** - See what's happening in real browser
4. **Check Execution Logs** - Color-coded info/success/error messages
5. **Save Flow Text** - Keep successful flows for reuse

## 📧 Support

**Check These First:**
1. Browser console (F12) for JavaScript errors
2. Terminal output for backend errors  
3. Execution logs in the app UI
4. [FEATURE_COMPARISON.md](FEATURE_COMPARISON.md) for feature details
5. [client/README.md](client/README.md) for React-specific info

---

**Ready to automate your testing?** 🚀

```powershell
node server.js           # Start backend
cd client; npm run dev   # Start frontend  
# Open http://localhost:5173
```

**Enjoy the beautiful pink/purple gradient UI!** 💜💖
