/**
 * ChatPage.jsx — ChatGPT-style interface with streaming, sessions, and hybrid modes
 */
import React, { useRef, useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, Square, Upload, Shield, Plus } from 'lucide-react'
import Sidebar from '../components/Sidebar'
import ChatMessage from '../components/ChatMessage'
import TypingIndicator from '../components/TypingIndicator'
import UploadArea from '../components/UploadArea'
import ModeSelector from '../components/ModeSelector'
import { useChat } from '../hooks/useChat'
import { useSessions } from '../hooks/useSessions'
import { useApp } from '../context/AppContext'
import { getSession } from '../services/api'

const SUGGESTIONS = [
  { text: 'Summarize this document for me.', mode: 'rag' },
  { text: 'What are the key conclusions?', mode: 'rag' },
  { text: 'Explain recursion with examples.', mode: 'normal' },
  { text: 'Write a Python quick-sort function.', mode: 'normal' },
]

export default function ChatPage() {
  const { activeSession, setActiveSession, chatMode, setChatMode, selectedModel } = useApp()
  const { newSession } = useSessions()
  const {
    messages, isLoading, streamingContent, currentMode,
    ask, stop, clearChat, loadMessages,
  } = useChat(activeSession?.id, chatMode, selectedModel)

  const [input, setInput] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [localMode, setLocalMode] = useState(chatMode)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const prevSessionId = useRef(null)

  // Sync mode with global context
  useEffect(() => { setLocalMode(chatMode) }, [chatMode])

  // Load messages when switching sessions
  useEffect(() => {
    if (!activeSession) return
    if (prevSessionId.current === activeSession.id) return
    prevSessionId.current = activeSession.id
    clearChat()
    getSession(activeSession.id).then(({ data }) => {
      loadMessages(data.messages || [])
    }).catch(() => {})
  }, [activeSession?.id])

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingContent])

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'N') {
        e.preventDefault()
        handleNewChat()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const handleModeChange = (m) => {
    setLocalMode(m)
    setChatMode(m)
  }

  const handleNewChat = async () => {
    const session = await newSession('New Chat', localMode)
    setActiveSession(session)
    clearChat()
  }

  const handleSend = useCallback(() => {
    const q = input.trim()
    if (!q || isLoading) return
    // Ensure we have a session
    if (!activeSession) {
      newSession('New Chat', localMode).then((session) => {
        setActiveSession(session)
        ask(q, localMode)
      })
    } else {
      ask(q, localMode)
    }
    setInput('')
  }, [input, isLoading, activeSession, localMode, ask, newSession, setActiveSession])

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handleAutoResize = (e) => {
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px'
  }

  const isEmpty = messages.length === 0 && !streamingContent

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>

        {/* Top Bar */}
        <div style={{
          padding: '10px 20px', borderBottom: '1px solid var(--border-color)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'var(--bg-secondary)', flexShrink: 0,
          backdropFilter: 'blur(12px)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 28, height: 28, borderRadius: 8,
              background: 'var(--gradient-accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Shield size={14} color="white" />
            </div>
            <div>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                {activeSession?.title || 'New Chat'}
              </span>
              {activeSession && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>
                  {messages.length} messages
                </span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ModeSelector value={localMode} onChange={handleModeChange} />
            <button
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => setShowUpload(!showUpload)}
              id="topbar-upload-btn"
            >
              <Upload size={13} /> PDF
            </button>
          </div>
        </div>

        {/* Quick Upload */}
        <AnimatePresence>
          {showUpload && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              style={{ overflow: 'hidden', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
            >
              <div style={{ padding: 16 }}>
                <UploadArea onUploadSuccess={() => setShowUpload(false)} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messages Area */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {isEmpty ? (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '100%', padding: '40px 24px', textAlign: 'center',
            }}>
              <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring' }}>
                <div style={{
                  width: 72, height: 72, borderRadius: 20,
                  background: 'var(--gradient-accent)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 20px', boxShadow: '0 0 32px rgba(139,92,246,0.35)',
                  fontSize: 28,
                }}>✦</div>
                <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
                  {localMode === 'normal' ? 'AI Chat' : localMode === 'rag' ? 'RAG Chat' : 'Smart AI Chat'}
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 380, marginBottom: 32, lineHeight: 1.7 }}>
                  {localMode === 'normal'
                    ? 'Chat directly with the AI — great for coding, math, creative writing, and general questions.'
                    : localMode === 'rag'
                    ? 'Questions are answered using your uploaded documents as context.'
                    : 'Automatically picks the best approach — AI chat or document retrieval.'}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, maxWidth: 480, margin: '0 auto' }}>
                  {SUGGESTIONS.map((s) => (
                    <motion.button
                      key={s.text}
                      whileHover={{ scale: 1.02, borderColor: 'var(--accent-primary)' }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => { setInput(s.text); inputRef.current?.focus() }}
                      style={{
                        background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                        borderRadius: 12, padding: '12px 14px', cursor: 'pointer',
                        textAlign: 'left', color: 'var(--text-secondary)', fontSize: 13,
                        transition: 'all 0.2s', lineHeight: 1.5,
                      }}
                    >{s.text}</motion.button>
                  ))}
                </div>
              </motion.div>
            </div>
          ) : (
            <div style={{ paddingBottom: 16 }}>
              {messages.map((msg, i) => (
                <ChatMessage
                  key={msg.id || i}
                  message={msg}
                  onRetry={msg.role === 'assistant' ? () => {
                    const userMsg = messages[i - 1]
                    if (userMsg) ask(userMsg.content, localMode)
                  } : undefined}
                />
              ))}
              {/* Streaming Message */}
              {isLoading && streamingContent && (
                <div className="chat-message" style={{ padding: '6px 20px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 30, height: 30, borderRadius: '50%',
                    background: 'var(--gradient-accent)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, fontSize: 13, boxShadow: '0 0 10px rgba(139,92,246,0.35)',
                  }}>✦</div>
                  <div style={{
                    background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                    borderRadius: '4px 16px 16px 16px', padding: '14px 16px',
                    fontSize: 14, lineHeight: 1.7, flex: 1,
                  }}>
                    {streamingContent}
                    <span className="stream-cursor">▊</span>
                  </div>
                </div>
              )}
              {isLoading && !streamingContent && <TypingIndicator />}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div style={{
          padding: '12px 20px 16px',
          borderTop: '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
          flexShrink: 0,
        }}>
          <div style={{
            display: 'flex', gap: 10, alignItems: 'flex-end',
            background: 'var(--bg-input)', border: '1px solid var(--border-color)',
            borderRadius: 16, padding: '10px 12px',
            transition: 'border-color 0.2s, box-shadow 0.2s',
            boxShadow: input ? '0 0 0 2px var(--accent-glow)' : 'none',
          }}
          onFocusCapture={e => e.currentTarget.style.borderColor = 'var(--accent-primary)'}
          onBlurCapture={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
          >
            <textarea
              ref={inputRef}
              id="chat-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              onInput={handleAutoResize}
              placeholder={isLoading ? 'Generating...' : 'Ask anything…'}
              disabled={isLoading}
              rows={1}
              style={{
                flex: 1, background: 'none', border: 'none', outline: 'none',
                color: 'var(--text-primary)', fontSize: 14, lineHeight: 1.6,
                resize: 'none', fontFamily: 'Inter, sans-serif',
                maxHeight: 140, overflowY: 'auto',
              }}
            />
            {isLoading ? (
              <button
                onClick={stop}
                title="Stop generation"
                style={{
                  width: 36, height: 36, borderRadius: 10, border: '2px solid var(--error)',
                  background: 'rgba(239,68,68,0.1)', color: 'var(--error)',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.2s', flexShrink: 0,
                }}
              >
                <Square size={15} />
              </button>
            ) : (
              <button
                id="send-btn"
                onClick={handleSend}
                disabled={!input.trim()}
                style={{
                  width: 36, height: 36, borderRadius: 10, border: 'none',
                  background: input.trim() ? 'var(--gradient-accent)' : 'var(--border-color)',
                  color: 'white', cursor: input.trim() ? 'pointer' : 'not-allowed',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.2s', flexShrink: 0,
                  boxShadow: input.trim() ? '0 2px 8px rgba(139,92,246,0.4)' : 'none',
                }}
              >
                <Send size={15} />
              </button>
            )}
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 8 }}>
            Enter to send · Shift+Enter for newline · Ctrl+Shift+N for new chat · All processing is local
          </p>
        </div>
      </div>
    </div>
  )
}
