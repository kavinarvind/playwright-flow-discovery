# Web Portal - Playwright HAR Recorder

## 🚀 Quick Start

### Start the Web Portal

```bash
npm run web
```

Then open in your browser:
```
http://localhost:3000
```

---

## 🎯 Features

### 1. **Web UI Input**
- ✅ Enter flow in simple human-readable format
- ✅ Auto-converts to flow format
- ✅ One-click execution

### 2. **Real-Time Viewing**
- ✅ Live progress bar
- ✅ Step-by-step execution log
- ✅ Browser window visible during execution
- ✅ Real-time status updates

### 3. **Output Files**
- ✅ **HAR File** - Network recording (download from UI)
- ✅ **Trace File** - Complete execution trace for Playwright Trace Viewer
- ✅ **Screenshots** - Auto-captured at each step

### 4. **Playwright Trace Viewer**
View detailed execution replay:
```bash
npx playwright show-trace outputs/trace-[session-id].zip
```

---

## 📖 How to Use

### Step 1: Start Server
```bash
npm run web
```

### Step 2: Open Browser
Navigate to: `http://localhost:3000`

### Step 3: Enter Your Flow
```
https://secure.ileadtaxvault.com/accounts/login/?next=/

rkavinarvind@gmail.com

Kavin#il01

Click all the links in sidebar

signout
```

### Step 4: Click "Start Recording"
Watch the execution in real-time!

### Step 5: Download Results
- Click "Download HAR File" for network data
- Click "Download Trace" for Playwright viewer

---

## 🔍 Viewing Traces

### Download trace from web UI, then:

```bash
npx playwright show-trace outputs/trace-1234567890.zip
```

**Trace Viewer shows:**
- ✅ Screenshots at every action
- ✅ DOM snapshots
- ✅ Network requests
- ✅ Console logs
- ✅ Timeline of actions
- ✅ Ability to replay execution

---

## 📊 Web Portal Features

### Live Progress
- Progress bar showing completion %
- Current step being executed
- Total steps remaining

### Real-Time Logs
- Color-coded messages (info/success/error)
- Timestamps for each action
- Auto-scrolling log window

### Download Options
- One-click HAR download
- One-click Trace download
- Files stored in `outputs/` folder

---

## 🌐 API Endpoints

The server exposes REST APIs:

### POST `/api/record`
Start a recording session
```javascript
{
  "input": "https://example.com\nuser@email.com\nPassword123!",
  "sessionId": "1234567890"
}
```

### GET `/api/download/har/:sessionId`
Download HAR file

### GET `/api/download/trace/:sessionId`
Download trace file

### GET `/api/sessions`
List all recorded sessions

---

## 📁 Output Files

All outputs saved to `outputs/` folder:

```
outputs/
├── session-1234567890.har      ← HAR file
├── trace-1234567890.zip        ← Trace file (for Playwright viewer)
├── flow-1234567890.txt         ← Generated flow file
├── 01-start.png                ← Screenshots
├── 02-login.png
└── 03-logged-in.png
```

---

## 🎬 Workflow

```
Enter Flow in UI
    ↓
Click "Start Recording"
    ↓
Watch real-time execution
    ↓
Browser opens & executes
    ↓
Download HAR + Trace
    ↓
View in Trace Viewer
```

---

## 💡 Tips

### View Browser During Execution
The browser opens in headed mode (visible) so you can see what's happening.

### Check Multiple Recordings
Each session has unique ID - all files tagged with session ID.

### Replay Execution
Use Trace Viewer to see exactly what happened:
```bash
npx playwright show-trace outputs/trace-*.zip
```

### Stop Server
Press `Ctrl+C` in terminal

---

## 🔧 Configuration

Edit `server.js` to change:

```javascript
const PORT = 3000;  // Change port

// In startRecording function:
headless: false,    // Set true to hide browser
slowMo: 300,        // Adjust speed (ms delay)
```

---

## 📸 Screenshots

The web UI includes:
- Beautiful gradient design
- Real-time progress visualization
- Color-coded log messages
- Easy download buttons
- Example formats

---

## 🚀 Quick Commands

```bash
# Start web portal
npm run web

# Or
npm start

# View trace file
npx playwright show-trace outputs/trace-[id].zip

# List all sessions
ls outputs/
```

---

## ✅ Complete Example

1. **Start server:**
   ```bash
   npm run web
   ```

2. **Open browser:** `http://localhost:3000`

3. **Enter flow:**
   ```
   https://secure.ileadtaxvault.com/accounts/login/?next=/
   user@email.com
   Password123!
   Click all the links in sidebar
   signout
   ```

4. **Click "Start Recording"**

5. **Watch execution** in real-time with:
   - Progress bar
   - Live logs
   - Visible browser

6. **Download results:**
   - HAR file
   - Trace file

7. **View trace:**
   ```bash
   npx playwright show-trace outputs/trace-[id].zip
   ```

Done! 🎉

---

## 🎯 What You Get

- ✅ Beautiful web interface
- ✅ Real-time execution monitoring
- ✅ HAR file output
- ✅ Playwright Trace for detailed replay
- ✅ Screenshots at each step
- ✅ No command line needed!
