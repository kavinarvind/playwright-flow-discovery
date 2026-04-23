// Test HAR analyzer
const { HarAnalysisService } = require('./har-analyzer');
const fs = require('fs');

const analyzer = new HarAnalysisService();

// Read a HAR file
const harFile = 'outputs/session-1775425953481.har';
const harContent = fs.readFileSync(harFile, 'utf-8');
const harData = JSON.parse(harContent);

console.log('🔬 Testing HAR Analyzer...\n');

try {
  const analysis = analyzer.analyze(harData);
  
  console.log('✅ Analysis Results:');
  console.log('  Total Entries:', analysis.totalEntries);
  console.log('  Business Entries:', analysis.businessEntries);
  console.log('  Variables Found:', analysis.variableCount);
  console.log('  Static Files Filtered:', analysis.summary.staticFilesFiltered);
  console.log('  Hosts:', analysis.summary.hostsAnalyzed);
  
  console.log('\n📊 Correlations:');
  if (analysis.correlations.length > 0) {
    analysis.correlations.forEach((corr, i) => {
      console.log(`\n  ${i + 1}. Variable: \${${corr.variable}}`);
      console.log(`     Value: ${corr.valuePreview}`);
      console.log(`     Source: #${corr.sourceRequestIndex} ${corr.sourceRequestMethod} ${corr.sourceRequestName}`);
      console.log(`     Type: ${corr.extractionType}`);
      console.log(`     Regex: ${corr.regexPreview}`);
    });
  } else {
    console.log('  No correlations found (all static values)');
  }
  
  console.log('\n✨ Test completed successfully!');
} catch (error) {
  console.error('❌ Error:', error.message);
  console.error(error.stack);
}
