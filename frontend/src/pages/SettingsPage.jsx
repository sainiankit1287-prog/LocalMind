/**
 * SettingsPage.jsx — model selection, RAG parameters, database management, system status
 */
import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Settings, Cpu, Database, Trash2, AlertTriangle, RefreshCw, CheckCircle, Sliders } from 'lucide-react'
import Sidebar from '../components/Sidebar'
import StatusBadge from '../components/StatusBadge'
import { useApp } from '../context/AppContext'
import { useHealth } from '../hooks/useHealth'
import { listDocuments, deleteDocument, resetDatabase, listModels } from '../services/api'
import ConfirmDialog from '../components/ConfirmDialog'

const FALLBACK_MODELS = [
  { name: 'gemma:2b', desc: 'Fast, good for most tasks (1.7GB)' },
  { name: 'gemma3:4b', desc: 'Balanced quality (2.5GB)' },
  { name: 'llama3.2', desc: 'Meta latest 3B (2.0GB)' },
  { name: 'qwen2.5', desc: 'Alibaba multilingual (1.5GB)' },
  { name: 'mistral', desc: 'High quality, higher VRAM (4.1GB)' },
  { name: 'phi3', desc: 'Microsoft small model (2.3GB)' },
  { name: 'deepseek-r1:1.5b', desc: 'Reasoning model (1.1GB)' },
]

