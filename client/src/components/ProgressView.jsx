export default function ProgressView({ progress, progressText, logs, screenshot }) {
  return (
    <div className="content-section">
      <h3 className="section-title">📊 Live Progress</h3>
      
      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${progress}%` }}
        >
          {progress}%
        </div>
      </div>
      <div className="progress-text">{progressText}</div>

      {screenshot && (
        <div className="browser-preview">
          <h4>🌐 Real-time Browser Feed</h4>
          <img src={screenshot} alt="Browser screenshot" />
        </div>
      )}

      <h3 className="section-title">📝 Execution Log</h3>
      <div className="log-container">
        {logs.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)', padding: '20px' }}>
            Waiting for logs...
          </div>
        ) : (
          logs.map((log, index) => (
            <div key={index} className={`log-entry ${log.type}`}>
              [{log.timestamp}] {log.message}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
