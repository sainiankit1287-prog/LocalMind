/**
 * DocumentsPage.jsx — Full document management with rich CRUD
 */
import React, { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FileText, Search, Upload, Trash2, RotateCcw, Eye,
  Edit2, Check, X, Calendar, HardDrive, Layers, Cpu,
  ChevronDown, SortAsc, Grid, List, RefreshCw, AlertCircle,
} from 'lucide-react'
import Sidebar from '../components/Sidebar'
import ConfirmDialog from '../components/ConfirmDialog'
import UploadArea from '../components/UploadArea'
import { useDocuments } from '../hooks/useDocuments'
import { getPreviewUrl } from '../services/api'

const STATUS_COLORS = {
  ready: ['#10b981', 'rgba(16,185,129,0.1)'],
  reembedding: ['#f59e0b', 'rgba(245,158,11,0.1)'],
  error: ['#ef4444', 'rgba(239,68,68,0.1)'],
  processing: ['#3b82f6', 'rgba(59,130,246,0.1)'],
}

function formatSize(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function formatDate(ts) {
  if (!ts) return '—'
  return new Date(ts + 'Z').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function StatusBadge({ status }) {
  const [color, bg] = STATUS_COLORS[status] || ['#a0a0c0', 'rgba(160,160,192,0.1)']
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 6,
      color, background: bg, border: `1px solid ${color}40`,
    }}>
      {status === 'reembedding' && <span className="spin" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', border: `2px solid ${color}`, borderTopColor: 'transparent' }} />}
      {status}
    </span>
  )
}

