/**
 * Manual Screenshot Analyzer
 * Upload any screenshot and see what Claude Vision finds
 * 
 * Usage: node test-screenshot.js <path-to-screenshot.jpg>
 * Example: node test-screenshot.js screenshot.jpg
 */

const { VisionEnhancedDiscovery } = require('./vision-discovery');
const fs = require('fs');
const path = require('path');

async function analyzeScreenshot(imagePath) {
  console.log('🔮 Manual Screenshot Analysis\n');
  console.log('━'.repeat(60));
  
  // Check if file exists
  if (!fs.existsSync(imagePath)) {
    console.log(`❌ Error: File not found: ${imagePath}`);
    console.log('\nUsage: node test-screenshot.js <path-to-image>');
    console.log('Example: node test-screenshot.js screenshot.jpg\n');
    process.exit(1);
  }

  try {
    // Read image and convert to base64
    console.log(`\n📁 Loading image: ${path.basename(imagePath)}`);
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');
    const fileSizeKB = (imageBuffer.length / 1024).toFixed(2);
    console.log(`   Size: ${fileSizeKB} KB`);
    
    // Initialize vision discovery
    console.log('\n🚀 Initializing Claude Vision...');
    const vision = new VisionEnhancedDiscovery();
    
    // Analyze
    console.log('📡 Sending to Claude Opus 4 for analysis...');
    console.log('   This may take 5-15 seconds...\n');
    
    const startTime = Date.now();
    const result = await vision.analyzePageWithVision(
      base64Image,
      'manual-test',
      path.basename(imagePath, path.extname(imagePath))
    );
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('━'.repeat(60));
    console.log(`✅ Analysis Complete! (${elapsed}s)\n`);
    
    // Display results
    console.log('📊 RESULTS:\n');
    console.log(`   Page Type: ${result.page_type || 'unknown'}`);
    console.log(`   Elements Found: ${result.elements?.length || 0}`);
    console.log(`   Scenarios Found: ${result.scenarios?.length || 0}`);
    
    // Show elements
    if (result.elements && result.elements.length > 0) {
      console.log('\n🎯 INTERACTIVE ELEMENTS FOUND:\n');
      result.elements.forEach((elem, idx) => {
        const icon = elem.type === 'button' ? '🔘' :
                    elem.type === 'link' ? '🔗' :
                    elem.type === 'input' ? '📝' :
                    elem.type === 'dropdown' ? '📋' :
                    elem.type === 'tab' ? '📑' : '⚡';
        
        console.log(`   ${idx + 1}. ${icon} ${elem.type.toUpperCase()}`);
        console.log(`      Text: "${elem.text}"`);
        console.log(`      Action: ${elem.action}`);
        console.log(`      Priority: ${elem.priority || 'medium'}`);
        if (elem.selector_hint) {
          console.log(`      Selector: ${elem.selector_hint}`);
        }
        console.log('');
      });
    }
    
    // Show scenarios
    if (result.scenarios && result.scenarios.length > 0) {
      console.log('🎬 TEST SCENARIOS SUGGESTED:\n');
      result.scenarios.forEach((scenario, idx) => {
        console.log(`   ${idx + 1}. ${scenario.name || scenario}`);
        if (scenario.description) {
          console.log(`      ${scenario.description}`);
        }
        console.log('');
      });
    }
    
    // Show insights
    if (result.insights) {
      console.log('💡 INSIGHTS:\n');
      console.log(`   ${result.insights}\n`);
    }
    
    // Generate test steps
    console.log('━'.repeat(60));
    console.log('\n📝 Generating Test Steps...\n');
    const steps = vision.enhanceFlowsWithVision([{
      url: 'manual-test',
      title: path.basename(imagePath),
      ...result
    }]);
    
    if (steps.length > 0) {
      console.log(`✅ Generated ${steps.length} test steps:\n`);
      steps.slice(0, 10).forEach((step, idx) => {
        console.log(`   ${idx + 1}. ${step.action}`);
        if (step.value) {
          console.log(`      Value: ${step.value}`);
        }
      });
      
      if (steps.length > 10) {
        console.log(`   ... and ${steps.length - 10} more steps`);
      }
    }
    
    // Generate CSV
    console.log('\n📄 Generating CSV...\n');
    const csv = vision.generateCSVFromVision(steps);
    const outputPath = path.join(__dirname, 'manual-test-results.csv');
    fs.writeFileSync(outputPath, csv);
    console.log(`✅ CSV saved to: ${outputPath}\n`);
    
    // Save JSON
    const jsonPath = path.join(__dirname, 'manual-test-results.json');
    fs.writeFileSync(jsonPath, JSON.stringify({
      analyzed_at: new Date().toISOString(),
      image: path.basename(imagePath),
      file_size_kb: fileSizeKB,
      analysis_time_seconds: parseFloat(elapsed),
      results: result,
      test_steps: steps
    }, null, 2));
    console.log(`✅ JSON saved to: ${jsonPath}\n`);
    
    console.log('━'.repeat(60));
    console.log('\n🎉 Analysis complete!\n');
    
  } catch (error) {
    console.log('\n❌ Error during analysis:');
    console.log(`   ${error.message}\n`);
    
    if (error.message.includes('credentials')) {
      console.log('💡 Fix: Configure AWS credentials');
      console.log('   Run: aws configure --profile default\n');
    } else if (error.message.includes('bedrock') || error.message.includes('model')) {
      console.log('💡 Fix: Verify AWS Bedrock access');
      console.log('   Model: Claude Opus 4');
      console.log('   Region: us-east-1\n');
    }
    
    console.log('Stack trace:');
    console.log(error.stack);
  }
}

// Get image path from command line
const imagePath = process.argv[2];

if (!imagePath) {
  console.log('\n🔮 Manual Screenshot Analyzer\n');
  console.log('Usage: node test-screenshot.js <path-to-image>');
  console.log('\nExamples:');
  console.log('  node test-screenshot.js screenshot.jpg');
  console.log('  node test-screenshot.js C:\\screenshots\\homepage.png');
  console.log('  node test-screenshot.js ./outputs/screenshot-1.jpg\n');
  process.exit(1);
}

analyzeScreenshot(imagePath);
