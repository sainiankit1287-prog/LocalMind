/**
 * LandingPage.jsx — premium landing page with hero, features, and privacy sections
 */
import React from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Shield, Lock, Cpu, Zap, FileText, MessageSquare,
  Wifi, Upload, Globe, Key, Eye, Server,
  ChevronRight, ArrowRight, Star
} from 'lucide-react'
import Navbar from '../components/Navbar'
import FeatureCard from '../components/FeatureCard'

const features = [
  { icon: Wifi, title: 'Completely Offline', description: 'No internet required after setup. Everything runs on your machine.', color: '#8b5cf6' },
  { icon: Cpu, title: 'Local AI Model', description: 'Powered by Ollama — runs Gemma, LLaMA, Mistral, and more, totally local.', color: '#6366f1' },
  { icon: Lock, title: 'Secure by Design', description: 'Your documents never leave your computer. Zero cloud storage.', color: '#10b981' },
  { icon: Zap, title: 'Fast PDF Search', description: 'Vector embeddings enable semantic search across hundreds of pages.', color: '#f59e0b' },
  { icon: Upload, title: 'Multiple PDFs', description: 'Upload and chat across multiple documents simultaneously.', color: '#3b82f6' },
  { icon: MessageSquare, title: 'AI Chat Interface', description: 'ChatGPT-style interface with markdown rendering and source citations.', color: '#ec4899' },
  { icon: Globe, title: 'No Cloud', description: 'No AWS, no Azure, no GCP. Fully self-hosted on your hardware.', color: '#8b5cf6' },
  { icon: Key, title: 'No API Keys', description: 'No OpenAI, no Gemini, no Anthropic. No subscriptions, no costs.', color: '#6366f1' },
  { icon: Eye, title: 'No Tracking', description: 'No analytics, no telemetry, no user accounts. Pure privacy.', color: '#10b981' },
]

const privacyPoints = [
  'Documents never leave your computer.',
  'AI model runs entirely on your local machine.',
  'No cloud storage of any kind.',
  'No third-party services or APIs.',
  'No tracking, analytics, or telemetry.',
  'No user accounts or registration required.',
  'Suitable for confidential, sensitive, or classified documents.',
  'Compliant with strict organizational privacy policies.',
]

const useCases = [
  { icon: '⚖️', label: 'Law Firms' },
  { icon: '🏥', label: 'Hospitals' },
  { icon: '🏦', label: 'Banks' },
  { icon: '🏛️', label: 'Government' },
  { icon: '🎓', label: 'Education' },
  { icon: '🔬', label: 'Research' },
  { icon: '💼', label: 'HR Teams' },
  { icon: '🏢', label: 'Enterprises' },
]

