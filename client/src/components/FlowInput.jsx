import { useState, useEffect } from 'react'

export default function FlowInput({ flowText, setFlowText, onStartRecording, onShowDemo, aiProgress = [], aiScreenshot = null, onClearAiProgress }) {
  const [headless, setHeadless] = useState(true) // Default to headless
  const [waitTime, setWaitTime] = useState(1000) // Default 1 second
  const [isRecording, setIsRecording] = useState(false)
  
  // AI Flow Generation
  const [aiUrl, setAiUrl] = useState('https://www.starbucks.com/account/signin')
  const [aiEmail, setAiEmail] = useState('')
  const [aiPassword, setAiPassword] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [aiMessage, setAiMessage] = useState('')
  
  // Auto-scroll AI progress to bottom
  useEffect(() => {
    if (aiProgress.length > 0) {
      const progressPanel = document.getElementById('ai-progress-panel')
      if (progressPanel) {
        progressPanel.scrollTop = progressPanel.scrollHeight
      }
    }
  }, [aiProgress])

  const handleStartRecording = async () => {
    setIsRecording(true)
    await onStartRecording(headless, waitTime)
    setIsRecording(false)
  }

  const handleClear = () => {
    if (confirm('Clear the current flow input?')) {
      setFlowText('')
    }
  }
  
  const handleGenerateWithAI = async () => {
    if (!aiUrl || !aiEmail || !aiPassword) {
      alert('Please fill in URL, email, and password for AI generation')
      return
    }
    
    setIsGenerating(true)
    setAiMessage('🚀 Starting AI flow generation...')
    onClearAiProgress() // Clear previous progress
    
    try {
      const response = await fetch('/api/generate-flow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          url: aiUrl, 
          email: aiEmail, 
          password: aiPassword 
        })
      })
      
      const data = await response.json()
      
      if (data.success) {
        setFlowText(data.flow)
        setAiMessage('✅ Flow generated successfully! Ready to record.')
      } else {
        setAiMessage(`❌ ${data.error || 'Failed to generate flow'}`)
      }
    } catch (error) {
      setAiMessage(`❌ Error: ${error.message}`)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="content-section">
      <h3 className="section-title">📝 Flow Input</h3>
      
      {/* AI Flow Generation Section */}
      <div className="ai-generation-section" style={{
        background: 'linear-gradient(135deg, rgba(138, 43, 226, 0.15), rgba(218, 112, 214, 0.15))',
        border: '2px solid rgba(138, 43, 226, 0.3)',
        borderRadius: '12px',
        padding: '1.2rem',
        marginBottom: '1.5rem'
      }}>
        <h4 style={{ 
          margin: '0 0 1rem 0', 
          color: '#e0b3ff', 
          fontSize: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          🤖 Generate Flow with AI (Claude Vision)
        </h4>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '0.3rem', color: 'rgba(255, 255, 255, 0.9)', fontSize: '0.9rem' }}>
              🌐 Website URL:
            </label>
            <input
              type="url"
              value={aiUrl}
              onChange={(e) => setAiUrl(e.target.value)}
              placeholder="https://example.com/login"
              disabled={isGenerating}
              style={{
                width: '100%',
                padding: '0.6rem',
                borderRadius: '8px',
                border: '2px solid rgba(255, 255, 255, 0.2)',
                background: 'rgba(0, 0, 0, 0.3)',
                color: 'white',
                fontSize: '0.95rem'
              }}
            />
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.3rem', color: 'rgba(255, 255, 255, 0.9)', fontSize: '0.9rem' }}>
                📧 Email/Username:
              </label>
              <input
                type="email"
                value={aiEmail}
                onChange={(e) => setAiEmail(e.target.value)}
                placeholder="user@example.com"
                disabled={isGenerating}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  borderRadius: '8px',
                  border: '2px solid rgba(255, 255, 255, 0.2)',
                  background: 'rgba(0, 0, 0, 0.3)',
                  color: 'white',
                  fontSize: '0.95rem'
                }}
              />
            </div>
            
            <div>
              <label style={{ display: 'block', marginBottom: '0.3rem', color: 'rgba(255, 255, 255, 0.9)', fontSize: '0.9rem' }}>
                🔒 Password:
              </label>
              <input
                type="password"
                value={aiPassword}
                onChange={(e) => setAiPassword(e.target.value)}
                placeholder="Your password"
                disabled={isGenerating}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  borderRadius: '8px',
                  border: '2px solid rgba(255, 255, 255, 0.2)',
                  background: 'rgba(0, 0, 0, 0.3)',
                  color: 'white',
                  fontSize: '0.95rem'
                }}
              />
            </div>
          </div>
          
          <button
            onClick={handleGenerateWithAI}
            disabled={isGenerating || !aiUrl || !aiEmail || !aiPassword}
            style={{
              padding: '0.8rem 1.5rem',
              borderRadius: '10px',
              border: 'none',
              background: isGenerating 
                ? 'linear-gradient(135deg, rgba(138, 43, 226, 0.5), rgba(218, 112, 214, 0.5))'
                : 'linear-gradient(135deg, #8a2be2, #da70d6)',
              color: 'white',
              fontSize: '1rem',
              fontWeight: '600',
              cursor: isGenerating ? 'not-allowed' : 'pointer',
              transition: 'all 0.3s ease',
              opacity: (!aiUrl || !aiEmail || !aiPassword) ? 0.5 : 1
            }}
          >
            {isGenerating ? '🔄 Analyzing with AI...' : '✨ Generate Flow with AI'}
          </button>
          
          {aiMessage && (
            <div style={{
              padding: '0.8rem',
              borderRadius: '8px',
              background: aiMessage.startsWith('✅') 
                ? 'rgba(0, 255, 127, 0.15)' 
                : aiMessage.startsWith('❌')
                ? 'rgba(255, 69, 58, 0.15)'
                : 'rgba(138, 43, 226, 0.15)',
              border: `2px solid ${
                aiMessage.startsWith('✅') 
                  ? 'rgba(0, 255, 127, 0.3)' 
                  : aiMessage.startsWith('❌')
                  ? 'rgba(255, 69, 58, 0.3)'
                  : 'rgba(138, 43, 226, 0.3)'
              }`,
              color: 'white',
              fontSize: '0.9rem'
            }}>
              {aiMessage}
            </div>
          )}
          
          {/* AI Screenshot Preview - Show what Claude is analyzing */}
          {aiScreenshot && (
            <div style={{
              marginTop: '1rem',
              padding: '1rem',
              borderRadius: '8px',
              background: 'rgba(0, 0, 0, 0.4)',
              border: '2px solid rgba(138, 43, 226, 0.4)'
            }}>
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: '0.8rem'
              }}>
                <strong style={{ color: '#e0b3ff' }}>👁️ Page Being Analyzed by Claude:</strong>
              </div>
              <img 
                src={aiScreenshot} 
                alt="AI Analysis Screenshot"
                style={{
                  width: '100%',
                  borderRadius: '6px',
                  border: '2px solid rgba(138, 43, 226, 0.3)',
                  boxShadow: '0 4px 12px rgba(138, 43, 226, 0.3)'
                }}
              />
            </div>
          )}
          
          {/* Real-time AI Progress Panel */}
          {aiProgress.length > 0 && (
            <div
              id="ai-progress-panel"
              style={{
                marginTop: '1rem',
                padding: '1rem',
                borderRadius: '8px',
                background: 'rgba(0, 0, 0, 0.4)',
                border: '2px solid rgba(138, 43, 226, 0.4)',
                maxHeight: '200px',
                overflowY: 'auto',
                fontSize: '0.85rem'
              }}
            >
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginBottom: '0.5rem'
              }}>
                <strong style={{ color: '#e0b3ff' }}>🤖 AI Activity Log:</strong>
                <button
                  onClick={onClearAiProgress}
                  style={{
                    padding: '0.2rem 0.5rem',
                    fontSize: '0.75rem',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: '4px',
                    color: 'white',
                    cursor: 'pointer'
                  }}
                >
                  Clear
                </button>
              </div>
              {aiProgress.map((item, idx) => (
                <div 
                  key={idx}
                  style={{ 
                    padding: '0.4rem 0.6rem',
                    marginBottom: '0.3rem',
                    borderRadius: '4px',
                    background: item.error 
                      ? 'rgba(255, 69, 58, 0.2)' 
                      : item.complete
                      ? 'rgba(0, 255, 127, 0.2)'
                      : 'rgba(138, 43, 226, 0.15)',
                    border: `1px solid ${
                      item.error 
                        ? 'rgba(255, 69, 58, 0.4)' 
                        : item.complete
                        ? 'rgba(0, 255, 127, 0.4)'
                        : 'rgba(138, 43, 226, 0.3)'
                    }`,
                    color: 'white'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{item.message}</span>
                    <span style={{ 
                      fontSize: '0.7rem', 
                      color: 'rgba(255, 255, 255, 0.6)',
                      marginLeft: '0.5rem'
                    }}>
                      {item.timestamp}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      <textarea
        value={flowText}
        onChange={(e) => setFlowText(e.target.value)}
        placeholder="Enter your automation flow here... or generate it with AI above!"
      />

      <div className="config-options" style={{ marginTop: '1rem', marginBottom: '1rem' }}>
        <div style={{ marginBottom: '0.8rem' }}>
          <label style={{ display: 'block', marginBottom: '0.3rem', color: 'rgba(255, 255, 255, 0.9)', fontSize: '0.9rem' }}>
            ⏱️ Wait Time Between Steps (ms):
          </label>
          <input
            type="number"
            min="0"
            max="10000"
            step="100"
            value={waitTime}
            onChange={(e) => setWaitTime(parseInt(e.target.value) || 0)}
            style={{
              width: '100%',
              padding: '0.6rem',
              borderRadius: '8px',
              border: '2px solid rgba(255, 255, 255, 0.2)',
              background: 'rgba(0, 0, 0, 0.3)',
              color: 'white',
              fontSize: '0.95rem'
            }}
          />
          <small style={{ color: 'rgba(255, 255, 255, 0.6)', fontSize: '0.8rem' }}>
            Time to wait between each action (0-10000ms, default: 1000ms)
          </small>
        </div>
      </div>

      <div className="checkbox-container">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={headless}
            onChange={(e) => setHeadless(e.target.checked)}
          />
          <span>🚀 Headless Mode (Run browser in background)</span>
        </label>
      </div>

      <div className="button-group">
        <button
          className={`primary-btn ${isRecording ? 'loading' : ''}`}
          onClick={handleStartRecording}
          disabled={isRecording}
        >
          <span>{isRecording ? '⏳ Recording in Progress...' : '▶️ Start Recording'}</span>
        </button>
        <button className="secondary-btn" onClick={onShowDemo}>
          <span>🎬 View Demo Results</span>
        </button>
        <button className="secondary-btn" onClick={handleClear}>
          <span>🗑️ Clear Flow</span>
        </button>
      </div>

      <div className="example-box">
        <h4>💡 Flow Syntax Examples:</h4>
        <pre>{`https://example.com          → Navigate to URL
user@email.com              → Fill email input
MyPassword123               → Fill password input
click all footer links      → Click all links in footer
signout                     → Find & click logout button`}</pre>
      </div>
    </div>
  )
}
