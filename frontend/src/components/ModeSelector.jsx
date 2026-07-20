/**
 * ModeSelector.jsx — Normal / RAG / Auto chat mode switcher
 */
import React from 'react'
import { Cpu, FileSearch, Zap } from 'lucide-react'

const MODES = [
  { value: 'normal', label: 'Normal', icon: Cpu, desc: 'Direct AI chat' },
  { value: 'rag', label: 'RAG', icon: FileSearch, desc: 'Document search' },
  { value: 'auto', label: 'Auto', icon: Zap, desc: 'Smart detection' },
]

export default function ModeSelector({ value, onChange, compact = false }) {
  return (
    <div style={{
      display: 'inline-flex',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderRadius: 12, padding: 3, gap: 2,
    }}>
      {MODES.map(({ value: v, label, icon: Icon, desc }) => {
        const active = value === v
        return (
          <button
            key={v}
            onClick={() => onChange(v)}
            title={desc}
            style={{
              display: 'flex', alignItems: 'center', gap: compact ? 0 : 5,
              padding: compact ? '5px 8px' : '6px 12px',
              borderRadius: 9, border: 'none', cursor: 'pointer',
              fontWeight: 600, fontSize: compact ? 11 : 12,
              transition: 'all 0.18s',
              background: active ? 'var(--gradient-accent)' : 'transparent',
              color: active ? 'white' : 'var(--text-muted)',
              boxShadow: active ? '0 2px 8px rgba(139,92,246,0.35)' : 'none',
            }}
          >
            <Icon size={compact ? 12 : 13} />
            {!compact && label}
          </button>
        )
      })}
    </div>
  )
}
