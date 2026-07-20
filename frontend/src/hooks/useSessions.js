/**
 * useSessions.js — CRUD for chat sessions with optimistic updates
 */
import { useState, useCallback, useEffect } from 'react'
import { listSessions, createSession, updateSession, deleteSession } from '../services/api'
import { useApp } from '../context/AppContext'

export function useSessions() {
  const { sessions, setSessions, activeSession, setActiveSession } = useApp()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchSessions = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await listSessions()
      setSessions(data)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [setSessions])

  useEffect(() => { fetchSessions() }, [fetchSessions])

  const newSession = useCallback(async (title = 'New Chat', mode = 'auto') => {
    const { data } = await createSession(title, mode)
    setSessions(prev => [data, ...prev])
    setActiveSession(data)
    return data
  }, [setSessions, setActiveSession])

  const renameSession = useCallback(async (id, title) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, title } : s))
    try {
      await updateSession(id, { title })
    } catch {
      fetchSessions()
    }
  }, [setSessions, fetchSessions])

  const removeSession = useCallback(async (id) => {
    setSessions(prev => prev.filter(s => s.id !== id))
    if (activeSession?.id === id) setActiveSession(null)
    try {
      await deleteSession(id)
    } catch {
      fetchSessions()
    }
  }, [setSessions, activeSession, setActiveSession, fetchSessions])

  const togglePin = useCallback(async (id, current) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, is_pinned: !current } : s))
    await updateSession(id, { is_pinned: !current })
  }, [setSessions])

  const toggleFavorite = useCallback(async (id, current) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, is_favorite: !current } : s))
    await updateSession(id, { is_favorite: !current })
  }, [setSessions])

  const archiveSession = useCallback(async (id) => {
    setSessions(prev => prev.filter(s => s.id !== id))
    await updateSession(id, { is_archived: true })
  }, [setSessions])

  return {
    sessions, loading, error,
    fetchSessions, newSession,
    renameSession, removeSession,
    togglePin, toggleFavorite, archiveSession,
  }
}
