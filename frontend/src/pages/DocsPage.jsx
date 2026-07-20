/**
 * DocsPage.jsx — inline documentation and quick-start guide
 */
import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { BookOpen, Terminal, Cpu, Upload, MessageSquare, Shield, ChevronRight, ChevronDown } from 'lucide-react'
import Navbar from '../components/Navbar'

const sections = [
  {
    id: 'quickstart',
    icon: Terminal,
    title: 'Quick Start',
    content: [
      {
        type: 'text',
        value: 'Get the system running in 5 minutes:',
      },
      {
        type: 'code',
        lang: 'bash',
        value: `# 1. Install Ollama (https://ollama.com)
# 2. Download a model
ollama pull gemma:2b

# 3. Start the backend
cd ragsystem/backend
pip install -r requirements.txt
python app.py

# 4. Start the frontend
cd ragsystem/frontend
npm install && npm run dev

# 5. Open http://localhost:5173`,
      },
    ],
  },
  {
    id: 'ollama',
    icon: Cpu,
    title: 'Ollama Setup',
    content: [
      { type: 'text', value: 'Ollama runs AI models locally on your computer.' },
      {
        type: 'code',
        lang: 'bash',
        value: `# Check if installed
ollama --version

# Download models
ollama pull gemma:2b      # Recommended (fast)
ollama pull llama3.2      # Good quality
ollama pull qwen2.5       # Multilingual
ollama pull mistral       # High quality

# List downloaded models
ollama list

# Start Ollama server
ollama serve`,
      },
    ],
  },
  {
    id: 'upload',
    icon: Upload,
    title: 'Uploading PDFs',
    content: [
      {
        type: 'text',
        value: 'Upload PDFs via the Chat page upload button or drag-and-drop. Supported: PDFs up to 50 MB. After upload, the document is automatically indexed — you can start asking questions immediately.',
      },
      {
        type: 'text',
        value: 'The pipeline: PDF → Text extraction → Chunk splitting (1000 chars) → Embedding (all-MiniLM-L6-v2) → ChromaDB storage',
      },
    ],
  },
  {
    id: 'api',
    icon: Terminal,
    title: 'API Reference',
    content: [
      {
        type: 'table',
        rows: [
          ['GET /health', 'Check status of Ollama, ChromaDB'],
          ['POST /upload', 'Upload + index a PDF file'],
          ['POST /chat', 'Ask a question → get AI answer'],
          ['GET /documents', 'List all indexed documents'],
          ['DELETE /document/{name}', 'Remove a specific document'],
          ['DELETE /reset', 'Clear all documents (danger!)'],
        ],
      },
      {
        type: 'code',
        lang: 'bash',
        value: `# Upload example
curl -X POST http://localhost:8000/upload \\
  -F "file=@mydoc.pdf"

# Chat example
curl -X POST http://localhost:8000/chat \\
  -H "Content-Type: application/json" \\
  -d '{"question": "What is this document about?", "top_k": 5}'`,
      },
    ],
  },
  {
    id: 'env',
    icon: Shield,
    title: 'Environment Variables',
    content: [
      {
        type: 'table',
        rows: [
          ['OLLAMA_MODEL', 'The AI model to use (default: gemma:2b)'],
          ['OLLAMA_BASE_URL', 'Ollama server URL (default: http://localhost:11434)'],
          ['EMBEDDING_MODEL', 'Embedding model (default: all-MiniLM-L6-v2)'],
          ['CHROMA_PATH', 'ChromaDB storage path'],
          ['UPLOAD_FOLDER', 'Directory for uploaded PDFs'],
          ['RETRIEVAL_TOP_K', 'Chunks to retrieve per query (default: 5)'],
          ['VITE_API_URL', 'Backend URL for frontend'],
        ],
      },
    ],
  },
  {
    id: 'troubleshoot',
    icon: Terminal,
    title: 'Troubleshooting',
    content: [
      {
        type: 'list',
        items: [
          '"Ollama not running" → Run `ollama serve` in a terminal',
          '"Model not found" → Run `ollama pull gemma:2b`',
          '"Empty answers" → Make sure a PDF is uploaded first',
          '"CORS error" → Check CORS_ORIGINS in backend .env',
          '"Port in use" → Kill existing process: On Windows: netstat -ano | findstr :8000',
          '"Embedding fails" → Check sentence-transformers is installed: pip install sentence-transformers',
          '"PDF not found" → Ensure uploads/ folder exists in backend/',
          '"Large PDF slow" → This is normal — the model needs time to embed all chunks',
        ],
      },
    ],
  },
]

function SectionItem({ section }) {
  const [open, setOpen] = useState(true)
  const Icon = section.icon

  return (
    <div className="glass-card" style={{ marginBottom: '16px', overflow: 'hidden' }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '20px 24px', background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--text-primary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: 36, height: 36, borderRadius: '10px', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={18} color="var(--accent-primary)" />
          </div>
          <span style={{ fontWeight: 700, fontSize: '15px' }}>{section.title}</span>
        </div>
        {open ? <ChevronDown size={16} color="var(--text-muted)" /> : <ChevronRight size={16} color="var(--text-muted)" />}
      </button>

      {open && (
        <div style={{ padding: '0 24px 24px' }}>
          {section.content.map((block, i) => {
            if (block.type === 'text') return (
              <p key={i} style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.7', marginBottom: '12px' }}>{block.value}</p>
            )
            if (block.type === 'code') return (
              <pre key={i} style={{
                background: '#0d0d16', border: '1px solid var(--border-color)', borderRadius: '10px',
                padding: '16px', overflowX: 'auto', fontSize: '13px', lineHeight: '1.6',
                color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace', marginBottom: '12px',
              }}>{block.value}</pre>
            )
            if (block.type === 'table') return (
              <div key={i} style={{ overflowX: 'auto', marginBottom: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    {block.rows.map(([key, val], j) => (
                      <tr key={j} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', color: 'var(--accent-tertiary)', width: '240px' }}>{key}</td>
                        <td style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--text-secondary)' }}>{val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
            if (block.type === 'list') return (
              <ul key={i} style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {block.items.map((item, j) => (
                  <li key={j} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: 2 }}>→</span> {item}
                  </li>
                ))}
              </ul>
            )
            return null
          })}
        </div>
      )}
    </div>
  )
}

export default function DocsPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', paddingTop: '64px' }}>
      <Navbar />
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: '40px 24px' }}>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: '36px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
            <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={20} color="var(--accent-primary)" />
            </div>
            <h1 style={{ fontSize: '28px', fontWeight: 800 }}>Documentation</h1>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
            Everything you need to install, configure, and use your local AI PDF assistant.
          </p>
        </motion.div>

        {sections.map((sec, i) => (
          <motion.div key={sec.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <SectionItem section={sec} />
          </motion.div>
        ))}
      </div>
    </div>
  )
}
