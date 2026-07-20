/**
 * useHealth.js — polls backend health status on mount
 */
import { useState, useEffect } from 'react'
import { checkHealth } from '../services/api'

export function useHealth(intervalMs = 30000) {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchHealth = async () => {
    try {
      const { data } = await checkHealth()
      setHealth(data)
    } catch {
      setHealth({
        status: 'degraded',
        backend: false,
        ollama: false,
        vector_db: false,
        model: '—',
        vector_db_count: 0,
        message: 'Backend not reachable',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchHealth()
    const id = setInterval(fetchHealth, intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return { health, loading, refetch: fetchHealth }
}
