/**
 * Quick test to verify Vision-Enhanced Discovery works
 */

const { VisionEnhancedDiscovery } = require('./vision-discovery');

async function testVision() {
  console.log('🧪 Testing Vision-Enhanced Discovery...\n');
  
  try {
    // 1. Initialize
    console.log('1️⃣ Initializing VisionEnhancedDiscovery...');
    const vision = new VisionEnhancedDiscovery();
    console.log('   ✅ Instance created');
    
    // 2. Test with a dummy base64 image (1x1 transparent PNG)
    console.log('\n2️⃣ Testing Bedrock API call with dummy image...');
    const dummyImage = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    
    console.log('   📡 Calling Claude Vision API...');
    const startTime = Date.now();
    
    const result = await vision.analyzePageWithVision(
      dummyImage,
      'https://example.com',
      'Test Page'
    );
    
    const elapsed = Date.now() - startTime;
    console.log(`   ✅ API call successful! (${elapsed}ms)`);
    console.log('\n3️⃣ Response from Claude Vision:');
    console.log('   - Elements found:', result?.elements?.length || 0);
    console.log('   - Scenarios found:', result?.scenarios?.length || 0);
    console.log('   - Page type:', result?.page_type || 'unknown');
    
    if (result?.elements?.length > 0) {
      console.log('\n   Sample element:', JSON.stringify(result.elements[0], null, 2));
    }
    
    console.log('\n✅ Vision module is working correctly! Ready for use.');
    
  } catch (error) {
    console.log('\n❌ Error testing vision module:');
    console.log('   Error:', error.message);
    
    if (error.message.includes('credentials')) {
      console.log('\n💡 Suggestion: Configure AWS credentials with Bedrock access');
      console.log('   Run: aws configure --profile default');
    } else if (error.message.includes('bedrock')) {
      console.log('\n💡 Suggestion: Verify AWS Bedrock access and Claude 3.5 Sonnet model availability');
      console.log('   Region:', process.env.AWS_REGION || 'us-east-1');
    } else if (error.message.includes('throttling') || error.message.includes('rate')) {
      console.log('\n💡 Suggestion: Bedrock rate limit reached. Wait a moment and try again.');
    }
    
    console.log('\n   Stack trace:');
    console.log(error.stack);
  }
}

testVision();