export default function SettingsPage() {
  const { selectedModel, setSelectedModel, backendUrl, setBackendUrl, settings, updateSetting } = useApp()
  const { health, loading, refetch } = useHealth(0)
  const [documents, setDocuments] = useState([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [ollamaModels, setOllamaModels] = useState([])
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [resetConfirm, setResetConfirm] = useState(false)
  const [message, setMessage] = useState(null)
  const [urlInput, setUrlInput] = useState(backendUrl)

  const showMsg = (text, type = 'success') => {
    setMessage({ text, type })
    setTimeout(() => setMessage(null), 4000)
  }

  const loadDocs = async () => {
    setDocsLoading(true)
    try {
      const { data } = await listDocuments()
      setDocuments(data.documents || [])
    } catch { showMsg('Failed to load documents.', 'error') }
    finally { setDocsLoading(false) }
  }

  const loadModels = async () => {
    try {
      const { data } = await listModels()
      if (data.models?.length > 0) setOllamaModels(data.models.map(m => ({ name: m.name, desc: `${m.family || ''} · ${m.size ? (m.size / 1e9).toFixed(1) + 'GB' : '?'}`.trim() })))
    } catch { /* Use fallback */ }
  }

  useEffect(() => { loadDocs(); loadModels() }, [])

  const displayModels = ollamaModels.length > 0 ? ollamaModels : FALLBACK_MODELS

  const handleDeleteDoc = async () => {
    if (!deleteTarget) return
    try {
      await deleteDocument(deleteTarget)
      showMsg(`Deleted "${deleteTarget}" successfully.`)
      loadDocs()
    } catch (e) {
      showMsg(e.response?.data?.detail || 'Delete failed.', 'error')
    }
    setDeleteTarget(null)
  }

  const handleReset = async () => {
    try {
      await resetDatabase()
      showMsg('All documents cleared. Vector database reset.')
      setDocuments([])
    } catch { showMsg('Reset failed.', 'error') }
    setResetConfirm(false)
  }

  const handleSaveUrl = () => {
    setBackendUrl(urlInput)
    showMsg('Backend URL saved.')
  }

  const Section = ({ title, icon: Icon, children, danger }) => (
    <div className="glass-card" style={{ padding: 24, marginBottom: 20, border: danger ? '1px solid rgba(239,68,68,0.3)' : undefined }}>
      {(title || Icon) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
          {Icon && <Icon size={16} color={danger ? 'var(--error)' : 'var(--accent-primary)'} />}
          {title && <h2 style={{ fontSize: 16, fontWeight: 700, color: danger ? 'var(--error)' : undefined }}>{title}</h2>}
        </div>
      )}
      {children}
    </div>
  )

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-primary)' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '32px 24px' }}>
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Settings size={19} color="var(--accent-primary)" />
              </div>
              <h1 style={{ fontSize: 26, fontWeight: 800 }}>Settings</h1>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Configure your local AI assistant.</p>
          </motion.div>

          {/* Toast */}
          {message && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              style={{
                background: message.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)',
                border: `1px solid ${message.type === 'error' ? 'rgba(239,68,68,0.25)' : 'rgba(16,185,129,0.25)'}`,
                borderRadius: 10, padding: '11px 16px', marginBottom: 16,
                display: 'flex', alignItems: 'center', gap: 8,
                color: message.type === 'error' ? 'var(--error)' : 'var(--success)', fontSize: 13,
              }}
            >
              <CheckCircle size={14} /> {message.text}
            </motion.div>
          )}

          {/* System Status */}
          <Section title="System Status" icon={RefreshCw}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -36, marginBottom: 12 }}>
              <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={refetch}>
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <StatusBadge ok={health?.backend} label="Backend" loading={loading} />
              <StatusBadge ok={health?.ollama} label="Ollama" loading={loading} />
              <StatusBadge ok={health?.vector_db} label={`ChromaDB · ${health?.vector_db_count || 0} chunks`} loading={loading} />
            </div>
            {health?.message && <p style={{ marginTop: 12, fontSize: 12, color: 'var(--text-muted)' }}>{health.message}</p>}
          </Section>

          {/* Model Selection */}
          <Section title="Ollama Model" icon={Cpu}>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>
              {ollamaModels.length > 0
                ? `${ollamaModels.length} model${ollamaModels.length !== 1 ? 's' : ''} detected from Ollama.`
                : 'Showing common models. Run '}
              {ollamaModels.length === 0 && <code style={{ background: 'var(--bg-input)', padding: '1px 6px', borderRadius: 4, fontSize: 12 }}>ollama pull &lt;model&gt;</code>}
              {ollamaModels.length === 0 && ' to install.'}
            </p>
            <div style={{ display: 'grid', gap: 7 }}>
              {displayModels.map(({ name, desc }) => (
                <label
                  key={name}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
                    border: `1px solid ${selectedModel === name ? 'rgba(139,92,246,0.5)' : 'var(--border-color)'}`,
                    background: selectedModel === name ? 'rgba(139,92,246,0.07)' : 'var(--bg-card)',
                    transition: 'all 0.18s',
                  }}
                >
                  <input
                    type="radio" name="model" value={name}
                    checked={selectedModel === name}
                    onChange={() => setSelectedModel(name)}
                    style={{ accentColor: 'var(--accent-primary)' }}
                    id={`model-${name}`}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: selectedModel === name ? 'var(--accent-tertiary)' : 'var(--text-primary)' }}>{name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </Section>

          {/* RAG Parameters */}
          <Section title="RAG Parameters" icon={Sliders}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {[
                { key: 'top_k', label: 'Retrieval Top-K', min: 1, max: 20, defaultVal: 5, desc: 'Chunks retrieved per query' },
                { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1, defaultVal: 0.1, desc: 'Response creativity (lower = more focused)' },
                { key: 'chunk_size', label: 'Chunk Size', min: 200, max: 4000, step: 100, defaultVal: 1000, desc: 'Characters per chunk (affects re-embed)' },
                { key: 'chunk_overlap', label: 'Chunk Overlap', min: 0, max: 800, step: 50, defaultVal: 200, desc: 'Overlap between consecutive chunks' },
              ].map(({ key, label, min, max, step = 1, defaultVal, desc }) => (
                <div key={key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <label htmlFor={`setting-${key}`} style={{ fontSize: 13, fontWeight: 600 }}>{label}</label>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-tertiary)' }}>
                      {settings[key] ?? defaultVal}
                    </span>
                  </div>
                  <input
                    id={`setting-${key}`}
                    type="range"
                    min={min} max={max} step={step}
                    value={settings[key] ?? defaultVal}
                    onChange={e => updateSetting(key, parseFloat(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                  />
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{desc}</p>
                </div>
              ))}
            </div>
          </Section>

          {/* Backend URL */}
          <Section title="Backend URL">
            <div style={{ display: 'flex', gap: 10 }}>
              <input className="input-field" value={urlInput} onChange={e => setUrlInput(e.target.value)} placeholder="http://localhost:8000" id="backend-url-input" />
              <button className="btn-primary" style={{ flexShrink: 0, padding: '10px 20px' }} onClick={handleSaveUrl} id="save-url-btn">Save</button>
            </div>
          </Section>

          {/* Indexed Documents */}
          <Section title="Indexed Documents" icon={Database}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: -30, marginBottom: 14 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 6, padding: '2px 8px' }}>
                {documents.length} files
              </span>
            </div>
            {docsLoading ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading…</p>
            ) : documents.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: 13 }}>No documents indexed yet. Upload a PDF to get started.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {documents.map(doc => (
                  <div key={doc.filename} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 13px', background: 'var(--bg-input)', borderRadius: 10, border: '1px solid var(--border-color)' }}>
                    <div>
                      <p style={{ fontWeight: 500, fontSize: 13, marginBottom: 2 }}>{doc.filename}</p>
                      <p style={{ color: 'var(--text-muted)', fontSize: 11 }}>{doc.chunks} chunks</p>
                    </div>
                    <button className="btn-secondary" style={{ padding: '5px 10px', fontSize: 12, color: 'var(--error)' }} onClick={() => setDeleteTarget(doc.filename)} id={`delete-${doc.filename}`}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>

          {/* Danger Zone */}
          <Section title="Danger Zone" icon={AlertTriangle} danger>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>Permanently delete all indexed documents and reset the vector database. This cannot be undone.</p>
            <button className="btn-danger" onClick={() => setResetConfirm(true)} id="reset-db-btn">
              <Trash2 size={14} /> Reset Vector Database
            </button>
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete "${deleteTarget}"?`}
        description="This will permanently remove the document and all its chunks from the vector database."
        confirmLabel="Delete Document"
        onConfirm={handleDeleteDoc}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={resetConfirm}
        title="Reset Entire Database?"
        description="This will delete ALL documents, ALL chunks, and the entire vector index. This is irreversible."
        confirmLabel="Yes, Delete Everything"
        onConfirm={handleReset}
        onCancel={() => setResetConfirm(false)}
      />
    </div>
  )
}
