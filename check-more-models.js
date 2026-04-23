/**
 * Check more Claude models including Opus and Haiku
 */

const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

const modelIds = [
  // Claude 3.5 variants
  'anthropic.claude-3-5-sonnet-20241022-v1:0',
  'us.anthropic.claude-3-5-sonnet-20241022-v1:0',
  
  // Claude 3 Opus
  'anthropic.claude-3-opus-20240229-v1:0',
  'us.anthropic.claude-3-opus-20240229-v1:0',
  
  // Claude 3 Haiku
  'anthropic.claude-3-haiku-20240307-v1:0',
  'us.anthropic.claude-3-haiku-20240307-v1:0',
  
  // Confirmed working
  'anthropic.claude-3-sonnet-20240229-v1:0'
];

async function checkModels() {
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: fromIni({ profile: process.env.AWS_PROFILE || 'default' })
  });

  console.log('🔍 Checking additional Claude models...\n');

  for (const modelId of modelIds) {
    try {
      const payload = {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Test' }]
      };

      const command = new InvokeModelCommand({
        modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(payload)
      });

      await client.send(command);
      console.log(`✅ AVAILABLE: ${modelId}`);
    } catch (error) {
      if (error.message.includes('end of its life')) {
        console.log(`❌ DEPRECATED: ${modelId}`);
      } else if (error.message.includes('not found') || error.message.includes('does not exist') || error.message.includes('invalid')) {
        console.log(`⚠️  NOT FOUND: ${modelId}`);
      } else {
        console.log(`❓ ERROR: ${modelId} - ${error.message.substring(0, 50)}`);
      }
    }
  }
}

checkModels().catch(console.error);
