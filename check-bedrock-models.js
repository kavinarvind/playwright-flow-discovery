/**
 * Check which Claude models are available in Bedrock
 */

const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { fromIni } = require('@aws-sdk/credential-providers');

const modelIds = [
  'us.anthropic.claude-3-5-sonnet-20241022-v2:0',
  'anthropic.claude-3-5-sonnet-20241022-v2:0',
  'us.anthropic.claude-3-5-sonnet-20250220-v1:0',
  'anthropic.claude-3-5-sonnet-20250220-v1:0',
  'anthropic.claude-3-5-sonnet-20240620-v1:0',
  'us.anthropic.claude-3-5-sonnet-20240620-v1:0',
  'anthropic.claude-3-sonnet-20240229-v1:0'
];

async function checkModels() {
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: fromIni({ profile: process.env.AWS_PROFILE || 'default' })
  });

  console.log('🔍 Checking available Claude models in Bedrock...\n');
  console.log('Region:', process.env.AWS_REGION || 'us-east-1');
  console.log('Profile:', process.env.AWS_PROFILE || 'default\n');

  for (const modelId of modelIds) {
    try {
      const payload = {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Hi' }]
      };

      const command = new InvokeModelCommand({
        modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(payload)
      });

      await client.send(command);
      console.log(`✅ ${modelId}`);
    } catch (error) {
      if (error.message.includes('end of its life')) {
        console.log(`❌ ${modelId} - DEPRECATED (end of life)`);
      } else if (error.message.includes('not found') || error.message.includes('does not exist')) {
        console.log(`⚠️  ${modelId} - NOT AVAILABLE`);
      } else if (error.message.includes('credentials') || error.message.includes('Access Denied')) {
        console.log(`🔒 ${modelId} - ACCESS DENIED (check credentials/permissions)`);
      } else {
        console.log(`❓ ${modelId} - ${error.message.substring(0, 60)}`);
      }
    }
  }
}

checkModels().catch(console.error);
