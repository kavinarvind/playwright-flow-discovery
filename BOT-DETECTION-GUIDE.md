# 🤖 Bot Detection Handling Guide

## Anti-Bot Features Already Enabled ✅

The system now includes comprehensive bot detection evasion:

### 1. **Browser Fingerprint Masking**
- Removes `navigator.webdriver` flag
- Mocks realistic browser plugins
- Sets proper language and timezone
- Adds Chrome runtime objects

### 2. **Realistic Browser Context**
- User Agent: Latest Chrome on Windows 10
- Viewport: 1920x1080 (common desktop)
- Proper HTTP headers (Accept, Accept-Language, DNT, etc.)
- Locale: en-US with America/New_York timezone

### 3. **Human-Like Behavior**
- Random delays between page loads (500-1500ms)
- Wait 2 seconds after page load for dynamic content
- Automatic cookie consent banner clicking

### 4. **CAPTCHA Detection & Handling**
- Automatically detects CAPTCHA keywords:
  - "captcha", "robot", "verify you are human"
  - "checking your browser", "access denied", "cloudflare"
- **Auto-pauses for 60 seconds** when CAPTCHA detected
- Browser stays visible so you can manually solve it
- Logs clear instructions in real-time

## What Happens During Discovery

1. **Browser launches visibly** (not headless)
2. **Random delay** before each page load
3. **Page loads** with 30-second timeout
4. **Bot detection check** - scans page content
5. **If CAPTCHA detected**:
   - 🤖 Logs: "Bot detection / CAPTCHA detected!"
   - ⏸️ Logs: "Waiting 60 seconds for manual CAPTCHA resolution..."
   - ⏱️ **You have 60 seconds to solve it in the browser window**
   - ▶️ Logs: "Resuming after CAPTCHA wait..."
6. **Cookie consent handling** - tries multiple selectors
7. **Screenshot capture** - sent to UI for live view
8. **Link extraction** - continues crawling

## If Still Blocked 🚫

### Strategy 1: Reduce Crawl Intensity
```
Max Pages: 5-10 (instead of 20+)
Max Depth: 1-2 (instead of 3+)
```
Fewer requests = less suspicious behavior

### Strategy 2: Use Login Credentials
- Sites often allow more requests from logged-in users
- Fill in username/password fields in Discover tab
- System auto-detects login pages and authenticates

### Strategy 3: Manual CAPTCHA Solving
1. **Keep browser window visible** (already default)
2. **Watch the logs** for "CAPTCHA detected" message
3. **Switch to browser window** when paused
4. **Solve CAPTCHA manually** within 60 seconds
5. System auto-resumes after timeout

### Strategy 4: Check Error Logs
Look for specific messages:
- `🤖 Bot detection / CAPTCHA detected` = solve CAPTCHA
- `❌ Error crawling [URL]: timeout` = increase timeout or reduce pages
- `⚠️ Access denied` = IP banned, try different network

### Strategy 5: Different Timing
- Some sites have stricter detection during peak hours
- Try discovery late at night or early morning
- Rate limits often reset hourly/daily

## Real-World Examples

### ✅ Works Well With:
- **demo.opencart.com** - No bot detection
- **httpbin.org** - Test site, no protection
- **example.com** - Static content

### ⚠️ May Need Manual Intervention:
- **walmart.com** - Cloudflare protection, CAPTCHA possible
- **amazon.com** - Advanced bot detection
- **target.com** - Moderate protection

### ❌ Difficult to Crawl:
- **google.com** - Aggressive reCAPTCHA
- **facebook.com** - Strong session handling
- Sites with PerimeterX, Datadome, or other enterprise bot protection

## Advanced Debugging

### Check Browser Console
The anti-detection script runs before page load. To verify:
```javascript
console.log(navigator.webdriver); // Should be: undefined
console.log(window.chrome);        // Should be: {runtime: {}, ...}
console.log(navigator.plugins.length); // Should be: 3
```

### Monitor Network Tab
- Look for 403 Forbidden responses
- Check if certain resources fail to load
- Look for `/cdn-cgi/challenge-platform/` (Cloudflare)

### Watch Server Logs
Located at: `C:\Users\rkavi\playwright\`
Run server with:
```powershell
node server.js
```
Watch for detailed crawl logs in terminal

## Best Practices ✨

1. **Start with small max pages** (5-10) to test
2. **Use credentials** if you have test accounts
3. **Monitor the visible browser** - don't minimize it
4. **Be ready to solve CAPTCHAs** during 60s pause
5. **Check logs frequently** - they tell you exactly what's happening
6. **Try different sites** - some are easier than others

## Technical Details

### Browser Launch Args
```javascript
--disable-blink-features=AutomationControlled
--disable-features=IsolateOrigins,site-per-process
--no-sandbox
--disable-gpu
```

### Realistic Timeouts
- Navigation: 30 seconds
- Page settle: 2 seconds (after load)
- CAPTCHA pause: 60 seconds
- Random delays: 500-1500ms between pages

### Cookie Consent Selectors
System tries multiple patterns:
- `button:has-text("Accept")`
- `button:has-text("Accept All")`
- `[id*="accept"][role="button"]`
- `[class*="accept"][role="button"]`

---

**Questions?** Check the logs - they explain every step in real-time! 📊
