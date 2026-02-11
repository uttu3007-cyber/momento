const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Configuration
const FRONTEND_URL = process.env.ALLOWED_ORIGINS || 'https://relaxed-cat-fd1c4a.netlify.app';
const MONGODB_URI = process.env.MONGODB_URI;
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

console.log('🚀 Starting Momento Chat Backend...');
console.log('🌍 Frontend URL:', FRONTEND_URL);
console.log('⚡ Environment:', isProduction ? 'Production' : 'Development');

// Socket.io Configuration
const io = socketIo(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ['GET', 'POST'],
    credentials: true
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000
});

// CORS Middleware
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==================== MongoDB Connection ====================
let isMongoConnected = false;

async function connectToMongoDB() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    
    if (!MONGODB_URI) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 30000, // 30 seconds
      socketTimeoutMS: 45000, // 45 seconds
    });
    
    isMongoConnected = true;
    console.log('✅ MongoDB Connected Successfully!');
    console.log('📊 Database:', mongoose.connection.db?.databaseName || 'momento');
    
    // Connection event handlers
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err.message);
      isMongoConnected = false;
    });
    
    mongoose.connection.on('disconnected', () => {
      console.log('⚠️ MongoDB disconnected');
      isMongoConnected = false;
    });
    
    mongoose.connection.on('reconnected', () => {
      console.log('🔁 MongoDB reconnected');
      isMongoConnected = true;
    });
    
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error.message);
    console.log('💡 Tips:');
    console.log('1. Check your MONGODB_URI in .env file');
    console.log('2. Make sure your IP is whitelisted in MongoDB Atlas');
    console.log('3. Check your username/password');
    console.log('⚠️ Running in memory-only mode (messages won\'t persist)');
    isMongoConnected = false;
  }
}

// ==================== MongoDB Schemas ====================
const messageSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    trim: true
  },
  message: {
    type: String,
    required: true,
    trim: true
  },
  room: {
    type: String,
    required: true,
    default: 'general'
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true
});

// Create indexes for better performance
messageSchema.index({ room: 1, timestamp: -1 });
messageSchema.index({ timestamp: -1 });

const Message = mongoose.model('Message', messageSchema);

