/**
 * StatusBadge.jsx — shows Ollama/DB online/offline status
 */
import React from 'react'
import { CheckCircle, XCircle, Loader } from 'lucide-react'

export default function StatusBadge({ ok, label, loading }) {
  if (loading) {
    return (
      <span className="badge badge-info" style={{ fontSize: '11px' }}>
        <Loader size={10} className="spin" /> {label}
      </span>
    )
  }
  return (
    <span className={`badge ${ok ? 'badge-success' : 'badge-error'}`} style={{ fontSize: '11px' }}>
      {ok ? <CheckCircle size={10} /> : <XCircle size={10} />}
      {label}
    </span>
  )
}
