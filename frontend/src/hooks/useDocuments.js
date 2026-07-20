/**
 * useDocuments.js — document management with CRUD
 */
import { useState, useCallback, useEffect } from 'react'
import { listDocumentsDetail, deleteDocument, reembedDocument, renameDocument } from '../services/api'
import { useApp } from '../context/AppContext'

export function useDocuments() {
  const { setDocumentCount } = useApp()
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchDocuments = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await listDocumentsDetail()
      setDocuments(data.documents || [])
      setDocumentCount(data.total_documents || 0)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [setDocumentCount])

  useEffect(() => { fetchDocuments() }, [fetchDocuments])

  const removeDocument = useCallback(async (filename) => {
    setDocuments(prev => prev.filter(d => d.filename !== filename))
    await deleteDocument(filename)
    fetchDocuments()
  }, [fetchDocuments])

  const reembed = useCallback(async (filename) => {
    setDocuments(prev => prev.map(d => d.filename === filename ? { ...d, status: 'reembedding' } : d))
    try {
      await reembedDocument(filename)
      await fetchDocuments()
    } catch (e) {
      setDocuments(prev => prev.map(d => d.filename === filename ? { ...d, status: 'error' } : d))
      throw e
    }
  }, [fetchDocuments])

  const rename = useCallback(async (filename, newFilename) => {
    await renameDocument(filename, newFilename)
    await fetchDocuments()
  }, [fetchDocuments])

  return { documents, loading, error, fetchDocuments, removeDocument, reembed, rename }
}
