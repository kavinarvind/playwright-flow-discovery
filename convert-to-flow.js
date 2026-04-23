const fs = require('fs').promises;

/**
 * Converts human-readable input to flow.txt format
 * 
 * Input format:
 * - URL (starts with http/https)
 * - Email/username
 * - Password
 * - Commands (Click all links, signout, etc.)
 */

async function convertToFlow(inputFile = 'input.txt', outputFile = 'flow.txt') {
  console.log('🔄 Converting human-readable input to flow...\n');
  
  const content = await fs.readFile(inputFile, 'utf-8');
  const lines = content.split('\n').map(l => l.trim()).filter(l => l);
  
  const flow = [];
  let stepNum = 1;
  let url = null;
  let email = null;
  let password = null;
  
  for (const line of lines) {
    // Skip comments
    if (line.startsWith('#')) {
      flow.push(line);
      continue;
    }
    
    // Detect URL
    if (line.match(/^https?:\/\//i)) {
      url = line;
      flow.push(`# Step ${stepNum++}: Navigate to login page`);
      flow.push(`NAVIGATE | ${line}`);
      flow.push('WAIT | 2000');
      flow.push(`SCREENSHOT | 01-login-page.png`);
      flow.push('');
      continue;
    }
    
    // Detect email
    if (line.includes('@') && !email) {
      email = line;
      flow.push(`# Step ${stepNum++}: Fill credentials`);
      flow.push(`FILL | email-input | ${line}`);
      flow.push('WAIT | 500');
      continue;
    }
    
    // Detect password (has special chars, comes after email)
    if (email && !password && (line.match(/[!@#$%^&*(),.?":{}|<>]/)) && !line.includes('@')) {
      password = line;
      flow.push(`FILL | input[type="password"] | ${line}`);
      flow.push('WAIT | 500');
      flow.push(`SCREENSHOT | 02-credentials-filled.png`);
      flow.push('');
      flow.push(`# Step ${stepNum++}: Submit login`);
      flow.push('CLICK | submit-button');
      flow.push('WAIT | 3000');
      flow.push(`SCREENSHOT | 03-logged-in.png`);
      flow.push('');
      continue;
    }
    
    // Detect commands
    const lowerLine = line.toLowerCase();
    
    // Click all links
    if (lowerLine.includes('click') && lowerLine.includes('link')) {
      flow.push(`# Step ${stepNum++}: Click all sidebar links`);
      
      // Detect where links are
      if (lowerLine.includes('sidebar')) {
        flow.push('CLICK_ALL_LINKS | nav-links');
      } else if (lowerLine.includes('menu')) {
        flow.push('CLICK_ALL_LINKS | nav-links');
      } else if (lowerLine.includes('nav')) {
        flow.push('CLICK_ALL_LINKS | nav-links');
      } else {
        flow.push('CLICK_ALL_LINKS | nav-links');
      }
      
      flow.push('WAIT | 2000');
      flow.push('');
      continue;
    }
    
    // Sign out / Logout
    if (lowerLine.match(/sign\s*out|logout|log\s*out/)) {
      flow.push(`# Step ${stepNum++}: Sign out`);
      flow.push('CLICK | logout');
      flow.push('WAIT | 2000');
      flow.push(`SCREENSHOT | 04-signed-out.png`);
      continue;
    }
    
    // Click specific element
    if (lowerLine.startsWith('click ')) {
      const target = line.substring(6).trim();
      flow.push(`CLICK | text=${target}`);
      flow.push('WAIT | 1000');
      continue;
    }
    
    // Fill field
    if (lowerLine.startsWith('fill ') || lowerLine.startsWith('type ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 3) {
        const selector = parts[1];
        const value = parts.slice(2).join(' ');
        flow.push(`FILL | ${selector} | ${value}`);
      }
      continue;
    }
    
    // Wait
    if (lowerLine.startsWith('wait ')) {
      const ms = line.match(/\d+/)?.[0] || '2000';
      flow.push(`WAIT | ${ms}`);
      continue;
    }
    
    // Screenshot
    if (lowerLine.includes('screenshot')) {
      const filename = line.match(/[\w-]+\.png/)?.[0] || 'screenshot.png';
      flow.push(`SCREENSHOT | ${filename}`);
      continue;
    }
  }
  
  // Add header
  const finalFlow = [
    '# Auto-generated flow from human-readable input',
    '# Generated: ' + new Date().toISOString(),
    '',
    ...flow
  ];
  
  await fs.writeFile(outputFile, finalFlow.join('\n'));
  
  console.log('✅ Flow file generated!');
  console.log(`📄 Input: ${inputFile}`);
  console.log(`📝 Output: ${outputFile}`);
  console.log(`\n📋 Generated ${flow.filter(l => l && !l.startsWith('#')).length} steps`);
}

// Run if called directly
if (require.main === module) {
  const inputFile = process.argv[2] || 'input.txt';
  const outputFile = process.argv[3] || 'flow.txt';
  
  convertToFlow(inputFile, outputFile).catch(error => {
    console.error('❌ Error:', error.message);
    process.exit(1);
  });
}

module.exports = { convertToFlow };
