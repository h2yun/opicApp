'use client'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect } from 'react'
import { canLeave } from '@/lib/leave-guard'

/** 안드로이드 뒤로 버튼: 이전 화면으로 가고, 첫 화면에서는 앱을 내린다. */
export function BackButton() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const listener = App.addListener('backButton', ({ canGoBack }) => {
      if (!canLeave()) return
      if (canGoBack) window.history.back()
      else void App.minimizeApp()
    })
    return () => void listener.then((l) => l.remove())
  }, [])
  return null
}
