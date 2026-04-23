# 🎉 Text + Image Vision Analysis - Usage Guide

## ✨ What's New?

You can now analyze pages using **three modes**:

### 1️⃣ Text Only Mode
- **No screenshot needed!**
- Just describe your flow or page in plain text
- Claude generates test elements and scenarios from your description
- Perfect for planning flows before implementation

### 2️⃣ Image + Text Combined Mode (Recommended!)
- Upload screenshot + add your instructions
- **Best results** - combines visual analysis with context
- Claude understands what you're looking for
- More accurate element detection

### 3️⃣ Image Only Mode
- Just upload a screenshot
- Automatic visual analysis
- Works as before

---

## 🧪 How to Use

1. Open: http://localhost:3001/test-vision.html

2. **Add Instructions** (Optional but recommended):
   ```
   E-commerce checkout flow:
   1. Add product to cart
   2. Enter shipping address
   3. Select payment method
   4. Confirm order
   
   Look for: Add to Cart button, checkout button, 
   shipping form, payment options, order summary
   ```

3. **Upload Screenshot** (Optional):
   - Drag & drop or click to browse
   - Can be combined with text above or used alone

4. **Click Analyze**:
   - "🔮 Analyze with Claude Vision" (if image uploaded)
   - "📝 Generate Flow from Instructions Only" (text only)

---

## 💡 Example Instructions

### E-Commerce Product Page
```
Product page for electronics:
- Product title and price
- Add to Cart button
- Quantity selector
- Product image gallery
- Customer reviews section
- Related products
- Wishlist button
```

### Login Form
```
Login page with:
- Email input field
- Password input field (with show/hide toggle)
- Remember Me checkbox
- Forgot Password link
- Sign In button
- Create Account link
```

### Dashboard
```
Analytics dashboard with:
- Date range filter (start/end date pickers)
- Status dropdown (Active, Pending, Completed)
- Search bar
- Export button (CSV, PDF)
- Data table with sortable columns
- Pagination controls
```

### Search Page
```
Search results page:
- Search input with autocomplete
- Filter sidebar (price, category, rating)
- Sort dropdown (relevance, price, rating)
- Product grid (12 items per page)
- Load more button
- Applied filters chips (removable)
```

---

## 🎯 When to Use Each Mode

| Mode | Best For | Example |
|------|----------|---------|
| **Text Only** | Planning flows before UI exists | "Design a checkout flow with 3 steps" |
| **Image + Text** | Analyzing existing pages with context | Screenshot + "Focus on payment options" |
| **Image Only** | Quick visual analysis | Just upload any screenshot |

---

## 🔧 Technical Details

### How It Works

1. **Text Only**:
   - Your instructions → Claude Opus 4 text analysis
   - Generates test elements based on description
   - Creates scenarios and steps

2. **Image + Text**:
   - Screenshot → Base64 encoding
   - Combined with your instructions
   - Claude analyzes both simultaneously
   - More accurate results

3. **Image Only**:
   - Screenshot → Base64 encoding
   - Claude Vision identifies elements
   - Generates test scenarios automatically

### API Endpoint

```javascript
POST /api/analyze-vision
Content-Type: application/json

{
  "image": "<base64-or-null>",  // Optional
  "userInstructions": "text",    // Optional
  "url": "page-url",
  "title": "page-title"
}

// At least one of image or userInstructions required
```

### Response Format

```json
{
  "elements": [
    {
      "type": "button",
      "text": "Add to Cart",
      "action": "Adds product to cart",
      "selector_hint": "button.add-cart",
      "priority": "high"
    }
  ],
  "scenarios": [
    {
      "name": "Purchase Flow",
      "description": "Complete checkout process",
      "steps": ["Add to cart", "Checkout", "Payment"],
      "priority": "high"
    }
  ],
  "page_type": "product",
  "insights": "E-commerce product page with checkout flow",
  "analysis_time": "8.5s",
  "test_steps": [...],
  "csv": "..."
}
```

