/**
 * useUpload.js — manages PDF upload state and progress
 */
import { useState, useCallback } from 'react'
import { uploadPDF } from '../services/api'

export function useUpload(onSuccess) {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [uploadResult, setUploadResult] = useState(null)
  const [uploadError, setUploadError] = useState(null)

  const upload = useCallback(async (file) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Only PDF files are supported.')
      return
    }

    setUploading(true)
    setProgress(0)
    setUploadResult(null)
    setUploadError(null)

    try {
      const { data } = await uploadPDF(file, setProgress)
      setUploadResult(data)
      onSuccess?.(data)
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Upload failed.'
      setUploadError(msg)
    } finally {
      setUploading(false)
    }
  }, [onSuccess])

  const reset = useCallback(() => {
    setProgress(0)
    setUploadResult(null)
    setUploadError(null)
  }, [])

  return { upload, uploading, progress, uploadResult, uploadError, reset }
}
