'use client'

import Link from 'next/link'
import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { money, orderTurn, statusFlow, statusLabel, whatsapp, type Tracking } from '@/lib/domain'

export function TrackingPanel({ initial, token }: { initial: Tracking; token: string }) {
  const [order, setOrder] = useState(initial)
  const [copied, setCopied] = useState('')
  const complete = !!order.cancelled_at || order.order_status === 'entregado' && order.payment_status === 'paid'

  useEffect(() => {
    if (complete) return
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    let stopped = false
    let isLive = false
    let checks = 0
    let refreshVersion = 0
    const controller = new AbortController()
    const client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
    async function refresh() {
      const version = ++refreshVersion
      try {
        const result = await fetch(`/api/pedido/${token}`, { cache: 'no-store', signal: controller.signal })
        if (!result.ok) return
        const current: Tracking = await result.json()
        if (!stopped && version === refreshVersion) setOrder(current)
      } catch {
        // The next event or interval retries a transient disconnect.
      }
    }
    const channel = client?.channel(`pedido:${initial.id}`, { config: { private: true } })
      .on('broadcast', { event: 'actualizado' }, () => void refresh())
      .subscribe(status => {
        if (stopped) return
        isLive = status === 'SUBSCRIBED'
        if (isLive) void refresh()
      })
    const interval = window.setInterval(() => {
      checks += 1
      if (!document.hidden && (!isLive || checks % 4 === 0)) void refresh()
    }, 15_000)
    const onVisibility = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisibility)
    void refresh()
    return () => {
      stopped = true
      controller.abort()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
      if (channel) void client?.removeChannel(channel)
    }
  }, [token, initial.id, complete])

  const position = statusFlow.indexOf(order.order_status)
  const turn = orderTurn(order.time_slots)
  const method = order.payment_method === 'efectivo' ? 'Efectivo' : 'Transferencia'
  const delivery = order.delivery_type === 'retiro' ? 'Retiro gratis' : `Envío · ${order.delivery_zone_name} · ${order.delivery_address}`
  const message = [
    `¡Hola, Sabores! Soy ${order.customer_name}. Les envío mi pedido #${order.order_number}.`,
    ...order.order_items.map(item => `• ${item.quantity} × ${item.product_name} — ${money(item.unit_price * item.quantity)}`),
    `Turno: ${turn}`, `Entrega: ${delivery}`, `Envío: ${money(order.shipping_fee)}`,
    `Total: ${money(order.total_amount)}`, `Pago: ${method}`,
    ...(order.notes ? [`Aclaraciones: ${order.notes}`] : []), `Seguimiento: ${order.trackingUrl}`,
  ].join('\n')

  async function copyAlias() {
    try {
      await navigator.clipboard.writeText(order.alias)
      setCopied('Alias copiado')
    } catch {
      setCopied('Podés seleccionar y copiar el alias que figura arriba.')
    }
  }

  return <div className="shell flow-page tracking-page">
    <Link className="back-link" href="/#menu">Volver al menú</Link>
    <p className="eyebrow red">SEGUIMIENTO</p>
    <h1>Pedido #{order.order_number}</h1>
    <div className="surface form-stack">
      <p className="split"><strong>{turn}</strong><span role="status">{order.cancelled_at ? 'Cancelado' : statusLabel(order.order_status, order.delivery_type)}</span></p>
      {order.cancelled_at
        ? <p className="banner warning">La pizzería canceló el pedido y liberó su cupo.</p>
        : <>
          <ol className="progress" aria-label="Progreso del pedido">
            {statusFlow.map((status, index) => <li key={status} className={index <= position ? 'reached' : ''} aria-current={index === position ? 'step' : undefined}>
              <span aria-hidden="true"/>{statusLabel(status, order.delivery_type)}
            </li>)}
          </ol>
          <a className="button green" href={whatsapp(order.phone, message)} target="_blank" rel="noopener noreferrer">Enviar pedido por WhatsApp</a>
          <p className="muted">WhatsApp abre con el mensaje armado. Tocá Enviar para avisar a la pizzería.</p>
        </>}
    </div>
    <div className="surface form-stack">
      <h2>Detalle del pedido</h2>
      <ul className="summary-lines">{order.order_items.map(item => <li key={item.id}><span>{item.quantity} × {item.product_name}</span><strong>{money(item.unit_price * item.quantity)}</strong></li>)}</ul>
      <p>{delivery}</p>
      {order.shipping_fee > 0 && <p className="split"><span>Costo de envío</span><strong>{money(order.shipping_fee)}</strong></p>}
      {order.notes && <p className="preserve-wrap">{order.notes}</p>}
      <p className="split"><span>{method}</span><strong>{order.payment_status === 'paid' ? 'Pago confirmado' : 'Pago pendiente'}</strong></p>
      <p className="split total"><strong>Total</strong><strong>{money(order.total_amount)}</strong></p>
      {order.alias && <div className="alias-box">
        <div><span>Alias para transferir</span><strong>{order.alias}</strong></div>
        <button className="button outline" type="button" onClick={copyAlias}>Copiar alias</button>
        {copied && <small role="status">{copied}</small>}
      </div>}
    </div>
  </div>
}
