/**
 * TypingIndicator.jsx — animated typing dots shown while AI is thinking
 */
import React from 'react'

export default function TypingIndicator() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '16px 20px' }}>
      <div style={{
        width: 32, height: 32, borderRadius: '50%',
        background: 'var(--gradient-accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
        fontSize: '14px',
      }}>✦</div>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: '12px 16px',
      }}>
        <div className="typing-dot" />
        <div className="typing-dot" />
        <div className="typing-dot" />
      </div>
    </div>
  )
}
