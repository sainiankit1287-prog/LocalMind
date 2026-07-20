/**
 * Sidebar.jsx — Full navigation sidebar with chat history
 */
import React, { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  MessageSquare, FileText, BarChart2, Settings, Plus,
  Shield, ChevronDown, ChevronRight, Pin, Star, Trash2,
  Edit2, Check, X, Upload, Database, Cpu
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import UploadArea from './UploadArea'
import StatusBadge from './StatusBadge'
import { useHealth } from '../hooks/useHealth'
import { useSessions } from '../hooks/useSessions'
import { useApp } from '../context/AppContext'

function groupByDate(sessions) {
  const now = new Date()
  const today = now.toDateString()
  const yesterday = new Date(now - 86400000).toDateString()
  const week = new Date(now - 7 * 86400000)
  const month = new Date(now - 30 * 86400000)

  const groups = { Pinned: [], Today: [], Yesterday: [], 'Last 7 Days': [], 'Last Month': [], Older: [] }

  for (const s of sessions) {
    if (s.is_pinned) { groups['Pinned'].push(s); continue }
    const d = new Date(s.updated_at + 'Z')
    const ds = d.toDateString()
    if (ds === today) groups['Today'].push(s)
    else if (ds === yesterday) groups['Yesterday'].push(s)
    else if (d > week) groups['Last 7 Days'].push(s)
    else if (d > month) groups['Last Month'].push(s)
    else groups['Older'].push(s)
  }
  return groups
}

const NAV = [
  { to: '/chat', icon: MessageSquare, label: 'Chat' },
  { to: '/documents', icon: FileText, label: 'Documents' },
  { to: '/chunks', icon: Database, label: 'Chunks' },
  { to: '/analytics', icon: BarChart2, label: 'Analytics' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function Sidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { health, loading } = useHealth(30000)
  const { sessions, newSession, renameSession, removeSession, togglePin, toggleFavorite } = useSessions()
  const { activeSession, setActiveSession, selectedModel } = useApp()
  const [showUpload, setShowUpload] = useState(false)
  const [showHistory, setShowHistory] = useState(true)
  const [renamingId, setRenamingId] = useState(null)
  const [renameVal, setRenameVal] = useState('')

  const isChat = location.pathname.startsWith('/chat')
  const groups = groupByDate(sessions)

  const handleNew = async () => {
    const session = await newSession('New Chat')
    navigate('/chat')
    setActiveSession(session)
  }

  const startRename = (s) => {
    setRenamingId(s.id)
    setRenameVal(s.title)
  }

  const commitRename = async () => {
    if (renameVal.trim()) await renameSession(renamingId, renameVal.trim())
    setRenamingId(null)
  }

  return (
    <div className="sidebar" style={{ width: 240, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
      {/* Logo */}
      <div style={{ padding: '16px 14px 12px', borderBottom: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--gradient-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Shield size={15} color="white" />
          </div>
          <span style={{ fontWeight: 800, fontSize: 14, background: 'var(--gradient-text)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            PrivateAI
          </span>
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <StatusBadge ok={health?.ollama} label="Ollama" loading={loading} />
          <StatusBadge ok={health?.vector_db} label={`${health?.vector_db_count || 0} chunks`} loading={loading} />
        </div>
      </div>

      {/* Nav */}
      <nav style={{ padding: '10px 8px 4px' }}>
        <button
          className="btn-primary"
          style={{ width: '100%', justifyContent: 'center', marginBottom: 8, fontSize: 13, padding: '9px 16px' }}
          onClick={handleNew}
          id="new-chat-btn"
        >
          <Plus size={14} /> New Chat
        </button>

        {NAV.map(({ to, icon: Icon, label }) => {
          const active = location.pathname === to || (to === '/chat' && location.pathname === '/chat')
          return (
            <Link
              key={to}
              to={to}
              style={{
                display: 'flex', alignItems: 'center', gap: 9,
                padding: '8px 10px', borderRadius: 8, marginBottom: 2,
                textDecoration: 'none', fontSize: 13, fontWeight: active ? 600 : 400,
                color: active ? 'var(--accent-tertiary)' : 'var(--text-secondary)',
                background: active ? 'rgba(139,92,246,0.1)' : 'transparent',
                transition: 'all 0.15s',
              }}
            >
              <Icon size={15} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Upload button */}
      <div style={{ padding: '4px 8px 8px' }}>
        <button
          className="btn-secondary"
          style={{ width: '100%', justifyContent: 'center', fontSize: 12, padding: '7px 12px' }}
          onClick={() => setShowUpload(!showUpload)}
          id="sidebar-upload-btn"
        >
          <Upload size={13} /> Upload PDF
        </button>
      </div>

      {/* Chat History */}
      {isChat && (
        <div style={{ flex: 1, overflowY: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: 4 }}>
          <button
            onClick={() => setShowHistory(!showHistory)}
            style={{
              width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '8px 14px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 11, color: 'var(--text-muted)', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.08em',
            }}
          >
            History
            {showHistory ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>

          {showHistory && (
            <div>
              {Object.entries(groups).map(([group, items]) =>
                items.length === 0 ? null : (
                  <div key={group}>
                    <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', padding: '6px 14px 2px', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                      {group}
                    </p>
                    {items.map(s => (
                      <SessionItem
                        key={s.id}
                        session={s}
                        active={activeSession?.id === s.id}
                        renamingId={renamingId}
                        renameVal={renameVal}
                        setRenameVal={setRenameVal}
                        onSelect={() => { setActiveSession(s); navigate('/chat') }}
                        onRename={() => startRename(s)}
                        onCommitRename={commitRename}
                        onCancelRename={() => setRenamingId(null)}
                        onDelete={() => removeSession(s.id)}
                        onPin={() => togglePin(s.id, s.is_pinned)}
                        onFavorite={() => toggleFavorite(s.id, s.is_favorite)}
                      />
                    ))}
                  </div>
                )
              )}
              {sessions.length === 0 && (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 14px' }}>
                  No chats yet. Start a new chat!
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Model indicator */}
      <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 7 }}>
        <Cpu size={12} color="var(--text-muted)" />
        <span style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedModel || 'gemma:2b'}
        </span>
      </div>

      {/* Upload Modal */}
      <AnimatePresence>
        {showUpload && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowUpload(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="glass-card" style={{ width: '100%', maxWidth: 480, padding: 24 }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, background: 'var(--gradient-text)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Upload PDF</h2>
                <button onClick={() => setShowUpload(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}><X size={20} /></button>
              </div>
              <UploadArea onUploadSuccess={() => setTimeout(() => setShowUpload(false), 1500)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SessionItem({ session, active, renamingId, renameVal, setRenameVal, onSelect, onRename, onCommitRename, onCancelRename, onDelete, onPin, onFavorite }) {
  const [hovered, setHovered] = useState(false)
  const isRenaming = renamingId === session.id

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '5px 8px 5px 14px', borderRadius: 7, margin: '1px 6px',
        background: active ? 'rgba(139,92,246,0.12)' : hovered ? 'var(--bg-card)' : 'transparent',
        cursor: 'pointer', transition: 'background 0.15s',
        borderLeft: active ? '2px solid var(--accent-primary)' : '2px solid transparent',
      }}
      onClick={!isRenaming ? onSelect : undefined}
    >
      {session.is_favorite && <Star size={9} color="#f59e0b" style={{ flexShrink: 0 }} />}
      {session.is_pinned && <Pin size={9} color="var(--accent-tertiary)" style={{ flexShrink: 0 }} />}

      {isRenaming ? (
        <input
          autoFocus
          value={renameVal}
          onChange={e => setRenameVal(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onCommitRename(); if (e.key === 'Escape') onCancelRename() }}
          onClick={e => e.stopPropagation()}
          style={{ flex: 1, background: 'var(--bg-input)', border: '1px solid var(--accent-primary)', borderRadius: 5, padding: '2px 6px', fontSize: 12, color: 'var(--text-primary)', outline: 'none' }}
        />
      ) : (
        <span style={{ flex: 1, fontSize: 12, color: active ? 'var(--text-primary)' : 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {session.title}
        </span>
      )}

      {hovered && !isRenaming && (
        <div style={{ display: 'flex', gap: 2, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          <IconBtn icon={Edit2} onClick={onRename} title="Rename" />
          <IconBtn icon={Trash2} onClick={onDelete} title="Delete" color="var(--error)" />
        </div>
      )}
      {isRenaming && (
        <div style={{ display: 'flex', gap: 2, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          <IconBtn icon={Check} onClick={onCommitRename} color="var(--success)" />
          <IconBtn icon={X} onClick={onCancelRename} />
        </div>
      )}
    </div>
  )
}

function IconBtn({ icon: Icon, onClick, title, color }) {
  return (
    <button
      onClick={onClick} title={title}
      style={{ background: 'none', border: 'none', cursor: 'pointer', color: color || 'var(--text-muted)', padding: 3, display: 'flex', borderRadius: 4, transition: 'color 0.15s' }}
      onMouseOver={e => !color && (e.currentTarget.style.color = 'var(--text-primary)')}
      onMouseOut={e => !color && (e.currentTarget.style.color = 'var(--text-muted)')}
    ><Icon size={12} /></button>
  )
}
