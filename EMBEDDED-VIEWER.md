# 🎥 Embedded Trace Viewer & Live Browser View

## Features Added

### 1. 🔍 Trace Viewer in Web Browser
Click **"View Trace in Browser"** to open the Playwright trace viewer directly in your browser - no need for `npx playwright show-trace` anymore!

**Benefits:**
- ✅ View traces instantly in browser
- ✅ No command-line needed
- ✅ Shareable URL for team members
- ✅ Full Playwright trace features (screenshots, DOM snapshots, network timeline)

**How it works:**
- Opens `/trace/{sessionId}` endpoint
- Loads Playwright's official trace viewer at trace.playwright.dev
- Fetches your trace file automatically

### 2. 📺 Live Browser View
See what the browser is doing in real-time directly in the web app!

**Features:**
- ✅ Live screenshots every 500ms
- ✅ Updates as the browser navigates
- ✅ No need to watch the separate browser window
- ✅ Perfect for monitoring headless runs

**How it works:**
- Server captures screenshots every 500ms using `page.screenshot()`
- Screenshots sent via Socket.IO to web UI
- Displayed in "Live Browser View" section
- Automatically hides when recording completes

### 3. 🎬 Video Recording
Automatically records browser session as video!

**Details:**
- Video format: WebM
- Resolution: 1280x720
- Saved to: `outputs/videos/`
- Useful for debugging and sharing

## Usage

### Start the Server
```powershell
npm run web
```

### Access the Web UI
Open: http://localhost:3001

### View Live Browser
1. Enter your flow text
2. Click "Start Recording"
3. Watch the **"Live Browser View"** section update in real-time
4. See exactly what the browser is doing

### View Trace
1. After recording completes
2. Click **"View Trace in Browser"** button
3. Opens in new tab with full trace viewer
4. Features:
   - Action timeline
   - Screenshots at each step
   - Network requests
   - Console logs
   - DOM snapshots
   - Performance metrics

## Technical Details

### Screenshot Streaming
```javascript
// Server captures and streams
setInterval(async () => {
  const screenshot = await page.screenshot({ type: 'jpeg', quality: 60 });
  socket.emit('screenshot', { 
    sessionId, 
    image: screenshot.toString('base64')
  });
}, 500);
```

### Trace Viewer Integration
```javascript
// Uses Playwright's official trace viewer
iframe.src = `https://trace.playwright.dev/?trace=${window.location.origin}/outputs/trace-${sessionId}.zip`;
```

### Video Recording
```javascript
const context = await browser.newContext({
  recordVideo: {
    dir: 'outputs/videos',
    size: { width: 1280, height: 720 }
  }
});
```

## Benefits

### Before
- ❌ Run `npx playwright show-trace` manually
- ❌ Can't see browser activity in web app
- ❌ Switch between windows to monitor

### After
- ✅ Click "View Trace in Browser" button
- ✅ Live screenshots in web UI
- ✅ Everything in one interface
- ✅ Video recording for offline viewing

## API Endpoints

### View Trace Viewer
```
GET /trace/:sessionId
```
Opens trace viewer page

### Get Trace File
```
GET /api/trace/:sessionId/file
```
Returns trace file metadata

### Download Trace
```
GET /api/download/trace/:sessionId
```
Downloads trace ZIP file

## Socket.IO Events

### Screenshot Event
```javascript
socket.on('screenshot', (data) => {
  // data.sessionId - session ID
  // data.image - base64 encoded JPEG
});
```

## Performance

### Screenshot Streaming
- Interval: 500ms (2 screenshots/second)
- Format: JPEG, quality 60
- Average size: ~50KB per screenshot
- Network impact: ~100KB/sec

### Video Recording
- Format: WebM (compressed)
- Resolution: 1280x720
- Average: ~2MB per minute
- Disk space: Plan accordingly for long sessions

## Configuration

### Adjust Screenshot Frequency
Edit `server.js`:
```javascript
setInterval(async () => {
  // ... screenshot code
}, 500); // Change to 1000 for 1 screenshot/second
```

### Adjust Video Quality
Edit `server.js`:
```javascript
recordVideo: {
  dir: 'outputs/videos',
  size: { width: 1920, height: 1080 } // HD quality
}
```

### Disable Features
```javascript
// Disable video recording
const context = await browser.newContext({
  recordHar: { ... },
  // Remove recordVideo option
});

// Disable screenshot streaming
// Comment out the setInterval block
```

## Troubleshooting

### Trace Viewer Not Loading
- Ensure trace file exists in `outputs/trace-{sessionId}.zip`
- Check browser console for CORS errors
- Verify server is serving static files from `outputs/`

### Screenshots Not Updating
- Check Socket.IO connection (browser console should show "connected")
- Verify server is running on correct port (3001)
- Check for JavaScript errors in browser console

### Video Not Saved
- Ensure `outputs/videos/` directory exists
- Check disk space
- Verify browser context has `recordVideo` option
- Video is saved when browser closes

## Tips

1. **Share Traces**: Send the trace URL to teammates: `http://localhost:3001/trace/{sessionId}`
2. **Slow Motion**: Increase `slowMo` in server.js for better screenshot capture
3. **Headless Mode**: Can still see screenshots even with `headless: true`
4. **Archive Videos**: Move completed videos to archive folder to save space

## Next Steps

- ✅ Trace viewer embedded in web app
- ✅ Live browser screenshots
- ✅ Video recording
- 🔮 Potential enhancements:
  - Picture-in-picture browser view
  - VNC integration for full interaction
  - Multiple browser sessions side-by-side
  - Stream actual video instead of screenshots
