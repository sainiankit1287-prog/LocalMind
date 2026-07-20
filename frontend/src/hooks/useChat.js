/**
 * useChat.js — manages streaming chat with session support
 */
import { useState, useCallback, useRef } from 'react'
import { streamChat } from '../services/api'
import { useApp } from '../context/AppContext'

export function useChat(sessionId, mode = 'auto', model = null) {
  const { selectedModel } = useApp()
  const [messages, setMessages] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [streamingContent, setStreamingContent] = useState('')
  const [currentMode, setCurrentMode] = useState(mode)
  const abortRef = useRef(null)

  const ask = useCallback(async (question, overrideMode) => {
    if (!question.trim() || isLoading) return

    const userMsg = {
      id: Date.now().toString(),
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, userMsg])
    setIsLoading(true)
    setError(null)
    setStreamingContent('')

    const usedMode = overrideMode || mode
    const usedModel = model || selectedModel || null

    const controller = new AbortController()
    abortRef.current = controller

    let sources = []
    let detectedMode = usedMode

    try {
      const response = await streamChat(question, sessionId, usedMode, usedModel)

      if (!response.ok) {
        const errText = await response.text()
        throw new Error(errText || `HTTP ${response.status}`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let accumulated = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const jsonStr = line.slice(6).trim()
          if (!jsonStr) continue

          try {
            const event = JSON.parse(jsonStr)

            if (event.type === 'mode') {
              detectedMode = event.mode
              setCurrentMode(event.mode)
            } else if (event.type === 'sources') {
              sources = event.sources || []
            } else if (event.type === 'token') {
              accumulated += event.token
              setStreamingContent(accumulated)
            } else if (event.type === 'done') {
              // Final message
              const aiMsg = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: accumulated,
                sources,
                mode_used: detectedMode,
                model: usedModel,
                timestamp: new Date().toISOString(),
              }
              setMessages(prev => [...prev, aiMsg])
              setStreamingContent('')
            } else if (event.type === 'error') {
              throw new Error(event.message)
            }
          } catch (parseErr) {
            // Skip malformed SSE lines
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return
      const msg = err.message || 'Something went wrong.'
      setError(msg)
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'error',
        content: msg,
        timestamp: new Date().toISOString(),
      }])
      setStreamingContent('')
    } finally {
      setIsLoading(false)
      abortRef.current = null
    }
  }, [isLoading, mode, model, selectedModel, sessionId])

  const stop = useCallback(() => {
    abortRef.current?.abort()
    setIsLoading(false)
    setStreamingContent('')
  }, [])

  const clearChat = useCallback(() => {
    setMessages([])
    setError(null)
    setStreamingContent('')
    setCurrentMode(mode)
  }, [mode])

  const loadMessages = useCallback((msgs) => {
    const mapped = (msgs || []).map(m => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sources: m.sources || [],
      mode_used: m.mode_used || '',
      model: m.model || '',
      timestamp: m.created_at,
    }))
    setMessages(mapped)
  }, [])

  return {
    messages, isLoading, error,
    streamingContent, currentMode,
    ask, stop, clearChat, loadMessages,
  }
}
