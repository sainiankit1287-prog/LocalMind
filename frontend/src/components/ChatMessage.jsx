/**
 * ChatMessage.jsx — renders a single user or AI message with markdown support
 */
import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Copy, Check, ChevronDown, ChevronUp, FileText,
  AlertCircle, ThumbsUp, ThumbsDown, Bookmark, RotateCcw, Cpu, FileSearch, Zap
} from 'lucide-react'

const MODE_META = {
  rag: { icon: FileSearch, label: 'RAG', color: '#8b5cf6' },
  normal: { icon: Cpu, label: 'AI', color: '#3b82f6' },
  auto: { icon: Zap, label: 'Auto', color: '#f59e0b' },
}

export default function ChatMessage({ message, onRetry }) {
  const [copied, setCopied] = useState(false)
  const [showSources, setShowSources] = useState(false)
  const [liked, setLiked] = useState(null)
  const isUser = message.role === 'user'
  const isError = message.role === 'error'

  const copy = () => {
    navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const modeMeta = MODE_META[message.mode_used] || null

  if (isError) return (
    <div className="chat-message" style={{ padding: '10px 20px' }}>
      <div style={{
        display: 'flex', gap: 10, alignItems: 'flex-start',
        background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
        borderRadius: 12, padding: '12px 14px',
      }}>
        <AlertCircle size={16} color="#ef4444" style={{ flexShrink: 0, marginTop: 2 }} />
        <p style={{ color: '#ef4444', fontSize: 13, margin: 0 }}>{message.content}</p>
      </div>
    </div>
  )

  if (isUser) return (
    <div className="chat-message" style={{ padding: '6px 20px', display: 'flex', justifyContent: 'flex-end' }}>
      <div style={{
        maxWidth: '72%',
        background: 'var(--gradient-accent)',
        color: 'white', borderRadius: '18px 18px 4px 18px',
        padding: '12px 16px', fontSize: 14, lineHeight: 1.6,
        boxShadow: '0 2px 12px rgba(139,92,246,0.3)',
      }}>
        {message.content}
      </div>
    </div>
  )

  return (
    <div className="chat-message" style={{ padding: '6px 20px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      {/* Avatar */}
      <div style={{
        width: 30, height: 30, borderRadius: '50%',
        background: 'var(--gradient-accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0, fontSize: 13,
        boxShadow: '0 0 10px rgba(139,92,246,0.35)',
      }}>✦</div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Message Body */}
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border-color)',
          borderRadius: '4px 16px 16px 16px',
          padding: '14px 16px', fontSize: 14, lineHeight: 1.7,
        }}>
          <div className="prose-custom">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>
        </div>

        {/* Action Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
          {/* Mode Badge */}
          {modeMeta && (() => {
            const Icon = modeMeta.icon
            return (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                fontSize: 11, color: modeMeta.color,
                background: `${modeMeta.color}18`, border: `1px solid ${modeMeta.color}30`,
                borderRadius: 6, padding: '2px 7px', marginRight: 4,
              }}>
                <Icon size={10} /> {modeMeta.label}
              </span>
            )
          })()}

          {/* Model Tag */}
          {message.model && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 6, padding: '2px 7px' }}>
              {message.model}
            </span>
          )}

          <ActionBtn icon={copied ? Check : Copy} label={copied ? 'Copied!' : 'Copy'} active={copied} onClick={copy} color={copied ? 'var(--success)' : undefined} />
          {onRetry && <ActionBtn icon={RotateCcw} label="Retry" onClick={onRetry} />}
          <ActionBtn icon={ThumbsUp} label="Like" active={liked === 'up'} onClick={() => setLiked(p => p === 'up' ? null : 'up')} color={liked === 'up' ? 'var(--success)' : undefined} />
          <ActionBtn icon={ThumbsDown} label="Dislike" active={liked === 'down'} onClick={() => setLiked(p => p === 'down' ? null : 'down')} color={liked === 'down' ? 'var(--error)' : undefined} />
          <ActionBtn icon={Bookmark} label="Save" />

          {/* Sources Toggle */}
          {message.sources?.length > 0 && (
            <button
              onClick={() => setShowSources(!showSources)}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                background: showSources ? 'rgba(139,92,246,0.08)' : 'none',
                border: showSources ? '1px solid rgba(139,92,246,0.25)' : 'none',
                cursor: 'pointer', color: 'var(--accent-tertiary)',
                fontSize: 12, padding: '2px 8px', borderRadius: 6, transition: 'all 0.2s',
              }}
            >
              <FileText size={11} />
              {message.sources.length} source{message.sources.length !== 1 ? 's' : ''}
              {showSources ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
            </button>
          )}
        </div>

        {/* Sources Panel */}
        {showSources && message.sources && (
          <div style={{ marginTop: 8 }}>
            <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
              Sources
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {message.sources.map((src, i) => (
                <div key={i} style={{
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  borderRadius: 10, padding: '10px 12px',
                  borderLeft: '3px solid var(--accent-primary)',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5, flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <FileText size={11} color="var(--accent-tertiary)" />
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-tertiary)' }}>
                        {src.source_file}
                      </span>
                      {src.page != null && (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Page {src.page}</span>
                      )}
                      {src.chunk_id && (
                        <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                          ID: {src.chunk_id.slice(0, 10)}…
                        </span>
                      )}
                      {src.is_merged && (
                        <span style={{ fontSize: 10, color: 'var(--accent-tertiary)', background: 'rgba(139,92,246,0.1)', padding: '1px 5px', borderRadius: 4 }}>merged</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                      <span>Relevance: {(src.similarity_score * 100).toFixed(1)}%</span>
                      {src.confidence_score != null && (
                        <span>Confidence: {(src.confidence_score * 100).toFixed(1)}%</span>
                      )}
                    </div>
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>{src.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ActionBtn({ icon: Icon, label, onClick, active, color }) {
  return (
    <button
      onClick={onClick}
      title={label}
      style={{
        display: 'flex', alignItems: 'center', gap: 3,
        background: active ? 'rgba(139,92,246,0.08)' : 'none',
        border: 'none', cursor: onClick ? 'pointer' : 'default',
        color: color || (active ? 'var(--accent-tertiary)' : 'var(--text-muted)'),
        fontSize: 12, padding: '2px 7px', borderRadius: 6, transition: 'all 0.15s',
      }}
      onMouseOver={e => { if (!active) e.currentTarget.style.color = 'var(--text-secondary)' }}
      onMouseOut={e => { if (!active) e.currentTarget.style.color = color || 'var(--text-muted)' }}
    >
      <Icon size={12} />
    </button>
  )
}