// ==================== API Routes ====================
app.get('/', (req, res) => {
  res.json({
    app: 'Momento',
    tagline: 'Real-Time Chat App',
    createdBy: 'Utkarsh J',
    version: '1.0.0',
    status: 'running',
    database: isMongoConnected ? 'MongoDB Connected ✅' : 'Memory Only ⚠️',
    frontend: FRONTEND_URL,
    endpoints: {
      health: '/health',
      api: '/api',
      stats: '/stats'
    }
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Momento Chat Backend',
    uptime: process.uptime(),
    mongodb: isMongoConnected ? 'connected' : 'disconnected',
    memory: {
      rss: `${(process.memoryUsage().rss / 1024 / 1024).toFixed(2)} MB`,
      heapTotal: `${(process.memoryUsage().heapTotal / 1024 / 1024).toFixed(2)} MB`,
      heapUsed: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`
    }
  });
});

app.get('/api', (req, res) => {
  res.json({
    name: 'Momento API',
    version: '1.0.0',
    description: 'Real-time chat API with MongoDB',
    documentation: 'Socket.io events only',
    status: 'active'
  });
});

app.get('/stats', async (req, res) => {
  try {
    let stats = {
      activeUsers: activeUsers.size,
      activeRooms: new Set(Array.from(activeUsers.values()).map(u => u.room)).size,
      mongodb: isMongoConnected ? 'connected' : 'disconnected'
    };
    
    if (isMongoConnected) {
      const totalMessages = await Message.countDocuments();
      const rooms = await Message.distinct('room');
      const users = await Message.distinct('username');
      
      stats.totalMessages = totalMessages;
      stats.totalRooms = rooms.length;
      stats.totalUsers = users.length;
      stats.recentMessages = await Message.countDocuments({
        timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      });
    }
    
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get stats', message: error.message });
  }
});

// ==================== Socket.io Handlers ====================
const activeUsers = new Map();
const memoryMessages = new Map(); // Fallback storage

io.on('connection', (socket) => {
  console.log(`🔌 New connection: ${socket.id}`);
  
  // Send welcome message
  socket.emit('connected', {
    message: 'Welcome to Momento Chat!',
    socketId: socket.id,
    timestamp: new Date(),
    mongodb: isMongoConnected
  });
  
  // Join room handler
  socket.on('join_room', async (data) => {
    try {
      const { username, room } = data;
      
      if (!username || !username.trim() || !room) {
        socket.emit('error', { message: 'Username and room are required' });
        return;
      }
      
      const cleanUsername = username.trim().substring(0, 30);
      const cleanRoom = room.trim().substring(0, 20);
      
      console.log(`👤 ${cleanUsername} joining ${cleanRoom}`);
      
      // Store user info
      activeUsers.set(socket.id, {
        username: cleanUsername,
        room: cleanRoom,
        socketId: socket.id,
        joinedAt: new Date()
      });
      
      // Join socket room
      socket.join(cleanRoom);
      
      // Load previous messages
      let previousMessages = [];
      
      if (isMongoConnected) {
        try {
          previousMessages = await Message.find({ room: cleanRoom })
            .sort({ timestamp: -1 })
            .limit(100)
            .lean();
          previousMessages.reverse(); // Show oldest first
        } catch (dbError) {
          console.error('Database query error:', dbError.message);
        }
      }
      
      // Fallback to memory storage
      if (previousMessages.length === 0 && memoryMessages.has(cleanRoom)) {
        previousMessages = memoryMessages.get(cleanRoom).slice(-100);
      }
      
      // Send messages to user
      socket.emit('previous_messages', previousMessages);
      
      // Notify others in room
      socket.to(cleanRoom).emit('user_joined', {
        username: 'System',
        message: `🎉 ${cleanUsername} joined the chat`,
        timestamp: new Date(),
        isSystem: true
      });
      
      // Update active users list for room
      updateActiveUsers(cleanRoom);
      
      console.log(`✅ ${cleanUsername} successfully joined ${cleanRoom}`);
      
    } catch (error) {
      console.error('Error in join_room:', error);
      socket.emit('error', { message: 'Failed to join room' });
    }
  });
  
  // Send message handler
  socket.on('send_message', async (data) => {
    try {
      const user = activeUsers.get(socket.id);
      if (!user) {
        socket.emit('error', { message: 'You must join a room first' });
        return;
      }
      
      const { username, room } = user;
      const { message } = data;
      
      if (!message || !message.trim()) {
        socket.emit('error', { message: 'Message cannot be empty' });
        return;
      }
      
      const cleanMessage = message.trim().substring(0, 500);
      
      console.log(`💬 ${username} in ${room}: ${cleanMessage}`);
      
      const messageData = {
        username,
        message: cleanMessage,
        room,
        timestamp: new Date()
      };
      
      let savedMessage = null;
      
      // Save to MongoDB if connected
      if (isMongoConnected) {
        try {
          const newMessage = new Message(messageData);
          savedMessage = await newMessage.save();
          messageData._id = savedMessage._id;
          messageData.timestamp = savedMessage.timestamp;
        } catch (dbError) {
          console.error('Database save error:', dbError.message);
        }
      }
      
      // Fallback to memory storage
      if (!savedMessage) {
        messageData._id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
        
        if (!memoryMessages.has(room)) {
          memoryMessages.set(room, []);
        }
        
        memoryMessages.get(room).push(messageData);
        
        // Keep only last 200 messages in memory
        if (memoryMessages.get(room).length > 200) {
          memoryMessages.set(room, memoryMessages.get(room).slice(-200));
        }
      }
      
      // Broadcast to everyone in the room
      io.to(room).emit('receive_message', messageData);
      
    } catch (error) {
      console.error('Error in send_message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });
  
  // Typing indicator handler
  socket.on('typing', (data) => {
    try {
      const user = activeUsers.get(socket.id);
      if (!user) return;
      
      const { username, room } = user;
      const { isTyping } = data;
      
      socket.to(room).emit('user_typing', {
        username,
        isTyping: !!isTyping,
        timestamp: new Date()
      });
    } catch (error) {
      console.error('Error in typing handler:', error);
    }
  });
  
  // Disconnect handler
  socket.on('disconnect', () => {
    try {
      const user = activeUsers.get(socket.id);
      if (user) {
        const { username, room } = user;
        activeUsers.delete(socket.id);
        
        socket.to(room).emit('user_left', {
          username: 'System',
          message: `👋 ${username} left the chat`,
          timestamp: new Date(),
          isSystem: true
        });
        
        updateActiveUsers(room);
        console.log(`👋 ${username} disconnected from ${room}`);
      }
    } catch (error) {
      console.error('Error in disconnect:', error);
    }
  });
  
  // Update active users function
  function updateActiveUsers(room) {
    try {
      const roomUsers = Array.from(activeUsers.values())
        .filter(u => u.room === room)
        .map(u => u.username);
      
      const uniqueUsers = [...new Set(roomUsers)];
      
      io.to(room).emit('active_users', {
        count: uniqueUsers.length,
        users: uniqueUsers,
        timestamp: new Date()
      });
    } catch (error) {
      console.error('Error updating active users:', error);
    }
  }
});

// ==================== Error Handlers ====================
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.path}`
  });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: isProduction ? 'Something went wrong' : err.message
  });
});

// ==================== Start Server ====================
async function startServer() {
  // Connect to MongoDB first
  await connectToMongoDB();
  
  // Start HTTP server
  server.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('🚀 MOMENTO CHAT BACKEND STARTED SUCCESSFULLY!');
    console.log('='.repeat(60));
    console.log(`📡 Server URL: http://localhost:${PORT}`);
    console.log(`🌍 Frontend URL: ${FRONTEND_URL}`);
    console.log(`💾 Database: ${isMongoConnected ? 'MongoDB ✅' : 'Memory Only ⚠️'}`);
    console.log(`⚡ Environment: ${isProduction ? 'Production' : 'Development'}`);
    console.log('='.repeat(60));
    console.log('\n📊 Endpoints:');
    console.log(`   Health Check: http://localhost:${PORT}/health`);
    console.log(`   API Info: http://localhost:${PORT}/api`);
    console.log(`   Stats: http://localhost:${PORT}/stats`);
    console.log('='.repeat(60));
  });
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('✅ HTTP server closed');
    mongoose.connection.close(false, () => {
      console.log('✅ MongoDB connection closed');
      process.exit(0);
    });
  });
});

// Start the server
startServer().catch(error => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});
