'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export function AdminRefresh() {
  const router = useRouter()
  useEffect(() => {
    const update = () => { if (!document.hidden) router.refresh() }
    const interval = window.setInterval(update, 15_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', update)
    }
  }, [router])
  return null
}
