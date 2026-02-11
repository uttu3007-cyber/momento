const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Get allowed origins from environment
const FRONTEND_URL = process.env.ALLOWED_ORIGINS || 'https://relaxed-cat-fd1c4a.netlify.app';
console.log('🌍 Allowed origins:', FRONTEND_URL);

// Socket.io Configuration
const io = socketIo(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ["GET", "POST"],
    credentials: true
  },
  transports: ['websocket', 'polling']
});

// CORS middleware
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Momento Chat Backend',
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    frontend: FRONTEND_URL
  });
});

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    app: 'Momento',
    tagline: 'Real-Time Chat App',
    createdBy: 'Utkarsh J',
    version: '1.0.0',
    status: 'running',
    frontend: FRONTEND_URL
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    app: 'Momento',
    tagline: 'Real-Time Chat App',
    createdBy: 'Utkarsh J',
    status: 'running',
    endpoints: {
      health: '/health',
      api: '/api'
    }
  });
});

// MongoDB Connection (Optional - will work without it)
let isMongoConnected = false;
const MONGODB_URI = process.env.MONGODB_URI;

if (MONGODB_URI) {
  mongoose.connect(MONGODB_URI)
    .then(() => {
      console.log('✅ MongoDB Connected Successfully!');
      isMongoConnected = true;
    })
    .catch(err => {
      console.error('❌ MongoDB connection error:', err.message);
      console.log('⚠️ Running in memory-only mode');
      isMongoConnected = false;
    });
} else {
  console.log('⚠️ No MongoDB URI provided - running in memory-only mode');
}

// Message Schema (only if MongoDB is connected)
let Message;
if (isMongoConnected) {
  const messageSchema = new mongoose.Schema({
    username: { type: String, required: true },
    message: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    room: { type: String, required: true }
  });
  Message = mongoose.model('Message', messageSchema);
}

// In-memory storage
const memoryMessages = new Map();
const activeUsers = new Map();

io.on('connection', (socket) => {
  console.log('🔌 New user connected:', socket.id);

  socket.emit('connected', { 
    message: 'Welcome to Momento Chat!',
    socketId: socket.id,
    timestamp: new Date()
  });

  socket.on('join_room', async (data) => {
    try {
      const { username, room } = data;
      
      if (!username || !room) {
        socket.emit('error', { message: 'Username and room are required' });
        return;
      }
      
      console.log(`👤 ${username} joining ${room}`);
      
      activeUsers.set(socket.id, { 
        username, 
        room, 
        joinedAt: new Date() 
      });
      
      socket.join(room);
      
      // Load messages from memory
      let previousMessages = [];
      if (memoryMessages.has(room)) {
        previousMessages = memoryMessages.get(room).slice(-50);
      }
      
      // Try MongoDB if connected
      if (isMongoConnected && Message) {
        try {
          const dbMessages = await Message.find({ room })
            .sort({ timestamp: -1 })
            .limit(50)
            .lean();
          previousMessages = dbMessages.reverse();
        } catch (err) {
          console.error('MongoDB query error:', err.message);
        }
      }
      
      socket.emit('previous_messages', previousMessages);
      
      socket.to(room).emit('user_joined', {
        username: 'System',
        message: `${username} joined the chat`,
        timestamp: new Date(),
        isSystem: true
      });
      
      updateActiveUsers(room);
      console.log(`✅ ${username} joined ${room}`);
      
    } catch (error) {
      console.error('Error in join_room:', error);
      socket.emit('error', { message: 'Failed to join room' });
    }
  });

  socket.on('send_message', async (data) => {
    try {
      const { username, message, room } = data;
      
      if (!username || !message || !room) return;
      
      console.log(`💬 ${username} in ${room}: ${message}`);
      
      const messageData = {
        username,
        message: message.trim(),
        room,
        timestamp: new Date(),
        _id: Date.now().toString() + Math.random().toString(36).substr(2, 5)
      };
      
      // Save to memory
      if (!memoryMessages.has(room)) {
        memoryMessages.set(room, []);
      }
      memoryMessages.get(room).push(messageData);
      
      // Keep only last 100 messages
      if (memoryMessages.get(room).length > 100) {
        memoryMessages.set(room, memoryMessages.get(room).slice(-100));
      }
      
      // Try MongoDB if connected
      if (isMongoConnected && Message) {
        try {
          const newMessage = new Message(messageData);
          const saved = await newMessage.save();
          messageData._id = saved._id;
        } catch (err) {
          console.error('MongoDB save error:', err.message);
        }
      }
      
      // Send to everyone in room
      io.to(room).emit('receive_message', messageData);
      
    } catch (error) {
      console.error('Error in send_message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  socket.on('typing', (data) => {
    const { username, room, isTyping } = data;
    socket.to(room).emit('user_typing', { username, isTyping });
  });

  socket.on('disconnect', () => {
    const user = activeUsers.get(socket.id);
    if (user) {
      const { username, room } = user;
      activeUsers.delete(socket.id);
      
      socket.to(room).emit('user_left', {
        username: 'System',
        message: `${username} left the chat`,
        timestamp: new Date(),
        isSystem: true
      });
      
      updateActiveUsers(room);
      console.log(`👋 ${username} disconnected`);
    }
  });

  function updateActiveUsers(room) {
    const roomUsers = Array.from(activeUsers.values())
      .filter(u => u.room === room)
      .map(u => u.username);
    
    io.to(room).emit('active_users', {
      count: roomUsers.length,
      users: roomUsers
    });
  }
});

// FIXED: Graceful shutdown - NO CALLBACKS!
const gracefulShutdown = () => {
  console.log('\n🛑 SIGTERM received. Shutting down gracefully...');
  
  server.close(() => {
    console.log('✅ HTTP server closed');
    
    if (isMongoConnected && mongoose.connection) {
      mongoose.connection.close(false)
        .then(() => {
          console.log('✅ MongoDB connection closed');
          process.exit(0);
        })
        .catch((err) => {
          console.error('❌ Error closing MongoDB connection:', err);
          process.exit(1);
        });
    } else {
      process.exit(0);
    }
  });
};

// Handle shutdown signals
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log('🚀 Momento Chat Backend Started!');
  console.log('='.repeat(50));
  console.log(`📡 Port: ${PORT}`);
  console.log(`🌍 Frontend URL: ${FRONTEND_URL}`);
  console.log(`💾 MongoDB: ${isMongoConnected ? 'Connected ✅' : 'Memory Only ⚠️'}`);
  console.log(`⚡ Environment: ${process.env.NODE_ENV || 'production'}`);
  console.log('='.repeat(50));
});
