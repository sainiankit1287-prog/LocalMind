/**
 * AppContext.jsx — Global application state
 */
import React, { createContext, useContext, useState, useEffect } from 'react'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark')
  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem('model') || 'gemma:2b')
  const [backendUrl, setBackendUrl] = useState(() => localStorage.getItem('backendUrl') || 'http://localhost:8000')
  const [documentCount, setDocumentCount] = useState(0)
  const [activeSession, setActiveSession] = useState(null)
  const [sessions, setSessions] = useState([])
  const [chatMode, setChatMode] = useState(() => localStorage.getItem('chatMode') || 'auto')
  const [settings, setSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('settings') || '{}')
    } catch { return {} }
  })

  useEffect(() => {
    document.body.classList.toggle('light-mode', theme === 'light')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => { localStorage.setItem('model', selectedModel) }, [selectedModel])
  useEffect(() => { localStorage.setItem('backendUrl', backendUrl) }, [backendUrl])
  useEffect(() => { localStorage.setItem('chatMode', chatMode) }, [chatMode])
  useEffect(() => {
    localStorage.setItem('settings', JSON.stringify(settings))
  }, [settings])

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark')

  const updateSetting = (key, value) =>
    setSettings(prev => ({ ...prev, [key]: value }))

  return (
    <AppContext.Provider value={{
      theme, toggleTheme,
      selectedModel, setSelectedModel,
      backendUrl, setBackendUrl,
      documentCount, setDocumentCount,
      activeSession, setActiveSession,
      sessions, setSessions,
      chatMode, setChatMode,
      settings, updateSetting,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