function DocumentCard({ doc, onDelete, onRename, onReembed, onPreview, viewMode }) {
  const [renamingVal, setRenamingVal] = useState('')
  const [isRenaming, setIsRenaming] = useState(false)
  const inputRef = useRef()

  const startRename = (e) => {
    e.stopPropagation()
    setRenamingVal(doc.filename.replace('.pdf', ''))
    setIsRenaming(true)
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  const commitRename = async () => {
    const newName = renamingVal.trim()
    if (newName && newName + '.pdf' !== doc.filename) {
      await onRename(doc.filename, newName + '.pdf')
    }
    setIsRenaming(false)
  }

  if (viewMode === 'list') {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        className="glass-card"
        style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}
      >
        <div style={{ width: 36, height: 36, borderRadius: 8, background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <FileText size={16} color="var(--accent-primary)" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.filename}</p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{formatDate(doc.upload_timestamp)} · {formatSize(doc.file_size_bytes)} · {doc.total_pages}p · {doc.total_chunks} chunks</p>
        </div>
        <StatusBadge status={doc.status} />
        <div style={{ display: 'flex', gap: 6 }}>
          <ActionBtn icon={Eye} title="Preview" onClick={() => onPreview(doc.filename)} />
          <ActionBtn icon={Edit2} title="Rename" onClick={startRename} />
          <ActionBtn icon={RotateCcw} title="Re-embed" onClick={() => onReembed(doc.filename)} />
          <ActionBtn icon={Trash2} title="Delete" onClick={() => onDelete(doc)} color="var(--error)" />
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card"
      style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <FileText size={18} color="var(--accent-primary)" />
          </div>
          <div style={{ minWidth: 0 }}>
            {isRenaming ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input
                  ref={inputRef}
                  value={renamingVal}
                  onChange={e => setRenamingVal(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setIsRenaming(false) }}
                  style={{ fontSize: 13, fontWeight: 600, background: 'var(--bg-input)', border: '1px solid var(--accent-primary)', borderRadius: 6, padding: '2px 6px', color: 'var(--text-primary)', outline: 'none', width: '100%' }}
                />
                <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>.pdf</span>
                <button onClick={commitRename} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--success)', display: 'flex' }}><Check size={14} /></button>
                <button onClick={() => setIsRenaming(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}><X size={14} /></button>
              </div>
            ) : (
              <p style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.filename}>
                {doc.filename}
              </p>
            )}
            <StatusBadge status={doc.status} />
          </div>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {[
          { icon: Calendar, label: 'Uploaded', val: formatDate(doc.upload_timestamp) },
          { icon: HardDrive, label: 'Size', val: formatSize(doc.file_size_bytes) },
          { icon: FileText, label: 'Pages', val: doc.total_pages || '—' },
          { icon: Layers, label: 'Chunks', val: doc.total_chunks || '—' },
        ].map(({ icon: Icon, label, val }) => (
          <div key={label} style={{ background: 'var(--bg-input)', borderRadius: 8, padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
              <Icon size={11} color="var(--text-muted)" />
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
            </div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{val}</p>
          </div>
        ))}
      </div>

      {/* Embed model */}
      {doc.embedding_model && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Cpu size={11} color="var(--text-muted)" />
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{doc.embedding_model}</span>
        </div>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center', fontSize: 12, padding: '7px 10px' }} onClick={() => onPreview(doc.filename)}>
          <Eye size={13} /> Preview
        </button>
        <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center', fontSize: 12, padding: '7px 10px' }} onClick={startRename}>
          <Edit2 size={13} /> Rename
        </button>
        <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center', fontSize: 12, padding: '7px 10px' }} onClick={() => onReembed(doc.filename)}
          disabled={doc.status === 'reembedding'}>
          <RotateCcw size={13} /> Re-embed
        </button>
        <button className="btn-danger" style={{ flex: 1, justifyContent: 'center', fontSize: 12, padding: '7px 10px' }} onClick={() => onDelete(doc)}>
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </motion.div>
  )
}

function ActionBtn({ icon: Icon, onClick, title, color }) {
  return (
    <button onClick={onClick} title={title} style={{
      background: 'none', border: 'none', cursor: 'pointer',
      color: color || 'var(--text-muted)', padding: 6, borderRadius: 6,
      display: 'flex', transition: 'all 0.15s',
    }}
    onMouseOver={e => e.currentTarget.style.background = 'var(--bg-card-hover)'}
    onMouseOut={e => e.currentTarget.style.background = 'none'}
    ><Icon size={14} /></button>
  )
}

export default function DocumentsPage() {
  const { documents, loading, error, fetchDocuments, removeDocument, reembed, rename } = useDocuments()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('date')
  const [viewMode, setViewMode] = useState('grid')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [previewFilename, setPreviewFilename] = useState(null)
  const [showUpload, setShowUpload] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (text, type = 'success') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3500)
  }

  const filtered = documents
    .filter(d => d.filename.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'date') return new Date(b.upload_timestamp) - new Date(a.upload_timestamp)
      if (sort === 'name') return a.filename.localeCompare(b.filename)
      if (sort === 'size') return (b.file_size_bytes || 0) - (a.file_size_bytes || 0)
      if (sort === 'chunks') return (b.total_chunks || 0) - (a.total_chunks || 0)
      return 0
    })

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await removeDocument(deleteTarget.filename)
      showToast(`Deleted "${deleteTarget.filename}" successfully.`)
    } catch {
      showToast('Delete failed.', 'error')
    }
    setDeleteTarget(null)
  }

  const handleReembed = async (filename) => {
    try {
      showToast(`Re-embedding "${filename}"...`)
      await reembed(filename)
      showToast(`Re-embedded "${filename}" successfully.`)
    } catch {
      showToast('Re-embed failed.', 'error')
    }
  }

  const handleRename = async (old, newName) => {
    try {
      await rename(old, newName)
      showToast(`Renamed to "${newName}".`)
    } catch {
      showToast('Rename failed.', 'error')
    }
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>
        {/* Header */}
        <div style={{ padding: '20px 28px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>Documents</h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                {documents.length} document{documents.length !== 1 ? 's' : ''} · {documents.reduce((s, d) => s + (d.total_chunks || 0), 0)} total chunks
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-secondary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={fetchDocuments}>
                <RefreshCw size={13} /> Refresh
              </button>
              <button className="btn-primary" style={{ padding: '8px 16px', fontSize: 13 }} onClick={() => setShowUpload(!showUpload)} id="docs-upload-btn">
                <Upload size={14} /> Upload PDF
              </button>
            </div>
          </div>

          {/* Upload Zone */}
          <AnimatePresence>
            {showUpload && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden', marginBottom: 16 }}>
                <div className="glass-card" style={{ padding: 20 }}>
                  <UploadArea onUploadSuccess={() => { setShowUpload(false); fetchDocuments() }} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Controls */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200, position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="input-field"
                placeholder="Search documents…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ paddingLeft: 36 }}
              />
            </div>
            <select
              value={sort}
              onChange={e => setSort(e.target.value)}
              className="input-field"
              style={{ width: 140 }}
            >
              <option value="date">Sort: Date</option>
              <option value="name">Sort: Name</option>
              <option value="size">Sort: Size</option>
              <option value="chunks">Sort: Chunks</option>
            </select>
            <div style={{ display: 'flex', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, overflow: 'hidden' }}>
              {[{ v: 'grid', icon: Grid }, { v: 'list', icon: List }].map(({ v, icon: Icon }) => (
                <button key={v} onClick={() => setViewMode(v)} style={{
                  padding: '8px 12px', background: viewMode === v ? 'rgba(139,92,246,0.15)' : 'none',
                  border: 'none', cursor: 'pointer', color: viewMode === v ? 'var(--accent-tertiary)' : 'var(--text-muted)',
                  display: 'flex', transition: 'all 0.15s',
                }}><Icon size={15} /></button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 28px 28px' }}>
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill,minmax(300px,1fr))' : '1fr', gap: 16 }}>
              {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: viewMode === 'grid' ? 260 : 64, borderRadius: 16 }} />)}
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: 60 }}>
              <AlertCircle size={40} color="var(--error)" style={{ margin: '0 auto 12px' }} />
              <p style={{ color: 'var(--error)', marginBottom: 16 }}>Failed to load documents</p>
              <button className="btn-secondary" onClick={fetchDocuments}>Retry</button>
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 80 }}>
              <FileText size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px', opacity: 0.4 }} />
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
                {search ? 'No matching documents' : 'No documents yet'}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24 }}>
                {search ? 'Try a different search term.' : 'Upload a PDF to get started.'}
              </p>
              {!search && (
                <button className="btn-primary" onClick={() => setShowUpload(true)}>
                  <Upload size={15} /> Upload Your First PDF
                </button>
              )}
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill,minmax(300px,1fr))' : '1fr',
              gap: 16,
            }}>
              {filtered.map(doc => (
                <DocumentCard
                  key={doc.id || doc.filename}
                  doc={doc}
                  viewMode={viewMode}
                  onDelete={setDeleteTarget}
                  onRename={handleRename}
                  onReembed={handleReembed}
                  onPreview={setPreviewFilename}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete "${deleteTarget?.filename}"?`}
        description="This will permanently remove the document, all its chunks, embeddings, and vector database entries. No orphaned data will remain."
        confirmLabel="Delete Document"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* PDF Preview Modal */}
      <AnimatePresence>
        {previewFilename && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewFilename(null)}
            style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              style={{ width: '100%', maxWidth: 900, height: '85vh', display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'white' }}>{previewFilename}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={getPreviewUrl(previewFilename)} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ fontSize: 12, padding: '6px 12px' }}>Open in Tab</a>
                  <button onClick={() => setPreviewFilename(null)} className="btn-secondary" style={{ fontSize: 12, padding: '6px 12px' }}><X size={14} /></button>
                </div>
              </div>
              <iframe
                src={getPreviewUrl(previewFilename)}
                style={{ flex: 1, border: 'none', borderRadius: 12, background: 'white' }}
                title={previewFilename}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            style={{
              position: 'fixed', bottom: 28, right: 28, zIndex: 999,
              background: toast.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
              border: `1px solid ${toast.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
              color: toast.type === 'error' ? 'var(--error)' : 'var(--success)',
              borderRadius: 12, padding: '12px 18px', fontSize: 13, fontWeight: 500,
              backdropFilter: 'blur(12px)',
            }}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
