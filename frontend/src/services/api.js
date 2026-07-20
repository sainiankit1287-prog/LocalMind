/**
 * api.js — All API calls to the FastAPI backend.
 */

import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const api = axios.create({
  baseURL: API_URL,
  timeout: 180000,
})

// ─── Health ──────────────────────────────────────────────────────────────────
export const checkHealth = () => api.get('/health')

// ─── Upload ──────────────────────────────────────────────────────────────────
export const uploadPDF = (file, onProgress) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
}

// ─── Chat ────────────────────────────────────────────────────────────────────
export const sendMessage = (question, top_k = 5, model = null) =>
  api.post('/chat', { question, top_k, model })

export const sendNormalMessage = (message, session_id = null, model = null) =>
  api.post('/chat/normal', { message, session_id, model, mode: 'normal' })

// SSE streaming — returns a native fetch response; caller reads ReadableStream
export const streamChat = (message, session_id, mode = 'auto', model = null, top_k = 5) => {
  const body = JSON.stringify({ message, session_id, mode, model, top_k })
  return fetch(`${API_URL}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body,
  })
}

// ─── Documents ───────────────────────────────────────────────────────────────
export const listDocuments = () => api.get('/documents')
export const listDocumentsDetail = () => api.get('/documents/detail')
export const getDocumentDetail = (filename) => api.get(`/documents/${encodeURIComponent(filename)}/detail`)
export const deleteDocument = (filename) => api.delete(`/document/${encodeURIComponent(filename)}`)
export const reembedDocument = (filename) => api.post(`/documents/${encodeURIComponent(filename)}/reembed`)
export const renameDocument = (filename, new_filename) =>
  api.patch(`/documents/${encodeURIComponent(filename)}/rename`, { new_filename })
export const resetDatabase = () => api.delete('/reset')
export const getPreviewUrl = (filename) => `${API_URL}/documents/${encodeURIComponent(filename)}/preview`

// ─── Sessions ─────────────────────────────────────────────────────────────────
export const listSessions = (includeArchived = false) =>
  api.get('/sessions', { params: { include_archived: includeArchived } })
export const createSession = (title = 'New Chat', mode = 'auto') =>
  api.post('/sessions', { title, mode })
export const getSession = (id) => api.get(`/sessions/${id}`)
export const updateSession = (id, data) => api.patch(`/sessions/${id}`, data)
export const deleteSession = (id) => api.delete(`/sessions/${id}`)

// ─── Chunks ──────────────────────────────────────────────────────────────────
export const listChunks = (params = {}) => api.get('/chunks', { params })
export const getChunk = (id) => api.get(`/chunks/${id}`)
export const updateChunk = (id, content) => api.put(`/chunks/${id}`, { content })
export const deleteChunk = (id) => api.delete(`/chunks/${id}`)
export const reembedChunk = (id) => api.post(`/chunks/${id}/reembed`)
export const reembedChunks = (chunkIds) => api.post('/chunks/reembed', { chunk_ids: chunkIds })

// ─── Models ───────────────────────────────────────────────────────────────────
export const listModels = () => api.get('/models')

// ─── Analytics ───────────────────────────────────────────────────────────────
export const getAnalytics = () => api.get('/analytics')

export default api
