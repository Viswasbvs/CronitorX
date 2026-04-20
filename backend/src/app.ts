import dotenv from 'dotenv';
dotenv.config();
import express, { Request, Response } from 'express';
import http from 'http';
import cors from 'cors';
import WebSocket from 'ws';
import connectDB from './config/db';
import { requestId } from './middleware/requestId';
import { httpLogger } from './middleware/httpLogger';
import authRoutes from './routes/authRoutes';
import monitorRoutes from './routes/monitorRoutes';
import userRoutes from './routes/userRoutes';
import rerunRoutes from './routes/rerunRoutes';
import internalRoutes from './routes/internalRoutes';
import apiKeyRoutes from './routes/apiKeyRoutes';

connectDB();

const app = express();
const server = http.createServer(app);

// Middleware
app.use(cors());
app.use(express.json());
app.use(requestId);
app.use(httpLogger);

// Routes
app.get('/', (req: Request, res: Response) => {
  res.send('-👋 Hello from API + WebSocket Servess');
});

app.use('/api/auth', authRoutes);
app.use('/api/monitors', monitorRoutes);
app.use('/api/users', userRoutes);
app.use('/api/rerun', rerunRoutes);
app.use('/api/internal', internalRoutes);
app.use('/api/apikeys', apiKeyRoutes);

// WebSocket Setup
let wsClients: WebSocket[] = [];

const wss = new WebSocket.Server({ server });

wss.on('connection', (ws: WebSocket) => {
  console.log('🔌 WebSocket client connected');
  wsClients.push(ws);

  ws.on('close', () => {
    wsClients = wsClients.filter((client) => client !== ws);
    console.log('❌ WebSocket client disconnected');
  });
});

interface StatusUpdate {
  jobId: string;
  lastPingStatus: string;
  lastPingTime: string;
}

const broadcastStatusUpdate = (update: StatusUpdate): void => {
  const message = JSON.stringify(update);
  console.log('Websocket Message');
  wsClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
};

// Make broadcast usable anywhere
(global as any).broadcastStatusUpdate = broadcastStatusUpdate;

// Start Server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 API + WebSocket server running on port ${PORT}`);
});
