/**
 * Test Bedrock connection and model access
 */
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

const AWS_PROFILE = 'nft';
const AWS_REGION = 'us-east-1';

// Test different model ID formats
const TEST_MODELS = [
  'us.anthropic.claude-3-5-sonnet-20241022-v2:0',
  'anthropic.claude-3-5-sonnet-20241022-v2:0',
  'arn:aws:bedrock:us-east-1:940881760319:inference-profile/us.anthropic.claude-3-5-sonnet-20241022-v2:0',
  'us.anthropic.claude-3-sonnet-20240229-v1:0',
  'anthropic.claude-3-sonnet-20240229-v1:0'
];

async function testModel(modelId) {
  console.log(`\n🧪 Testing model: ${modelId}`);
  console.log('='.repeat(80));
  
  try {
    const client = new BedrockRuntimeClient({
      region: AWS_REGION,
      credentials: fromIni({ profile: AWS_PROFILE })
    });

    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 100,
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: 'Say "Hello" in one word.' }]
        }
      ]
    };

    const command = new InvokeModelCommand({
      modelId: modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload)
    });

    console.log('📤 Sending request...');
    const response = await client.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    
    console.log('✅ SUCCESS!');
    console.log('Response:', responseBody.content[0].text);
    return true;
    
  } catch (error) {
    console.log('❌ FAILED');
    console.log('Error:', error.message);
    console.log('Error Code:', error.name);
    if (error.$metadata) {
      console.log('HTTP Status:', error.$metadata.httpStatusCode);
    }
    return false;
  }
}

async function main() {
  console.log('\n🔍 AWS Bedrock Model ID Test');
  console.log(`Profile: ${AWS_PROFILE}`);
  console.log(`Region: ${AWS_REGION}\n`);
  
  for (const modelId of TEST_MODELS) {
    await testModel(modelId);
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('✅ Test complete!');
}

main().catch(console.error);
