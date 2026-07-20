/**
 * FeatureCard.jsx — animated feature card for the landing page
 */
import React from 'react'
import { motion } from 'framer-motion'

export default function FeatureCard({ icon: Icon, title, description, delay = 0, color = '#8b5cf6' }) {
  return (
    <motion.div
      className="glass-card"
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ y: -4 }}
      style={{ padding: '24px', cursor: 'default' }}
    >
      <div style={{
        width: 48, height: 48,
        borderRadius: '12px',
        background: `${color}1a`,
        border: `1px solid ${color}40`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: '16px',
      }}>
        <Icon size={22} color={color} />
      </div>
      <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '8px', color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
        {description}
      </p>
    </motion.div>
  )
}
