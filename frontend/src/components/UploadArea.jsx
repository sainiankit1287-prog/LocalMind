/**
 * UploadArea.jsx — drag-and-drop PDF upload component
 */
import React, { useRef, useState } from 'react'
import { Upload, FileText, CheckCircle, XCircle, Loader } from 'lucide-react'
import { useUpload } from '../hooks/useUpload'
import { useApp } from '../context/AppContext'

export default function UploadArea({ onUploadSuccess }) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef()
  const { setDocumentCount } = useApp()

  const handleSuccess = (data) => {
    setDocumentCount((n) => n + 1)
    onUploadSuccess?.(data)
  }

  const { upload, uploading, progress, uploadResult, uploadError, reset } =
    useUpload(handleSuccess)

  const handleFile = (file) => {
    reset()
    upload(file)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  const onFileChange = (e) => {
    const file = e.target.files[0]
    if (file) handleFile(file)
  }

  return (
    <div>
      <div
        className={`upload-zone ${dragging ? 'drag-over' : ''}`}
        style={{ padding: '32px 24px', textAlign: 'center', position: 'relative' }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !uploading && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf"
          onChange={onFileChange}
          style={{ display: 'none' }}
          id="pdf-upload-input"
        />

        {uploading ? (
          <div>
            <Loader size={32} color="var(--accent-primary)" className="spin" style={{ margin: '0 auto 12px' }} />
            <p style={{ color: 'var(--text-secondary)', marginBottom: '12px', fontSize: '14px' }}>
              Processing PDF... {progress > 0 && progress < 99 ? `(${progress}%)` : 'embedding...'}
            </p>
            <div className="progress-bar" style={{ maxWidth: '240px', margin: '0 auto' }}>
              <div className="progress-fill" style={{ width: `${Math.max(progress, 10)}%` }} />
            </div>
          </div>
        ) : uploadResult ? (
          <div>
            <CheckCircle size={32} color="var(--success)" style={{ margin: '0 auto 12px' }} />
            <p style={{ color: 'var(--success)', fontWeight: 600, marginBottom: '4px', fontSize: '14px' }}>
              ✓ {uploadResult.filename}
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '12px' }}>
              {uploadResult.pages} pages → {uploadResult.chunks} chunks indexed
            </p>
            <button className="btn-secondary" style={{ fontSize: '12px', padding: '7px 16px' }} onClick={(e) => { e.stopPropagation(); reset() }}>
              Upload Another
            </button>
          </div>
        ) : uploadError ? (
          <div>
            <XCircle size={32} color="var(--error)" style={{ margin: '0 auto 12px' }} />
            <p style={{ color: 'var(--error)', fontSize: '13px', marginBottom: '12px' }}>{uploadError}</p>
            <button className="btn-secondary" style={{ fontSize: '12px', padding: '7px 16px' }} onClick={(e) => { e.stopPropagation(); reset() }}>
              Try Again
            </button>
          </div>
        ) : (
          <div>
            <div style={{
              width: 52, height: 52, borderRadius: '14px',
              background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <Upload size={22} color="var(--accent-primary)" />
            </div>
            <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '6px', color: 'var(--text-primary)' }}>
              Drop your PDF here
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '16px' }}>
              or click to browse — PDF only, max 50 MB
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
                <FileText size={11} /> PDF
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
