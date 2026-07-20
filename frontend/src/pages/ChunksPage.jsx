/**
 * ChunksPage.jsx — Professional chunk management interface
 */
import React, { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Layers, Search, Trash2, Copy, Check, ChevronLeft, ChevronRight,
  RefreshCw, Hash, Edit3, RotateCcw, X, Save, Eye,
} from 'lucide-react'
import Sidebar from '../components/Sidebar'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  listChunks, deleteChunk, listDocumentsDetail,
  updateChunk, reembedChunk,
} from '../services/api'

function truncate(text, len = 180) {
  if (!text) return ''
  return text.length > len ? text.slice(0, len) + '…' : text
}

function formatDate(ts) {
  if (!ts) return '—'
  return new Date(ts + (ts.endsWith('Z') ? '' : 'Z')).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

function StatusBadge({ status }) {
  const ok = status === 'embedded'
  return (
    <span style={{
      fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
      padding: '2px 7px', borderRadius: 5,
      background: ok ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
      color: ok ? 'var(--success)' : '#f59e0b',
      border: `1px solid ${ok ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
    }}>
      {status || 'unknown'}
    </span>
  )
}

function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = (e) => {
    e.stopPropagation()
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} title="Copy text" style={{
      background: 'none', border: 'none', cursor: 'pointer',
      color: copied ? 'var(--success)' : 'var(--text-muted)', padding: 5,
      borderRadius: 6, display: 'flex',
    }}>
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}

function ChunkRow({ chunk, onDelete, onReembed, onSaveEdit, expanded, onToggle, editing, onEdit, onCancelEdit, editContent, setEditContent, actionLoading }) {
  return (
    <motion.div layout className="glass-card" style={{ marginBottom: 8, overflow: 'hidden' }}>
      <div
        style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
        onClick={onToggle}
      >
        <div style={{
          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
          background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Hash size={14} color="var(--accent-primary)" />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-tertiary)', fontFamily: 'JetBrains Mono, monospace' }}>
              #{chunk.chunk_index}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-input)', padding: '1px 6px', borderRadius: 4 }}>
              {chunk.document_filename || '—'}
            </span>
            {chunk.page_number >= 0 && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>p.{Number(chunk.page_number) + 1}</span>
            )}
            <StatusBadge status={chunk.embedding_status} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
              {chunk.content_length} chars · {chunk.token_count || '~'} tokens · {formatDate(chunk.created_at)}
            </span>
          </div>
          <p style={{
            fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5,
            overflow: 'hidden', textOverflow: 'ellipsis',
            whiteSpace: expanded && !editing ? 'normal' : 'nowrap',
          }}>
            {expanded && !editing ? chunk.content : truncate(chunk.content, 120)}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          <button onClick={onToggle} title="View" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 5 }}>
            <Eye size={13} />
          </button>
          <CopyBtn text={chunk.content} />
          <button onClick={onEdit} title="Edit" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 5 }}>
            <Edit3 size={13} />
          </button>
          <button
            onClick={onReembed}
            disabled={actionLoading}
            title="Re-embed"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-tertiary)', padding: 5, opacity: actionLoading ? 0.5 : 1 }}
          >
            <RotateCcw size={13} />
          </button>
          <button onClick={() => onDelete(chunk)} title="Delete" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error)', padding: 5 }}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {(expanded || editing) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--border-color)', paddingTop: 12 }}>
              {editing ? (
                <>
                  <textarea
                    className="input-field"
                    value={editContent}
                    onChange={e => setEditContent(e.target.value)}
                    rows={8}
                    style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.6 }}
                  />
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn-primary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={onSaveEdit} disabled={actionLoading}>
                      <Save size={13} /> Save & Re-embed
                    </button>
                    <button className="btn-secondary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={onCancelEdit}>
                      <X size={13} /> Cancel
                    </button>
                  </div>
                </>
              ) : (
                <div style={{
                  background: 'var(--bg-input)', borderRadius: 10, padding: 14,
                  fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)',
                  whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                }}>
                  {chunk.content}
                </div>
              )}
              <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
                {[
                  ['Chunk ID', chunk.id],
                  ['Document ID', chunk.document_id],
                  ['Embedding Model', chunk.embedding_model || '—'],
                  ['Characters', chunk.content_length],
                  ['Tokens', chunk.token_count || '—'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 2 }}>{k}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace', wordBreak: 'break-all' }}>{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function ChunksPage() {
  const [chunks, setChunks] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [docFilter, setDocFilter] = useState('')
  const [pageFilter, setPageFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortBy, setSortBy] = useState('chunk_index')
  const [sortOrder, setSortOrder] = useState('asc')
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editContent, setEditContent] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [toast, setToast] = useState(null)
  const PAGE_SIZE = 30

  const showToast = (text, type = 'success') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchChunks = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, page_size: PAGE_SIZE, sort_by: sortBy, sort_order: sortOrder }
      if (search) params.search = search
      if (docFilter) params.document_id = docFilter
      if (pageFilter !== '') params.page_number = parseInt(pageFilter, 10)
      if (statusFilter) params.embedding_status = statusFilter
      const { data } = await listChunks(params)
      setChunks(data.chunks || [])
      setTotal(data.total || 0)
      setTotalPages(data.total_pages || 1)
    } catch (e) {
      console.error(e)
      showToast('Failed to load chunks.', 'error')
    } finally {
      setLoading(false)
    }
  }, [page, search, docFilter, pageFilter, statusFilter, sortBy, sortOrder])

  useEffect(() => { fetchChunks() }, [fetchChunks])

  useEffect(() => {
    listDocumentsDetail()
      .then(({ data }) => setDocuments(data.documents || []))
      .catch(() => {})
  }, [])

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteChunk(deleteTarget.id)
      setChunks(prev => prev.filter(c => c.id !== deleteTarget.id))
      setTotal(t => Math.max(0, t - 1))
      if (expandedId === deleteTarget.id) setExpandedId(null)
      showToast('Chunk deleted from vector store and database.')
    } catch {
      showToast('Delete failed.', 'error')
    }
    setDeleteTarget(null)
  }

  const handleReembed = async (chunk) => {
    setActionLoading(true)
    try {
      await reembedChunk(chunk.id)
      showToast(`Chunk #${chunk.chunk_index} re-embedded.`)
      fetchChunks()
    } catch {
      showToast('Re-embed failed.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSaveEdit = async (chunk) => {
    if (!editContent.trim()) {
      showToast('Content cannot be empty.', 'error')
      return
    }
    setActionLoading(true)
    try {
      const { data } = await updateChunk(chunk.id, editContent)
      setChunks(prev => prev.map(c => c.id === chunk.id ? { ...c, ...data } : c))
      setEditingId(null)
      showToast('Chunk updated and re-embedded.')
    } catch {
      showToast('Save failed.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const startEdit = (chunk) => {
    setEditingId(chunk.id)
    setEditContent(chunk.content)
    setExpandedId(chunk.id)
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>
        <div style={{ padding: '20px 28px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>Chunk Management</h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                {total} chunks · view, edit, re-embed, or delete individual chunks
              </p>
            </div>
            <button className="btn-secondary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={fetchChunks}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 180, position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="input-field"
                placeholder="Search content…"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
                style={{ paddingLeft: 36 }}
              />
            </div>
            <select value={docFilter} onChange={e => { setDocFilter(e.target.value); setPage(1) }} className="input-field" style={{ width: 180 }}>
              <option value="">All Documents</option>
              {documents.map(d => (
                <option key={d.id} value={d.id}>{d.filename}</option>
              ))}
            </select>
            <input
              className="input-field"
              placeholder="Page #"
              type="number"
              min={0}
              value={pageFilter}
              onChange={e => { setPageFilter(e.target.value); setPage(1) }}
              style={{ width: 90 }}
            />
            <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }} className="input-field" style={{ width: 140 }}>
              <option value="">All Status</option>
              <option value="embedded">Embedded</option>
              <option value="pending">Pending</option>
              <option value="error">Error</option>
            </select>
            <select value={`${sortBy}:${sortOrder}`} onChange={e => { const [s, o] = e.target.value.split(':'); setSortBy(s); setSortOrder(o); setPage(1) }} className="input-field" style={{ width: 160 }}>
              <option value="chunk_index:asc">Chunk # ↑</option>
              <option value="chunk_index:desc">Chunk # ↓</option>
              <option value="page:asc">Page ↑</option>
              <option value="page:desc">Page ↓</option>
              <option value="date:desc">Newest</option>
              <option value="date:asc">Oldest</option>
              <option value="length:desc">Longest</option>
            </select>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '0 28px 28px' }}>
          {loading ? (
            <div>{[1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton" style={{ height: 72, borderRadius: 12, marginBottom: 8 }} />)}</div>
          ) : chunks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 80 }}>
              <Layers size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px', opacity: 0.4 }} />
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>No chunks found</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                {search || docFilter ? 'Try adjusting your filters.' : 'Upload a PDF to generate chunks.'}
              </p>
            </div>
          ) : (
            <>
              {chunks.map(chunk => (
                <ChunkRow
                  key={chunk.id}
                  chunk={chunk}
                  expanded={expandedId === chunk.id}
                  editing={editingId === chunk.id}
                  editContent={editContent}
                  setEditContent={setEditContent}
                  actionLoading={actionLoading}
                  onToggle={() => setExpandedId(expandedId === chunk.id ? null : chunk.id)}
                  onEdit={() => startEdit(chunk)}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={() => handleSaveEdit(chunk)}
                  onReembed={() => handleReembed(chunk)}
                  onDelete={setDeleteTarget}
                />
              ))}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 20 }}>
                <button className="btn-secondary" style={{ padding: '7px 14px', fontSize: 13 }} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                  <ChevronLeft size={14} /> Prev
                </button>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Page {page} of {totalPages}</span>
                <button className="btn-secondary" style={{ padding: '7px 14px', fontSize: 13 }} disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this chunk?"
        description={`Chunk #${deleteTarget?.chunk_index} from "${deleteTarget?.document_filename}" will be permanently removed from the vector store, database, and caches.`}
        confirmLabel="Delete Chunk"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }}
            style={{
              position: 'fixed', bottom: 28, right: 28, zIndex: 999,
              background: toast.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
              border: `1px solid ${toast.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
              color: toast.type === 'error' ? 'var(--error)' : 'var(--success)',
              borderRadius: 12, padding: '12px 18px', fontSize: 13, backdropFilter: 'blur(12px)',
            }}
          >{toast.text}</motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
