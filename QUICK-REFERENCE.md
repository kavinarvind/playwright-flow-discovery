## 🤖 Bot Detection - Quick Reference

### ✅ What's Implemented

1. **Browser Fingerprint Masking**
   - `navigator.webdriver` = undefined
   - Realistic plugins, languages, chrome object

2. **Stealth Browser Launch**
   - Visible browser (helps bypass detection)
   - Latest Chrome user agent
   - Realistic viewport (1920x1080)
   - Proper HTTP headers

3. **Human-Like Behavior**
   - Random delays: 500-1500ms between pages
   - 2 second settle time after page load
   - Auto-clicks cookie consent buttons

4. **CAPTCHA Handling**
   - Auto-detects: "captcha", "robot", "verify you are human", "cloudflare"
   - **Pauses 60 seconds** for manual solving
   - Logs clear instructions
   - Browser stays visible

5. **Enhanced Error Logging**
   - Shows detailed navigation steps
   - Reports detected CAPTCHAs
   - Counts links found
   - Logs cookie consent actions

### 🧪 How to Test

**Test Sites:**
- ✅ **demo.opencart.com** - Works perfectly, no bot detection
- ⚠️ **walmart.com** - May show CAPTCHA (you'll have 60s to solve it)
- ⚠️ **amazon.com** - Strong detection, watch for CAPTCHA pause

**Test Steps:**
1. Go to http://localhost:3001
2. Click "Discover Flows" tab
3. Enter URL: `https://demo.opencart.com`
4. Set Max Pages: `5` (small test)
5. Click "🔍 Discover Flows"
6. **Watch the browser window** that opens
7. **Check logs** for detailed progress
8. If CAPTCHA appears:
   - Log will say: "🤖 Bot detection / CAPTCHA detected!"
   - Log will say: "⏸️ Waiting 60 seconds..."
   - **Solve it in the browser window**
   - Crawler continues automatically

### 📊 What You'll See in Logs

**Normal Flow:**
```
📄 [1/5] Crawling: https://demo.opencart.com
   ⏳ Loading page...
   ✅ Page loaded
   🍪 Accepted cookies
   ✅ home → Product Browsing (score: 9/10)
   🔗 Extracting links...
   Found 45 links
   Will crawl 5 same-domain links
```

**With CAPTCHA:**
```
📄 [1/5] Crawling: https://walmart.com
   ⏳ Loading page...
   ✅ Page loaded
   🤖 Bot detection / CAPTCHA detected on https://walmart.com!
   ⚠️ Please solve CAPTCHA in the browser window manually
   ⏸️ Waiting 60 seconds for manual CAPTCHA resolution...
   [60 seconds pass - YOU SOLVE IT]
   ▶️ Resuming after CAPTCHA wait...
```

### 🛠️ Troubleshooting

| Issue | Solution |
|-------|----------|
| Browser closes immediately | Check server logs for errors, increase timeout |
| No pages discovered | Look for "Bot detection" in logs, try smaller max pages |
| CAPTCHA not solved in time | Run again, be ready to solve within 60s |
| "Access denied" messages | Site has IP-based blocking, try different network |
| Empty CSV generated | Site blocks completely, use test credentials |

### 💡 Pro Tips

1. **Start small** - Use max pages = 5 for testing
2. **Watch the browser** - Don't minimize it, you need to see CAPTCHAs
3. **Use credentials** - Login bypasses many rate limits
4. **Check logs first** - They tell you exactly what's happening
5. **Be patient** - 60 second CAPTCHA pause is intentional

---

**Documentation:** See `BOT-DETECTION-GUIDE.md` for full details
