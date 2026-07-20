/**
 * Navbar.jsx — top navigation bar with logo, links, and theme toggle
 */
import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Shield, Sun, Moon, MessageSquare, Settings, BookOpen } from 'lucide-react'
import { useApp } from '../context/AppContext'

export default function Navbar() {
  const { theme, toggleTheme } = useApp()
  const location = useLocation()

  const navLinks = [
    { to: '/chat', label: 'Chat', icon: MessageSquare },
    { to: '/docs', label: 'Docs', icon: BookOpen },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  return (
    <motion.nav
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        padding: '0 24px',
        height: '64px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'rgba(10,10,15,0.8)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--border-color)',
      }}
    >
      {/* Logo */}
      <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
        <div style={{
          width: 36, height: 36,
          background: 'var(--gradient-accent)',
          borderRadius: '10px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 16px rgba(139,92,246,0.4)',
        }}>
          <Shield size={18} color="white" />
        </div>
        <span style={{
          fontWeight: 700, fontSize: '17px',
          background: 'var(--gradient-text)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        }}>
          PrivatePDF
        </span>
      </Link>

      {/* Links */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {navLinks.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '14px', fontWeight: 500,
              textDecoration: 'none',
              color: location.pathname === to ? 'var(--accent-tertiary)' : 'var(--text-secondary)',
              background: location.pathname === to ? 'rgba(139,92,246,0.12)' : 'transparent',
              transition: 'all 0.2s',
            }}
          >
            <Icon size={15} />
            {label}
          </Link>
        ))}

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          style={{
            marginLeft: '8px',
            width: 36, height: 36,
            borderRadius: '8px',
            border: '1px solid var(--border-color)',
            background: 'transparent',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all 0.2s',
          }}
          title="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* CTA */}
        <Link to="/chat" className="btn-primary" style={{ marginLeft: '8px', padding: '8px 18px', fontSize: '13px' }}>
          Start Chatting
        </Link>
      </div>
    </motion.nav>
  )
}