---

## 📊 Results You'll Get

### Elements Found:
- **Type**: button, link, input, dropdown, etc.
- **Text**: Visible label or content
- **Action**: What it does when interacted with
- **Selector**: Best guess at CSS selector
- **Priority**: high/medium/low

### Test Scenarios:
- **Name**: Scenario description
- **Description**: What it tests
- **Steps**: Ordered list of actions
- **Priority**: Importance level

### Downloadable Outputs:
- **JSON**: Full analysis results
- **CSV**: Test steps ready for execution

---

## 🚀 Tips for Best Results

### Writing Good Instructions

✅ **DO**:
- Be specific about elements: "blue Add to Cart button"
- Describe the flow: "multi-step checkout process"
- Mention expected values: "price should be $99.99"
- Include edge cases: "handle out of stock items"

❌ **DON'T**:
- Be too vague: "some buttons"
- Skip context: "test the page" (which page?)
- Use technical jargon without explanation

### Combining With Screenshots

✅ **Best Practice**:
```
Screenshot + Instructions:

"This is a checkout page. Focus on:
1. Payment method selection (credit card, PayPal, etc.)
2. Billing address form
3. Order summary section
4. Place Order button

Ignore: Navigation, footer links"
```

This helps Claude:
- Prioritize relevant elements
- Ignore irrelevant parts
- Understand your testing goals

---

## 🐛 Troubleshooting

### "No image provided" error
- ✅ Either provide image OR text instructions
- ✅ At least one input is required

### Parser errors in JSON
- ✅ Fixed automatically with JSON cleaning
- ✅ Check terminal for debug logs
- ✅ Try simplifying your instructions

### Slow analysis (>30 seconds)
- ✅ Normal for large screenshots + complex instructions
- ✅ Claude Opus 4 is thorough but may take time
- ✅ Try smaller screenshots or simplified text

### No elements found
- ✅ Make instructions more specific
- ✅ Ensure screenshot is clear and readable
- ✅ Try combining image + text for better context

---

## 📝 Quick Start Examples

### Try This Now!

**Example 1: Text Only**
```
Create test flow for login page with:
- Email input
- Password input
- Remember me checkbox
- Sign in button
- Forgot password link
```

**Example 2: Real Page**
1. Go to https://jpetstore.aspectran.com/
2. Take screenshot (F12 → Capture screenshot)
3. Add instructions:
   ```
   Pet store homepage. Find:
   - Category navigation (Fish, Dogs, Cats, etc.)
   - Search box
   - Shopping cart icon
   - Featured products
   ```
4. Analyze!

---

## 🎓 Advanced Usage

### Conditional Logic
```
Login flow with validation:
- If email invalid, show error "Please enter valid email"
- If password wrong, show error "Invalid credentials"
- On success, redirect to dashboard
```

### Multi-Page Flows
```
E-commerce purchase journey:

Page 1 - Product:
- View product details
- Select quantity
- Click Add to Cart

Page 2 - Cart:
- Review items
- Update quantities
- Click Checkout

Page 3 - Checkout:
- Enter shipping
- Select payment
- Confirm order
```

### Data-Driven Tests
```
Search functionality with test data:
- Search term: "laptop" → expect results
- Search term: "xyz123" → expect "no results"
- Search term: "" → expect validation "Please enter search term"
```

---

## ✅ Summary

**Modes Available**:
- ✅ Text only (no image)
- ✅ Image only (no text)
- ✅ Image + Text (best results!)

**What You Get**:
- List of interactive elements
- Test scenarios with steps
- Priority levels
- CSV export for execution

**How to Access**:
- URL: http://localhost:3001/test-vision.html
- Or main app: "Discover Flows" tab → Vision checkbox

**Model Used**:
- Claude Opus 4 via AWS Bedrock
- Vision-capable for screenshots
- Text analysis for instructions

---

🎉 **Ready to test!** Open the page and try it with your own flows!
