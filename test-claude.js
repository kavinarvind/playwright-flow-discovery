/**
 * Test AWS Bedrock Claude integration
 */

const { callClaude } = require('./llm-fallback');

async function testClaude() {
  console.log('🧪 Testing AWS Bedrock Claude 3.5 Sonnet...\n');
  
  console.log('Test 1: Simple question');
  try {
    const response1 = await callClaude('What is 2+2? Reply with only the number.');
    console.log('✓ Response:', response1);
  } catch (error) {
    console.error('✗ Failed:', error.message);
  }
  
  console.log('\nTest 2: Element selection simulation');
  const elements = [
    { index: 0, text: 'Home', tag: 'A' },
    { index: 1, text: 'About', tag: 'A' },
    { index: 2, text: 'Signout', tag: 'A' },
    { index: 3, text: 'Contact', tag: 'A' },
  ];
  
  const prompt = `Find the logout/signout element:
${elements.map(e => `${e.index}. <${e.tag}> "${e.text}"`).join('\n')}

Respond with only the index number:`;
  
  try {
    const response2 = await callClaude(prompt, 10);
    console.log('✓ Claude selected index:', response2);
    console.log('  Element:', elements[parseInt(response2)]);
  } catch (error) {
    console.error('✗ Failed:', error.message);
  }
  
  console.log('\n✅ Tests complete!');
}

testClaude().catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});
