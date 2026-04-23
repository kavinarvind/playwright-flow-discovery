import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import FlowInput from './components/FlowInput'
import ProgressView from './components/ProgressView'
import ResultsView from './components/ResultsView'

function App() {
  const [currentView, setCurrentView] = useState('input') // 'input', 'progress', 'results'
  const [sessionId, setSessionId] = useState(null)
  const [flowText, setFlowText] = useState(`https://www.starbucks.com/account/signin
rkavinarvind@gmail.com
Starbucks#1
signout`)
  
  // Progress state
  const [progress, setProgress] = useState(0)
  const [progressText, setProgressText] = useState('')
  const [logs, setLogs] = useState([])
  const [screenshot, setScreenshot] = useState(null)
  
  // Results state
  const [analysisResults, setAnalysisResults] = useState(null)
  
  // AI Progress state
  const [aiProgress, setAiProgress] = useState([])
  const [aiScreenshot, setAiScreenshot] = useState(null)
  
  const socketRef = useRef(null)
  const sessionIdRef = useRef(null)

  useEffect(() => {
    // Connect to Socket.IO server via Vite proxy (same origin)
    const socket = io({ 
      path: '/socket.io',
      transports: ['websocket', 'polling']
    })
    socketRef.current = socket

    socket.on('connect', () => {
      console.log('✅ Socket.IO Connected:', socket.id)
    })
    
    socket.on('connect_error', (error) => {
      console.error('❌ Socket.IO Connection Error:', error)
    })

    socket.on('disconnect', () => {
      console.log('⚠️ Socket.IO Disconnected')
    })

    socket.on('log', (data) => {
      // Use ref to get current sessionId without recreating handlers
      if (data.sessionId === sessionIdRef.current) {
        setLogs(prev => [...prev, {
          type: data.type,
          message: data.message,
          timestamp: new Date().toLocaleTimeString()
        }])
      }
    })

    socket.on('progress', (data) => {
      if (data.sessionId === sessionIdRef.current) {
        const percent = Math.round((data.current / data.total) * 100)
        setProgress(percent)
        setProgressText(`${data.current}/${data.total}: ${data.step}`)
      }
    })

    socket.on('screenshot', (data) => {
      if (data.sessionId === sessionIdRef.current) {
        setScreenshot('data:image/jpeg;base64,' + data.image)
      }
    })

    socket.on('complete', async (data) => {
      if (data.sessionId === sessionIdRef.current) {
        setProgress(100)
        setProgressText('Complete! Analyzing HAR file...')
        setScreenshot(null)

        try {
          const response = await fetch(`/api/analyze-har/${data.sessionId}`)
          const analysisData = await response.json()

          if (analysisData.success) {
            setAnalysisResults({
              ...analysisData.analysis,
              sessionId: data.sessionId
            })
            setCurrentView('results')
          } else {
            setLogs(prev => [...prev, {
              type: 'error',
              message: 'HAR analysis failed: ' + (analysisData.error || 'Unknown error'),
              timestamp: new Date().toLocaleTimeString()
            }])
          }
        } catch (error) {
          setLogs(prev => [...prev, {
            type: 'error',
            message: 'Analysis error: ' + error.message,
            timestamp: new Date().toLocaleTimeString()
          }])
        }
      }
    })

    socket.on('error', (data) => {
      if (data.sessionId === sessionIdRef.current) {
        setLogs(prev => [...prev, {
          type: 'error',
          message: 'Recording failed: ' + data.error,
          timestamp: new Date().toLocaleTimeString()
        }])
      }
    })

    socket.on('aiProgress', (data) => {
      console.log('🤖 AI Progress:', data)
      setAiProgress(prev => [...prev, {
        message: data.message,
        timestamp: new Date().toLocaleTimeString(),
        error: data.error || false,
        complete: data.complete || false
      }])
    })

    socket.on('aiScreenshot', (data) => {
      console.log('📸 AI Screenshot received')
      setAiScreenshot('data:image/png;base64,' + data.screenshot)
    })

    return () => {
      socket.disconnect()
    }
  }, []) // Only connect once on mount

  const startRecording = async (headless, waitTime = 1000) => {
    if (!flowText.trim()) {
      alert('Please enter a flow')
      return
    }

    const newSessionId = Date.now().toString()
    setSessionId(newSessionId)
    sessionIdRef.current = newSessionId // Update ref immediately
    setCurrentView('progress')
    setLogs([])
    setProgress(0)
    setProgressText('Starting...')
    setScreenshot(null)

    try {
      const response = await fetch('/api/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          sessionId: newSessionId, 
          flow: flowText,
          headless,
          waitTime
        })
      })

      const result = await response.json()
      if (!result.success) {
        throw new Error(result.error || 'Recording failed')
      }
    } catch (error) {
      setLogs(prev => [...prev, {
        type: 'error',
        message: error.message,
        timestamp: new Date().toLocaleTimeString()
      }])
      setCurrentView('input')
    }
  }

  const showDemoResults = () => {
    const demoAnalysis = {
      sessionId: 'demo-session',
      totalEntries: 50,
      businessEntries: 5,
      variableCount: 7,
      variablesJson: {
        sessionId: 'abc123xyz789',
        authToken: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
        csrfToken: 'def456',
        cartId: '987654321',
        userId: 'user_42',
        requestId: 'req_9876543210',
        timestamp: '1712419200000'
      },
      correlations: [
        { variable: 'sessionId', sourceRequestName: 'auth', sourceRequestMethod: 'POST', regex: 'session=([^&]+)' },
        { variable: 'authToken', sourceRequestName: 'login', sourceRequestMethod: 'POST', regex: 'token":"([^"]+)' },
        { variable: 'csrfToken', sourceRequestName: 'init', sourceRequestMethod: 'GET', regex: 'csrf=([^&]+)' },
        { variable: 'cartId', sourceRequestName: 'cart/create', sourceRequestMethod: 'POST', regex: 'cartId":"([^"]+)' },
        { variable: 'userId', sourceRequestName: 'login', sourceRequestMethod: 'POST', regex: 'userId":"([^"]+)' },
        { variable: 'requestId', sourceRequestName: 'session', sourceRequestMethod: 'GET', regex: 'requestId":"([^"]+)' },
        { variable: 'timestamp', sourceRequestName: 'time', sourceRequestMethod: 'GET', regex: 'timestamp":([0-9]+)' }
      ],
      rewrittenRequests: [
        {
          method: 'POST',
          name: 'login',
          originalUrl: 'https://example.com/api/login?session=abc123xyz789',
          rewrittenUrl: 'https://example.com/api/login?session=${sessionId}',
          variables: { sessionId: 'abc123xyz789' }
        },
        {
          method: 'GET',
          name: 'user/profile',
          originalUrl: 'https://example.com/api/user/profile?token=Bearer%20eyJhbGci',
          rewrittenUrl: 'https://example.com/api/user/profile?token=${authToken}',
          variables: { authToken: 'Bearer eyJhbGci...' }
        },
        {
          method: 'POST',
          name: 'checkout',
          originalUrl: 'https://example.com/api/checkout?csrf=def456&cart=987654321',
          rewrittenUrl: 'https://example.com/api/checkout?csrf=${csrfToken}&cart=${cartId}',
          variables: { csrfToken: 'def456', cartId: '987654321' }
        }
      ]
    }

    setAnalysisResults(demoAnalysis)
    setCurrentView('results')
    alert('🎬 Demo Results Loaded!\n\nThis shows all HAR correlation features:\n• 7 Variables Detected\n• Modified URLs with ${variables}\n• Download buttons for HAR/JMeter/Rules\n• Before/After request comparison\n\nRun a real recording to see your own results!')
  }

  const resetToInput = () => {
    setCurrentView('input')
    setSessionId(null)
    sessionIdRef.current = null
    setAnalysisResults(null)
    setLogs([])
    setProgress(0)
    setScreenshot(null)
    setAiProgress([])  // Clear AI progress
    setAiScreenshot(null)  // Clear AI screenshot
  }

  return (
    <div className="app-container">
      <div className="container">
        <div className="glass-card">
          <header>
            <h1>🎬 Playwright HAR Recorder</h1>
            <div className="header-decoration"></div>
            <p className="subtitle">Modern browser automation with live monitoring & HAR correlation analysis</p>
          </header>

          {currentView === 'input' && (
            <FlowInput
              flowText={flowText}
              setFlowText={setFlowText}
              onStartRecording={startRecording}
              onShowDemo={showDemoResults}
              aiProgress={aiProgress}
              aiScreenshot={aiScreenshot}
              onClearAiProgress={() => {
                setAiProgress([])
                setAiScreenshot(null)
              }}
            />
          )}

          {currentView === 'progress' && (
            <ProgressView
              progress={progress}
              progressText={progressText}
              logs={logs}
              screenshot={screenshot}
            />
          )}

          {currentView === 'results' && analysisResults && (
            <ResultsView
              analysis={analysisResults}
              onReset={resetToInput}
            />
          )}
        </div>
      </div>
    </div>
  )
}

export default App
