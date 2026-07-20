/**
 * AnalyticsPage.jsx — Statistics dashboard
 */
import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  FileText, Layers, MessageSquare, HardDrive,
  TrendingUp, Database, Cpu, RefreshCw, BarChart2,
} from 'lucide-react'
import Sidebar from '../components/Sidebar'
import { getAnalytics } from '../services/api'

function formatSize(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function KpiCard({ icon: Icon, label, value, sub, color = 'var(--accent-primary)', delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="glass-card"
      style={{ padding: 24 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: `${color}18`, border: `1px solid ${color}35`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={20} color={color} />
        </div>
        <TrendingUp size={14} color="var(--text-muted)" />
      </div>
      <p style={{ fontSize: 32, fontWeight: 800, marginBottom: 4, lineHeight: 1 }}>{value}</p>
      <p style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 4 }}>{label}</p>
      {sub && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sub}</p>}
    </motion.div>
  )
}

function SimpleBar({ label, value, max, color = 'var(--accent-primary)' }) {
  const pct = max > 0 ? Math.max(4, (value / max) * 100) : 4
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', flexShrink: 0, marginLeft: 8 }}>{value}</span>
      </div>
      <div className="progress-bar">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          style={{ height: '100%', background: color, borderRadius: 2 }}
        />
      </div>
    </div>
  )
}

export default function AnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchData = async () => {
    setLoading(true)
    try {
      const { data: d } = await getAnalytics()
      setData(d)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])

  const kpis = data ? [
    { icon: FileText, label: 'Total Documents', value: data.total_documents, sub: `${data.total_pages || 0} pages total`, color: '#8b5cf6' },
    { icon: Layers, label: 'Total Chunks', value: data.total_chunks, sub: 'Vector embeddings stored', color: '#6366f1' },
    { icon: MessageSquare, label: 'Chat Sessions', value: data.total_sessions, sub: `${data.total_messages} messages total`, color: '#10b981' },
    { icon: TrendingUp, label: 'Messages Today', value: data.messages_today, sub: 'Since midnight UTC', color: '#f59e0b' },
    { icon: HardDrive, label: 'Storage Used', value: formatSize(data.total_size_bytes), sub: 'PDF files total', color: '#3b82f6' },
    { icon: Database, label: 'Embed Models', value: data.embedding_models?.length || 0, sub: data.embedding_models?.map(m => m.embedding_model).join(', ') || '—', color: '#ec4899' },
  ] : []

  const maxTopDoc = Math.max(...(data?.top_documents?.map(d => d.mention_count) || [1]))
  const maxEmbedModel = Math.max(...(data?.embedding_models?.map(m => m.count) || [1]))

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>
        {/* Header */}
        <div style={{ padding: '20px 28px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>Analytics</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>System statistics and usage overview</p>
          </div>
          <button className="btn-secondary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={fetchData}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 28 }}>
          {loading ? (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 16, marginBottom: 24 }}>
                {[1,2,3,4,5,6].map(i => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 16 }} />)}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {[1,2].map(i => <div key={i} className="skeleton" style={{ height: 260, borderRadius: 16 }} />)}
              </div>
            </div>
          ) : !data ? (
            <div style={{ textAlign: 'center', padding: 80 }}>
              <BarChart2 size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px', opacity: 0.4 }} />
              <h3 style={{ fontSize: 18, fontWeight: 600 }}>No analytics data yet</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Start chatting and uploading documents to see stats.</p>
            </div>
          ) : (
            <>
              {/* KPI Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 16, marginBottom: 24 }}>
                {kpis.map((k, i) => <KpiCard key={k.label} {...k} delay={i * 0.05} />)}
              </div>

              {/* Charts Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 16 }}>
                {/* Top Documents */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 }}
                  className="glass-card"
                  style={{ padding: 24 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FileText size={17} color="var(--accent-primary)" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700 }}>Most Referenced</h3>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Top cited documents</p>
                    </div>
                  </div>
                  {data.top_documents?.length > 0 ? (
                    data.top_documents.map((d, i) => (
                      <SimpleBar
                        key={d.filename}
                        label={d.filename}
                        value={d.mention_count}
                        max={maxTopDoc}
                        color={['#8b5cf6', '#6366f1', '#3b82f6', '#10b981', '#f59e0b'][i % 5]}
                      />
                    ))
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No citation data yet</p>
                  )}
                </motion.div>

                {/* Embedding Models */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.42 }}
                  className="glass-card"
                  style={{ padding: 24 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Cpu size={17} color="#6366f1" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700 }}>Embedding Models</h3>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Documents per model</p>
                    </div>
                  </div>
                  {data.embedding_models?.length > 0 ? (
                    data.embedding_models.map((m, i) => (
                      <SimpleBar
                        key={m.embedding_model}
                        label={m.embedding_model}
                        value={m.count}
                        max={maxEmbedModel}
                        color={['#6366f1', '#8b5cf6', '#10b981'][i % 3]}
                      />
                    ))
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No model data yet</p>
                  )}
                </motion.div>

                {/* Summary Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.49 }}
                  className="glass-card"
                  style={{ padding: 24 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Database size={17} color="#10b981" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700 }}>System Summary</h3>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>At a glance</p>
                    </div>
                  </div>
                  {[
                    ['Total Pages Indexed', data.total_pages || 0],
                    ['Avg Chunks/Document', data.total_documents > 0 ? Math.round(data.total_chunks / data.total_documents) : 0],
                    ['Total Messages', data.total_messages || 0],
                    ['Storage Used', formatSize(data.total_size_bytes)],
                  ].map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-color)' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{k}</span>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{v}</span>
                    </div>
                  ))}
                </motion.div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
