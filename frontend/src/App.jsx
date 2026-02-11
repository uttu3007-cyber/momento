import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';

function App() {
  const [username, setUsername] = useState('');
  const [room, setRoom] = useState('general');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [typingUsers, setTypingUsers] = useState([]);
  const [activeUsers, setActiveUsers] = useState([]);
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Connect to Socket.io
  useEffect(() => {
    if (isLoggedIn && !socket) {
      // IMPORTANT: Use your actual Render backend URL
      const SOCKET_URL = 'https://momento-backend-sagy.onrender.com';
      
      console.log('📡 Connecting to:', SOCKET_URL);

      const newSocket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        withCredentials: true,
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        timeout: 20000,
        forceNew: true
      });

      setSocket(newSocket);

      // Connection events
      newSocket.on('connect', () => {
        console.log('✅ Connected! Socket ID:', newSocket.id);
        setIsConnected(true);
        
        // Join room immediately after connection
        newSocket.emit('join_room', { 
          username: username, 
          room: room 
        });
        console.log('📤 Join room sent:', { username, room });
      });

      newSocket.on('connect_error', (error) => {
        console.error('❌ Connection error:', error.message);
        setIsConnected(false);
      });

      newSocket.on('disconnect', (reason) => {
        console.log('🔌 Disconnected:', reason);
        setIsConnected(false);
      });

      newSocket.on('reconnect', (attemptNumber) => {
        console.log('🔄 Reconnected after', attemptNumber, 'attempts');
        setIsConnected(true);
        newSocket.emit('join_room', { username, room });
      });

      // Welcome message
      newSocket.on('connected', (data) => {
        console.log('🎉', data.message);
      });

      // Previous messages
      newSocket.on('previous_messages', (msgs) => {
        console.log('📚 Loaded', msgs.length, 'previous messages');
        setMessages(msgs);
      });

      // New message received
      newSocket.on('receive_message', (msg) => {
        console.log('💬 New message from', msg.username, ':', msg.message);
        setMessages(prev => [...prev, msg]);
      });

      // Message sent confirmation
      newSocket.on('message_sent', (msg) => {
        console.log('✅ Message sent confirmation:', msg._id);
      });

      // User joined
      newSocket.on('user_joined', (msg) => {
        console.log('👋 User joined:', msg.message);
        setMessages(prev => [...prev, msg]);
      });

      // User left
      newSocket.on('user_left', (msg) => {
        console.log('👋 User left:', msg.message);
        setMessages(prev => [...prev, msg]);
      });

      // Typing indicator
      newSocket.on('user_typing', ({ username: typingUser, isTyping }) => {
        if (isTyping) {
          setTypingUsers(prev => [...new Set([...prev, typingUser])]);
        } else {
          setTypingUsers(prev => prev.filter(user => user !== typingUser));
        }
      });

      // Active users list - THIS IS CRITICAL FOR ONLINE COUNT
      newSocket.on('active_users', ({ users, count }) => {
        console.log('👥 Active users:', users, 'Count:', count);
        setActiveUsers(users || []);
      });

      // Error handling
      newSocket.on('error', (error) => {
        console.error('⚠️ Socket error:', error);
        alert(error.message || 'Connection error occurred');
      });

      // Cleanup on unmount
      return () => {
        console.log('🧹 Cleaning up socket connection');
        if (newSocket) {
          newSocket.disconnect();
          setSocket(null);
        }
      };
    }
  }, [isLoggedIn, username, room]); // Re-run if username/room changes

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Login handler
  const handleLogin = (e) => {
    e.preventDefault();
    if (username.trim()) {
      setIsLoggedIn(true);
    }
  };

  // Logout handler
  const handleLogout = () => {
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    setIsLoggedIn(false);
    setIsConnected(false);
    setUsername('');
    setMessages([]);
    setActiveUsers([]);
    setTypingUsers([]);
  };

  // Send message handler
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (newMessage.trim() && socket && isConnected) {
      const messageData = {
        username,
        message: newMessage.trim(),
        room,
        timestamp: new Date()
      };
      
      console.log('📤 Sending message:', messageData);
      
      // Send to server
      socket.emit('send_message', messageData);
      
      // Clear input
      setNewMessage('');
      
      // Stop typing indicator
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      socket.emit('typing', { username, room, isTyping: false });
    }
  };

  // Typing handler
  const handleTyping = () => {
    if (socket && isConnected) {
      socket.emit('typing', { username, room, isTyping: true });
      
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing', { username, room, isTyping: false });
      }, 1000);
    }
  };

  // Format timestamp
  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // LOGIN SCREEN
  if (!isLoggedIn) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={styles.loginHeader}>
            <h1 style={styles.title}>Momento</h1>
            <p style={styles.tagline}>Real-Time Chat App</p>
            <p style={styles.author}>Created by Utkarsh J</p>
          </div>

          <form onSubmit={handleLogin} style={styles.form}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Your Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                style={styles.input}
                required
                autoFocus
              />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.label}>Select Chat Room</label>
              <div style={styles.roomGrid}>
                {['general', 'gaming', 'music', 'programming'].map((roomOption) => (
                  <button
                    key={roomOption}
                    type="button"
                    onClick={() => setRoom(roomOption)}
                    style={{
                      ...styles.roomButton,
                      ...(room === roomOption ? styles.roomButtonActive : {})
                    }}
                  >
                    {roomOption.charAt(0).toUpperCase() + roomOption.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!username.trim()}
              style={{
                ...styles.joinButton,
                ...(!username.trim() ? styles.joinButtonDisabled : {})
              }}
            >
              Join Chat Room
            </button>
          </form>
        </div>
      </div>
    );
  }

  // CHAT SCREEN
  return (
    <div style={styles.chatContainer}>
      {/* Header */}
      <div style={styles.chatHeader}>
        <div style={styles.headerContent}>
          <div style={styles.logoSection}>
            <h1 style={styles.appTitle}>Momento</h1>
            <div style={styles.roomBadge}>
              <span style={styles.roomText}>{room}</span>
              <span style={styles.roomLabel}>Room</span>
            </div>
            <div style={styles.connectionStatus}>
              <span style={{
                ...styles.statusDot,
                backgroundColor: isConnected ? '#48bb78' : '#f56565'
              }}></span>
              <span style={styles.statusText}>
                {isConnected ? 'Connected' : 'Connecting...'}
              </span>
            </div>
          </div>

          <div style={styles.userSection}>
            <div style={styles.userInfo}>
              <span style={styles.username}>{username}</span>
            </div>
            <div style={styles.activeUsers}>
              <span style={styles.usersCount}>{activeUsers.length} online</span>
            </div>
            <button onClick={handleLogout} style={styles.leaveButton}>
              Leave
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div style={styles.mainContent}>
        {/* Sidebar - Online Users */}
        <div style={styles.sidebar}>
          <h3 style={styles.sidebarTitle}>Online Users ({activeUsers.length})</h3>
          <div style={styles.usersList}>
            {activeUsers.length === 0 ? (
              <div style={styles.noUsers}>No users online</div>
            ) : (
              activeUsers.map((user, index) => (
                <div key={index} style={styles.userItem}>
                  <div style={styles.onlineDot}></div>
                  <span style={styles.userName}>
                    {user}
                    {user === username && <span style={styles.youText}> (You)</span>}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div style={styles.chatArea}>
          {/* Messages */}
          <div style={styles.messagesContainer}>
            {messages.length === 0 ? (
              <div style={styles.noMessages}>
                <p>No messages yet. Start the conversation!</p>
                {!isConnected && (
                  <p style={{ color: '#f56565', marginTop: '10px' }}>
                    ⚠️ Connecting to server...
                  </p>
                )}
              </div>
            ) : (
              messages.map((msg, index) => {
                const isMyMessage = msg.username === username;
                const isSystemMessage = msg.username === 'System';

                if (isSystemMessage) {
                  return (
                    <div key={index} style={styles.systemMessage}>
                      <span style={styles.systemText}>{msg.message}</span>
                    </div>
                  );
                }

                return (
                  <div key={index} style={{
                    ...styles.messageWrapper,
                    justifyContent: isMyMessage ? 'flex-end' : 'flex-start'
                  }}>
                    <div style={{
                      ...styles.messageBubble,
                      ...(isMyMessage ? styles.myMessage : styles.otherMessage)
                    }}>
                      {!isMyMessage && (
                        <div style={styles.senderName}>{msg.username}</div>
                      )}
                      <div style={styles.messageContent}>
                        <p style={styles.messageText}>{msg.message}</p>
                        <div style={styles.messageTime}>
                          {formatTime(msg.timestamp)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            
            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <div style={styles.typingIndicator}>
                <div style={styles.typingDots}>
                  <div style={styles.typingDot}></div>
                  <div style={styles.typingDot}></div>
                  <div style={styles.typingDot}></div>
                </div>
                <span style={styles.typingText}>
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          <form onSubmit={handleSendMessage} style={styles.inputForm}>
            <input
              type="text"
              value={newMessage}
              onChange={(e) => {
                setNewMessage(e.target.value);
                handleTyping();
              }}
              placeholder={isConnected ? `Message in ${room}...` : "Connecting to server..."}
              style={styles.messageInput}
              disabled={!isConnected}
            />
            <button
              type="submit"
              disabled={!newMessage.trim() || !isConnected}
              style={{
                ...styles.sendButton,
                ...((!newMessage.trim() || !isConnected) ? styles.sendButtonDisabled : {})
              }}
            >
              {isConnected ? 'Send' : 'Connecting...'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// Styles
const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #1a1f35 0%, #0f1324 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px'
  },
  card: {
    background: 'rgba(255, 255, 255, 0.05)',
    backdropFilter: 'blur(10px)',
    borderRadius: '20px',
    padding: '40px',
    width: '100%',
    maxWidth: '400px',
    border: '1px solid rgba(255, 255, 255, 0.1)'
  },
  loginHeader: {
    textAlign: 'center',
    marginBottom: '30px'
  },
  title: {
    fontSize: '32px',
    fontWeight: 'bold',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    margin: '0 0 8px 0'
  },
  tagline: {
    color: '#a0aec0',
    margin: '0 0 4px 0'
  },
  author: {
    color: '#718096',
    fontSize: '12px',
    margin: 0
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column'
  },
  label: {
    color: '#cbd5e0',
    fontSize: '14px',
    marginBottom: '8px'
  },
  input: {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '10px',
    padding: '12px 16px',
    color: 'white',
    fontSize: '16px'
  },
  roomGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '10px'
  },
  roomButton: {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '10px',
    padding: '12px',
    color: '#cbd5e0',
    cursor: 'pointer',
    fontSize: '14px'
  },
  roomButtonActive: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    borderColor: 'transparent'
  },
  joinButton: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '10px',
    padding: '14px',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    marginTop: '10px'
  },
  joinButtonDisabled: {
    background: '#4a5568',
    cursor: 'not-allowed'
  },
  chatContainer: {
    minHeight: '100vh',
    background: '#0f1324',
    color: 'white',
    display: 'flex',
    flexDirection: 'column'
  },
  chatHeader: {
    background: 'rgba(255, 255, 255, 0.05)',
    backdropFilter: 'blur(10px)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
    padding: '16px 24px'
  },
  headerContent: {
    maxWidth: '1200px',
    margin: '0 auto',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px'
  },
  logoSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap'
  },
  appTitle: {
    fontSize: '20px',
    fontWeight: 'bold',
    margin: 0
  },
  roomBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  roomText: {
    background: 'rgba(102, 126, 234, 0.2)',
    color: '#a3bffa',
    padding: '4px 12px',
    borderRadius: '12px',
    fontSize: '12px'
  },
  roomLabel: {
    color: '#a0aec0',
    fontSize: '12px'
  },
  connectionStatus: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    display: 'inline-block'
  },
  statusText: {
    color: '#a0aec0',
    fontSize: '12px'
  },
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap'
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  username: {
    color: '#cbd5e0',
    fontSize: '14px'
  },
  activeUsers: {
    background: 'rgba(255, 255, 255, 0.05)',
    padding: '8px 12px',
    borderRadius: '8px'
  },
  usersCount: {
    color: '#a0aec0',
    fontSize: '14px'
  },
  leaveButton: {
    background: 'rgba(239, 68, 68, 0.2)',
    color: '#fc8181',
    border: 'none',
    padding: '8px 16px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px'
  },
  mainContent: {
    flex: 1,
    maxWidth: '1200px',
    margin: '0 auto',
    width: '100%',
    padding: '24px',
    display: 'flex',
    gap: '24px',
    flexWrap: 'wrap'
  },
  sidebar: {
    width: '250px',
    background: 'rgba(255, 255, 255, 0.05)',
    borderRadius: '12px',
    padding: '20px',
    height: 'fit-content',
    flex: '1 1 250px'
  },
  sidebarTitle: {
    fontSize: '14px',
    color: '#a0aec0',
    marginBottom: '16px'
  },
  usersList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  noUsers: {
    color: '#718096',
    fontSize: '14px',
    textAlign: 'center',
    padding: '20px'
  },
  userItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px',
    borderRadius: '8px'
  },
  onlineDot: {
    width: '8px',
    height: '8px',
    background: '#48bb78',
    borderRadius: '50%'
  },
  userName: {
    color: '#cbd5e0',
    fontSize: '14px'
  },
  youText: {
    color: '#a3bffa',
    fontSize: '12px'
  },
  chatArea: {
    flex: 2,
    display: 'flex',
    flexDirection: 'column',
    background: 'rgba(255, 255, 255, 0.05)',
    borderRadius: '12px',
    overflow: 'hidden',
    minWidth: '300px'
  },
  messagesContainer: {
    flex: 1,
    padding: '24px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    minHeight: '400px',
    maxHeight: 'calc(100vh - 200px)'
  },
  noMessages: {
    textAlign: 'center',
    color: '#718096',
    padding: '40px'
  },
  systemMessage: {
    textAlign: 'center',
    margin: '8px 0'
  },
  systemText: {
    background: 'rgba(255, 255, 255, 0.1)',
    color: '#a0aec0',
    padding: '8px 16px',
    borderRadius: '12px',
    fontSize: '14px',
    display: 'inline-block'
  },
  messageWrapper: {
    display: 'flex'
  },
  messageBubble: {
    maxWidth: '70%',
    padding: '12px 16px',
    borderRadius: '18px',
    wordBreak: 'break-word'
  },
  myMessage: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    borderBottomRightRadius: '4px'
  },
  otherMessage: {
    background: 'rgba(255, 255, 255, 0.1)',
    color: '#e2e8f0',
    borderBottomLeftRadius: '4px'
  },
  senderName: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#a3bffa',
    marginBottom: '4px'
  },
  messageContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  messageText: {
    margin: 0,
    fontSize: '15px',
    lineHeight: 1.4
  },
  messageTime: {
    fontSize: '11px',
    color: 'rgba(255, 255, 255, 0.6)',
    alignSelf: 'flex-end',
    marginTop: '4px'
  },
  typingIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#a0aec0',
    fontSize: '14px',
    marginTop: '8px'
  },
  typingDots: {
    display: 'flex',
    gap: '4px'
  },
  typingDot: {
    width: '6px',
    height: '6px',
    background: '#667eea',
    borderRadius: '50%',
    animation: 'typing 1.4s infinite ease-in-out'
  },
  typingText: {
    fontSize: '12px'
  },
  inputForm: {
    padding: '20px',
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    display: 'flex',
    gap: '12px'
  },
  messageInput: {
    flex: 1,
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '10px',
    padding: '14px 16px',
    color: 'white',
    fontSize: '15px'
  },
  sendButton: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '10px',
    padding: '14px 28px',
    fontSize: '15px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  sendButtonDisabled: {
    background: '#4a5568',
    cursor: 'not-allowed'
  }
};

// Add typing animation
if (typeof document !== 'undefined') {
  const styleElement = document.createElement('style');
  styleElement.textContent = `
    @keyframes typing {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-6px); }
    }
  `;
  document.head.appendChild(styleElement);
}

export default App;