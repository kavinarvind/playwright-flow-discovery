# HAR Recorder - React Frontend

## Development Setup

### Start Backend Server (Terminal 1)
```bash
node server.js
```
Server runs on: http://localhost:3001

### Start React Frontend (Terminal 2)
```bash
cd client
npm run dev
```
Frontend runs on: http://localhost:5173

The React app will proxy API requests to the backend server.

## Production Build

### Build React App
```bash
cd client
npm run build
```
This creates `public-react/` folder with production files.

### Serve Production Build
Update server.js to serve from `public-react` instead of `public`.

## Features

- ✅ Beautiful pink/purple gradient UI (React)
- ✅ Real-time Socket.IO integration
- ✅ HAR correlation analysis
- ✅ JMeter export
- ✅ Correlation rules export
- ✅ Live browser screenshots
- ✅ Progress tracking
- 🚀 Ready for LangGraph AI agent integration

## Tech Stack

### Frontend
- React 18.3
- Vite 5.4
- Socket.IO Client 4.8

### Backend
- Node.js 20.x
- Express 5.2
- Socket.IO 4.8
- Playwright 1.60

## Next Steps for AI Integration

1. Add chat interface component
2. Integrate LangGraph for multi-agent workflows
3. Add natural language flow planning
4. Implement autonomous recording agents
