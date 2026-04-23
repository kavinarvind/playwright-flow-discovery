export default function ResultsView({ analysis, onReset }) {
  const highlightVariables = (text) => {
    if (!text) return text
    const parts = text.split(/(\$\{[^}]+\})/)
    return parts.map((part, i) => {
      if (part.startsWith('${') && part.endsWith('}')) {
        return <span key={i} className="var-highlight">{part}</span>
      }
      return part
    })
  }

  const modifiedRequests = (analysis.rewrittenRequests || []).filter(
    r => r.variables && Object.keys(r.variables).length > 0
  )

  return (
    <div className="content-section">
      <h3 className="section-title">✅ Analysis Results</h3>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Requests</div>
          <div className="stat-value">{analysis.totalEntries || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Variables Detected</div>
          <div className="stat-value">{Object.keys(analysis.variablesJson || {}).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Correlations Found</div>
          <div className="stat-value">{(analysis.correlations || []).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Modified Requests</div>
          <div className="stat-value">{modifiedRequests.length}</div>
        </div>
      </div>

      <div className="download-group">
        <a
          href={`/api/download/har/${analysis.sessionId}`}
          className="download-btn view-btn"
          download
        >
          📥 Download Modified HAR
        </a>
        <a
          href={`/api/download/jmx/${analysis.sessionId}`}
          className="download-btn view-btn"
          download
        >
          🔧 Convert to JMeter .jmx
        </a>
        <a
          href={`/api/download/rules/${analysis.sessionId}`}
          className="download-btn view-btn"
          download
        >
          📄 Export Correlation Rules
        </a>
        <a
          href={`/api/download/trace/${analysis.sessionId}`}
          className="download-btn"
          download
        >
          📥 Download Trace
        </a>
      </div>

      <div style={{ marginTop: '30px' }}>
        <h4 style={{ color: 'white', marginBottom: '15px' }}>📊 Detected Variables</h4>
        <div className="variable-display">
          {Object.keys(analysis.variablesJson || {}).length === 0 ? (
            <p style={{ color: 'rgba(255,255,255,0.5)', padding: '20px', textAlign: 'center' }}>
              No variables detected
            </p>
          ) : (
            Object.entries(analysis.variablesJson).map(([key, value]) => (
              <div key={key} className="variable-item">
                <div className="variable-key">${'{' + key + '}'}</div>
                <div className="variable-value">{value}</div>
              </div>
            ))
          )}
        </div>
      </div>

      <div style={{ marginTop: '30px' }}>
        <h4 style={{ color: 'white', marginBottom: '15px' }}>🔄 Modified Requests (Before → After)</h4>
        <div className="request-display">
          {modifiedRequests.length === 0 ? (
            <p style={{ color: 'rgba(255,255,255,0.5)', padding: '20px', textAlign: 'center' }}>
              No requests were modified
            </p>
          ) : (
            modifiedRequests.map((req, idx) => (
              <div key={idx} className="request-viewer">
                <div style={{ color: 'white', fontWeight: '600', marginBottom: '10px' }}>
                  {req.method} {req.name}
                </div>
                <div className="url-comparison">
                  <div className="url-box">
                    <div className="url-label">Original URL</div>
                    <div className="url-value">{req.originalUrl}</div>
                  </div>
                  <div className="url-box">
                    <div className="url-label">Modified URL</div>
                    <div className="url-value">{highlightVariables(req.rewrittenUrl)}</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="example-box">
        <h4>💡 What are Correlations?</h4>
        <pre>{`• Detects dynamic parameters in requests (session IDs, tokens, etc.)
• Finds where these values first appeared in responses
• Creates variable mappings for automated test generation
• Generates regex patterns for value extraction
• Perfect for converting HAR recordings to JMeter/K6 scripts`}</pre>
      </div>

      <div className="button-group" style={{ marginTop: '30px' }}>
        <button className="primary-btn" onClick={onReset}>
          <span>🔄 New Recording</span>
        </button>
      </div>
    </div>
  )
}
