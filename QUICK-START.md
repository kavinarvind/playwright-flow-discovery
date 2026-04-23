# Quick Start Guide

## ✅ Simple 2-Step Process

### 1. Edit your flow
Open `flow.txt` and define your steps (already configured for iLead):

```
NAVIGATE | https://yoursite.com
FILL | input[type="email"] | your@email.com
CLICK | button
```

### 2. Run it
```bash
npm run record
```

That's it! ✅ HAR file saved automatically.

---

## 🛡️ Built-in Error Handling

The recorder automatically handles:

- ✅ **Retries** - Each step retried 2x if it fails
- ✅ **Smart waiting** - Waits for elements before clicking
- ✅ **Network waiting** - Waits for pages to load
- ✅ **Error screenshots** - Auto-captures on failures
- ✅ **Detailed logging** - Shows exactly what's happening

---

## ⚙️ Configuration

Edit top of `recorder.js` to customize:

```javascript
const CONFIG = {
  headless: false,           // true = no browser window
  slowMo: 300,              // Speed (lower = faster)
  timeout: 30000,           // How long to wait per step
  retryAttempts: 2,         // Retry count
  continueOnError: false    // true = keep going if step fails
};
```

**Common tweaks:**

- **Slower execution:** Set `slowMo: 1000`
- **Continue despite errors:** Set `continueOnError: true`
- **No browser window:** Set `headless: true`
- **Longer timeouts:** Set `timeout: 60000`

---

## 🔧 Fixing Issues

### Issue: "Element not found"

**Solution 1:** Increase wait time
```
WAIT | 3000
CLICK | your-selector
```

**Solution 2:** Use WAIT_FOR_SELECTOR
```
WAIT_FOR_SELECTOR | your-selector
CLICK | your-selector
```

**Solution 3:** Find correct selector
```bash
npm run debug
```
This shows all available selectors.

### Issue: "Click not working"

**Try different selector:**
```
# Instead of class:
CLICK | .submit-btn

# Try text:
CLICK | text=Submit

# Try ID:
CLICK | #submit

# Try name:
CLICK | [name="submit"]
```

### Issue: "Links not clicking"

**Update selector in flow.txt:**
```
# Try these in order:
CLICK_ALL_LINKS | nav a
CLICK_ALL_LINKS | .sidebar a
CLICK_ALL_LINKS | aside a
CLICK_ALL_LINKS | ul.menu a
```

### Issue: "Going too fast"

**Add waits:**
```
CLICK | button
WAIT | 3000
```

Or increase `slowMo` in recorder.js config.

---

## 📊 What You Get

After running, you'll have:

- ✅ `output.har` - Complete network recording
- ✅ Screenshots at each step (01-xxx.png, 02-xxx.png, etc.)
- ✅ Error screenshots if anything failed (error-step-X.png)
- ✅ Console output showing exactly what happened

---

## 🎯 Your iLead Flow

Already configured! Just run:

```bash
npm run record
```

It will:
1. Navigate to login
2. Fill credentials  
3. Submit
4. Click all sidebar links
5. Sign out
6. Save HAR

**If sidebar links don't work**, edit flow.txt line 20:
```
CLICK_ALL_LINKS | nav a
```

Try: `aside a`, `.sidebar a`, or `ul a`

---

## 💡 Pro Tips

1. **Test one step at a time** - Comment out other steps with `#`
2. **Use debug mode** - `npm run debug` to find selectors
3. **Increase waits** - Better too slow than too fast
4. **Check screenshots** - See exactly where it failed
5. **Set continueOnError: true** - Get partial HAR even if step fails

---

## 🚀 Quick Commands

```bash
# Run your flow
npm run record

# Debug selectors
npm run debug

# Use different flow file
node recorder.js my-flow.txt my-output.har

# Manual browser (no automation)
npm run browser
```

---

## ❓ FAQ

**Q: Can I see what's happening?**  
A: Yes! Browser window opens by default. Set `headless: false` in config.

**Q: What if a step fails?**  
A: It retries 2x automatically. Check error-step-X.png screenshot.

**Q: Can I make it continue after errors?**  
A: Yes! Set `continueOnError: true` in recorder.js config.

**Q: How do I slow it down?**  
A: Increase `slowMo` value or add more `WAIT` steps.

**Q: Can I record multiple flows?**  
A: Yes! Create flow2.txt, flow3.txt and run:
```bash
node recorder.js flow2.txt output2.har
```

---

Need help? Check the error screenshots and console output!
