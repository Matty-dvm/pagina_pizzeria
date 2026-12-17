'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

type Notice = { id: string; order_number: number; customer_name: string; created_at: string }
const storageKey = 'sabores.notifications.read.v1'
const date = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })

export function AdminNotifications() {
  const router = useRouter()
  const [notices, setNotices] = useState<Notice[]>([])
  const [read, setRead] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useState<Notice[]>([])
  const bell = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLElement>(null)
  const previous = useRef<Set<string> | null>(null)

  useEffect(() => {
    const restore = () => {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        if (Array.isArray(stored)) setRead(stored.filter(id => typeof id === 'string'))
      } catch {}
    }
    restore()
    window.addEventListener('storage', restore)
    return () => window.removeEventListener('storage', restore)
  }, [])

  useEffect(() => {
    let active = true
    let busy = false
    const controller = new AbortController()
    async function refresh() {
      if (busy || document.hidden) return
      busy = true
      try {
        const response = await fetch('/admin/notificaciones', { signal: controller.signal })
        if (!active) return
        if (response.status === 401) { router.refresh(); return }
        if (!response.ok) throw new Error()
        const current: Notice[] = await response.json()
        if (!active) return
        const known = previous.current
        const added = known ? current.filter(item => !known.has(item.id)) : []
        previous.current = new Set(current.map(item => item.id))
        setNotices(current)
        setFailed(false)
        if (added.length) {
          setToast(added)
          router.refresh()
        }
      } catch {
        if (active) setFailed(true)
      } finally {
        busy = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 6500)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [router])

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && !popover.current?.contains(target) && !bell.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  useEffect(() => {
    if (!toast.length) return
    const timer = window.setTimeout(() => setToast([]), 8500)
    return () => window.clearTimeout(timer)
  }, [toast])

  function mark(ids: string[]) {
    const next = [...new Set([...ids, ...read])].slice(0, 200)
    setRead(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch {}
  }

  const unread = notices.filter(item => !read.includes(item.id)).length
  const latest = toast[0]

  return <div className="notification-control" onKeyDown={event => {
    if (event.key === 'Escape' && open) { setOpen(false); bell.current?.focus() }
  }}>
    <button className="button outline notification-bell" ref={bell} aria-expanded={open} aria-controls="admin-notices" onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" strokeLinecap="round" strokeLinejoin="round"/></svg>
      <span>Notificaciones</span>{unread > 0 && <b aria-label={`${unread} sin leer`}>{unread}</b>}
    </button>
    <section ref={popover} className="surface notification-popover" id="admin-notices" hidden={!open} aria-label="Notificaciones recientes">
      <div className="split"><h2>Notificaciones</h2>{unread > 0 && <button className="text-button" onClick={() => mark(notices.map(item => item.id))}>Marcar todas como leídas</button>}</div>
      {failed && <p className="muted">La conexión se interrumpió. Reintentando…</p>}
      {notices.length === 0 && !failed && <p className="muted">Todavía no hay notificaciones.</p>}
      <ul className="notification-list">{notices.map(item => <li key={item.id}>
        <Link href={`/admin?pedido=${item.order_number}#pedidos`} className={read.includes(item.id) ? '' : 'unread'} onClick={() => { mark([item.id]); setOpen(false) }}>
          <strong>{item.customer_name} hizo un pedido nuevo</strong>
          <small>#{item.order_number} · {date.format(new Date(item.created_at))}</small>
        </Link>
      </li>)}</ul>
    </section>
    <div className="toast-region" role="status" aria-live="polite">
      {latest && <div className="order-toast">
        <div><strong>{latest.customer_name} hizo un pedido nuevo</strong>
          {toast.length > 1 && <p>También llegaron {toast.length - 1} {toast.length === 2 ? 'pedido más' : 'pedidos más'}.</p>}
          <Link href={`/admin?pedido=${latest.order_number}#pedidos`} onClick={() => { mark([latest.id]); setToast([]) }}>Ver pedido #{latest.order_number}</Link></div>
        <button className="icon-button" aria-label="Cerrar aviso" onClick={() => setToast([])}>×</button>
      </div>}
    </div>
  </div>
}