export default function LandingPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <Navbar />

      {/* ─── Hero Section ─────────────────────────────────────────────────── */}
      <section style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', overflow: 'hidden', paddingTop: '64px' }}>
        {/* Glow Orbs */}
        <div className="hero-glow" style={{ width: '600px', height: '600px', background: 'radial-gradient(circle, rgba(139,92,246,0.18) 0%, transparent 70%)', top: '10%', left: '-10%' }} />
        <div className="hero-glow" style={{ width: '500px', height: '500px', background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)', bottom: '0', right: '-5%' }} />

        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '80px 24px', position: 'relative', zIndex: 1, width: '100%' }}>
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            style={{ textAlign: 'center' }}
          >
            {/* Privacy Badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '100px', padding: '6px 16px', marginBottom: '32px' }}
            >
              <Shield size={14} color="#a78bfa" />
              <span style={{ fontSize: '13px', color: '#a78bfa', fontWeight: 500 }}>100% Private · 100% Local · Zero Cloud</span>
            </motion.div>

            {/* Headline */}
            <h1 style={{ fontSize: 'clamp(40px, 6vw, 72px)', fontWeight: 900, lineHeight: 1.1, marginBottom: '24px', letterSpacing: '-0.02em' }}>
              Chat with Your{' '}
              <span className="gradient-text">Private Documents</span>
              <br />
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.75em', fontWeight: 600 }}>
                Completely Offline
              </span>
            </h1>

            {/* Subheadline */}
            <p style={{ fontSize: '18px', color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 40px', lineHeight: '1.7' }}>
              Upload any confidential PDF and ask questions using a local AI model.
              Your documents <strong style={{ color: 'var(--text-primary)' }}>never leave your computer</strong>.
              No internet. No cloud. No compromise.
            </p>

            {/* CTA Buttons */}
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to="/chat" className="btn-primary" style={{ fontSize: '16px', padding: '14px 32px' }} id="hero-start-btn">
                Start Chatting <ArrowRight size={18} />
              </Link>
              <Link to="/docs" className="btn-secondary" style={{ fontSize: '16px', padding: '14px 32px' }} id="hero-docs-btn">
                View Documentation
              </Link>
            </div>
          </motion.div>

          {/* Use Cases */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            style={{ marginTop: '72px', textAlign: 'center' }}
          >
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '20px', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 500 }}>
              Trusted by teams across industries
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
              {useCases.map(({ icon, label }) => (
                <div key={label} style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  borderRadius: '100px', padding: '8px 16px', fontSize: '13px', color: 'var(--text-secondary)',
                }}>
                  <span>{icon}</span> {label}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── Features Section ──────────────────────────────────────────────── */}
      <section style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }} id="features">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          style={{ textAlign: 'center', marginBottom: '60px' }}
        >
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 800, marginBottom: '16px' }}>
            Everything You Need,{' '}
            <span className="gradient-text">Nothing You Don't</span>
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '16px', maxWidth: '520px', margin: '0 auto' }}>
            Purpose-built for privacy. Powerful enough for professionals.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
          {features.map((f, i) => (
            <FeatureCard key={f.title} {...f} delay={i * 0.05} />
          ))}
        </div>
      </section>

      {/* ─── How It Works Section ──────────────────────────────────────────── */}
      <section style={{ padding: '80px 24px', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', textAlign: 'center' }}>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            style={{ fontSize: 'clamp(26px, 4vw, 40px)', fontWeight: 800, marginBottom: '48px' }}
          >
            How It Works
          </motion.h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px' }}>
            {[
              { step: '01', icon: '📄', title: 'Upload PDF', desc: 'Drag & drop your confidential document' },
              { step: '02', icon: '🧠', title: 'AI Embeds', desc: 'Local model converts text to vectors' },
              { step: '03', icon: '🔍', title: 'You Ask', desc: 'Type any question about the document' },
              { step: '04', icon: '✨', title: 'Get Answer', desc: 'Local LLM answers from your content' },
            ].map(({ step, icon, title, desc }, i) => (
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="glass-card"
                style={{ padding: '28px 20px', textAlign: 'center' }}
              >
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-primary)', letterSpacing: '0.1em', marginBottom: '12px' }}>
                  STEP {step}
                </div>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>{icon}</div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '8px' }}>{title}</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Privacy Section ───────────────────────────────────────────────── */}
      <section style={{ padding: '100px 24px', maxWidth: '1100px', margin: '0 auto' }} id="privacy">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'center' }}>
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '100px', padding: '5px 14px', marginBottom: '24px' }}>
              <Shield size={13} color="#10b981" />
              <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 500 }}>Privacy First Architecture</span>
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 3vw, 40px)', fontWeight: 800, marginBottom: '20px' }}>
              Your Data Stays{' '}
              <span className="gradient-text">Yours. Always.</span>
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '28px', lineHeight: '1.7' }}>
              Designed from the ground up for individuals and organizations
              that handle sensitive, confidential, or regulated information.
            </p>
            <Link to="/chat" className="btn-primary" id="privacy-cta-btn">
              Try It Free <ChevronRight size={16} />
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <div className="glass-card" style={{ padding: '28px' }}>
              {privacyPoints.map((pt, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'flex-start', gap: '12px',
                  padding: '12px 0',
                  borderBottom: i < privacyPoints.length - 1 ? '1px solid var(--border-color)' : 'none',
                }}>
                  <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2, fontSize: '10px', color: '#10b981' }}>
                    ✓
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.5' }}>{pt}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── Final CTA ─────────────────────────────────────────────────────── */}
      <section style={{ padding: '80px 24px', textAlign: 'center', background: 'var(--bg-secondary)' }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 style={{ fontSize: 'clamp(26px, 4vw, 44px)', fontWeight: 800, marginBottom: '16px' }}>
            Ready to chat with your <span className="gradient-text">private documents</span>?
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '36px', fontSize: '16px' }}>
            Upload your first PDF and get answers in seconds. No signup. No cloud. Free forever.
          </p>
          <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
            <Link to="/chat" className="btn-primary" style={{ fontSize: '16px', padding: '14px 32px' }} id="final-cta-btn">
              Get Started Now <ArrowRight size={18} />
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer style={{ padding: '32px 24px', textAlign: 'center', borderTop: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '8px' }}>
          <Shield size={16} color="var(--accent-primary)" />
          <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>PrivatePDF</span>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Open Source · MIT License · 100% Local AI · No Cloud
        </p>
      </footer>
    </div>
  )
}
