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
  const [showSidebar, setShowSidebar] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (isLoggedIn && !socket) {
      // YOUR RENDER BACKEND URL - WORKING!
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

      newSocket.on('connect', () => {
        console.log('✅ Connected! Socket ID:', newSocket.id);
        setIsConnected(true);
        newSocket.emit('join_room', { username, room });
      });

      newSocket.on('connect_error', (error) => {
        console.error('❌ Connection error:', error.message);
        setIsConnected(false);
      });

      newSocket.on('disconnect', (reason) => {
        console.log('🔌 Disconnected:', reason);
        setIsConnected(false);
      });

      newSocket.on('previous_messages', (msgs) => {
        setMessages(msgs);
      });

      newSocket.on('receive_message', (msg) => {
        setMessages(prev => [...prev, msg]);
      });

      newSocket.on('user_joined', (msg) => {
        setMessages(prev => [...prev, msg]);
      });

      newSocket.on('user_left', (msg) => {
        setMessages(prev => [...prev, msg]);
      });

      newSocket.on('user_typing', ({ username: typingUser, isTyping }) => {
        if (isTyping) {
          setTypingUsers(prev => [...new Set([...prev, typingUser])]);
        } else {
          setTypingUsers(prev => prev.filter(user => user !== typingUser));
        }
      });

      newSocket.on('active_users', ({ users }) => {
        setActiveUsers(users || []);
      });

      return () => {
        if (newSocket) {
          newSocket.disconnect();
          setSocket(null);
        }
      };
    }
  }, [isLoggedIn, username, room]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (username.trim()) {
      setIsLoggedIn(true);
    }
  };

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

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (newMessage.trim() && socket && isConnected) {
      const messageData = {
        username,
        message: newMessage.trim(),
        room,
        timestamp: new Date()
      };
      
      socket.emit('send_message', messageData);
      setNewMessage('');
      
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      socket.emit('typing', { username, room, isTyping: false });
    }
  };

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

  // CHAT SCREEN - FULLY RESPONSIVE!
  return (
    <div style={styles.chatContainer}>
      {/* HEADER */}
      <div style={styles.header}>
        <div style={styles.headerContent}>
          <div style={styles.headerLeft}>
            <h1 style={styles.appTitle}>Momento</h1>
            <div style={styles.roomBadge}>
              <span style={styles.roomText}>{room}</span>
            </div>
            <div style={styles.connectionStatus}>
              <span style={{
                ...styles.statusDot,
                backgroundColor: isConnected ? '#48bb78' : '#f56565'
              }} />
              <span style={styles.statusText}>
                {isConnected ? 'Online' : 'Connecting...'}
              </span>
            </div>
          </div>
          
          <div style={styles.headerRight}>
            <span style={styles.username}>{username}</span>
            <button 
              onClick={() => setShowSidebar(!showSidebar)} 
              style={styles.menuButton}
            >
              ☰
            </button>
            <button onClick={handleLogout} style={styles.leaveButton}>
              Leave
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div style={styles.mainContent}>
        {/* SIDEBAR - Online Users */}
        <div style={{
          ...styles.sidebar,
          display: showSidebar ? 'block' : 'none',
          ...(window.innerWidth <= 768 ? styles.sidebarMobile : {})
        }}>
          <div style={styles.sidebarHeader}>
            <h3 style={styles.sidebarTitle}>
              Online Users ({activeUsers.length})
            </h3>
            <button 
              onClick={() => setShowSidebar(false)}
              style={styles.closeSidebar}
            >
              ✕
            </button>
          </div>
          <div style={styles.usersList}>
            {activeUsers.length === 0 ? (
              <div style={styles.noUsers}>No users online</div>
            ) : (
              activeUsers.map((user, index) => (
                <div key={index} style={styles.userItem}>
                  <div style={styles.onlineDot} />
                  <span style={styles.userName}>
                    {user}
                    {user === username && <span style={styles.youText}> (You)</span>}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* CHAT AREA */}
        <div style={styles.chatArea}>
          {/* MESSAGES */}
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
                  <div style={styles.typingDot} />
                  <div style={styles.typingDot} />
                  <div style={styles.typingDot} />
                </div>
                <span style={styles.typingText}>
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* INPUT FORM */}
          <form onSubmit={handleSendMessage} style={styles.inputForm}>
            <input
              type="text"
              value={newMessage}
              onChange={(e) => {
                setNewMessage(e.target.value);
                handleTyping();
              }}
              placeholder={isConnected ? `Message in ${room}...` : "Connecting..."}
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
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ============== FULLY RESPONSIVE STYLES ==============
const styles = {
  // Login Screen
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
    padding: 'clamp(20px, 5vw, 40px)',
    width: '100%',
    maxWidth: '400px',
    border: '1px solid rgba(255, 255, 255, 0.1)'
  },
  loginHeader: {
    textAlign: 'center',
    marginBottom: '30px'
  },
  title: {
    fontSize: 'clamp(28px, 6vw, 32px)',
    fontWeight: 'bold',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    margin: '0 0 8px 0'
  },
  tagline: {
    color: '#a0aec0',
    margin: '0 0 4px 0',
    fontSize: 'clamp(12px, 4vw, 14px)'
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
    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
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

  // Chat Screen - FULLY RESPONSIVE
  chatContainer: {
    minHeight: '100vh',
    background: '#0f1324',
    color: 'white',
    display: 'flex',
    flexDirection: 'column'
  },
  header: {
    background: 'rgba(255, 255, 255, 0.05)',
    backdropFilter: 'blur(10px)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
    padding: '12px 16px',
    position: 'sticky',
    top: 0,
    zIndex: 100
  },
  headerContent: {
    maxWidth: '1400px',
    margin: '0 auto',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px'
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 'clamp(8px, 2vw, 16px)',
    flexWrap: 'wrap'
  },
  appTitle: {
    fontSize: 'clamp(18px, 5vw, 20px)',
    fontWeight: 'bold',
    margin: 0,
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent'
  },
  roomBadge: {
    background: 'rgba(102, 126, 234, 0.2)',
    padding: '4px 12px',
    borderRadius: '20px'
  },
  roomText: {
    color: '#a3bffa',
    fontSize: '12px',
    fontWeight: '600'
  },
  connectionStatus: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%'
  },
  statusText: {
    color: '#a0aec0',
    fontSize: '12px'
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap'
  },
  username: {
    color: '#cbd5e0',
    fontSize: '14px'
  },
  menuButton: {
    background: 'rgba(255, 255, 255, 0.1)',
    color: 'white',
    border: 'none',
    padding: '8px 12px',
    borderRadius: '8px',
    fontSize: '18px',
    cursor: 'pointer',
    display: 'none',
    '@media (max-width: 768px)': {
      display: 'block'
    }
  },
  leaveButton: {
    background: 'rgba(239, 68, 68, 0.2)',
    color: '#fc8181',
    border: 'none',
    padding: '8px 16px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '600'
  },
  mainContent: {
    flex: 1,
    maxWidth: '1400px',
    margin: '0 auto',
    width: '100%',
    padding: '20px',
    display: 'flex',
    gap: '20px',
    position: 'relative'
  },
  sidebar: {
    width: '280px',
    background: 'rgba(255, 255, 255, 0.05)',
    backdropFilter: 'blur(10px)',
    borderRadius: '16px',
    padding: '20px',
    height: 'fit-content',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    '@media (max-width: 768px)': {
      position: 'fixed',
      top: '70px',
      left: '20px',
      right: '20px',
      width: 'auto',
      zIndex: 1000,
      maxHeight: 'calc(100vh - 100px)',
      overflowY: 'auto'
    }
  },
  sidebarMobile: {
    display: 'block'
  },
  sidebarHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px'
  },
  sidebarTitle: {
    fontSize: '16px',
    color: '#a0aec0',
    margin: 0
  },
  closeSidebar: {
    background: 'none',
    border: 'none',
    color: '#a0aec0',
    fontSize: '20px',
    cursor: 'pointer',
    display: 'none',
    '@media (max-width: 768px)': {
      display: 'block'
    }
  },
  usersList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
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
    gap: '12px',
    padding: '10px',
    borderRadius: '10px',
    background: 'rgba(255, 255, 255, 0.02)'
  },
  onlineDot: {
    width: '10px',
    height: '10px',
    background: '#48bb78',
    borderRadius: '50%',
    boxShadow: '0 0 10px rgba(72, 187, 120, 0.5)'
  },
  userName: {
    color: '#e2e8f0',
    fontSize: '14px',
    fontWeight: '500'
  },
  youText: {
    color: '#a3bffa',
    fontSize: '12px',
    marginLeft: '4px'
  },
  chatArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    background: 'rgba(255, 255, 255, 0.03)',
    borderRadius: '16px',
    overflow: 'hidden',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    minWidth: 0
  },
  messagesContainer: {
    flex: 1,
    padding: '20px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    minHeight: '400px',
    maxHeight: 'calc(100vh - 180px)'
  },
  noMessages: {
    textAlign: 'center',
    color: '#718096',
    padding: '40px',
    fontSize: '14px'
  },
  systemMessage: {
    textAlign: 'center',
    margin: '8px 0'
  },
  systemText: {
    background: 'rgba(255, 255, 255, 0.08)',
    color: '#a0aec0',
    padding: '8px 16px',
    borderRadius: '20px',
    fontSize: '12px',
    display: 'inline-block'
  },
  messageWrapper: {
    display: 'flex'
  },
  messageBubble: {
    maxWidth: 'clamp(200px, 70%, 500px)',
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
    fontSize: '14px',
    lineHeight: 1.5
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
    fontSize: '12px',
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
    padding: '16px',
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    display: 'flex',
    gap: '12px',
    background: 'rgba(255, 255, 255, 0.02)'
  },
  messageInput: {
    flex: 1,
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '12px',
    padding: '12px 16px',
    color: 'white',
    fontSize: '15px'
  },
  sendButton: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '12px',
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  sendButtonDisabled: {
    background: '#4a5568',
    cursor: 'not-allowed'
  }
};

// Add CSS animations
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes typing {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-6px); }
    }
    
    @media (max-width: 768px) {
      .menu-button {
        display: block !important;
      }
    }
  `;
  document.head.appendChild(style);
}

export default App;