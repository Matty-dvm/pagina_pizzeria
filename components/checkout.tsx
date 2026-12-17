'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { useCart } from './cart'
import { argentinaPhone, buenosAiresDay, cartKey, describeItem, formatSlotDay, money, remaining, type Catalog } from '@/lib/domain'
import { Minus, Plus } from './icons'

export function Checkout({ catalog }: { catalog: Catalog }) {
  const { items, ready, update, remove, clear } = useCart()
  const router = useRouter()
  const [delivery, setDelivery] = useState<'retiro' | 'envio'>('retiro')
  const [zoneId, setZoneId] = useState('')
  const [slotId, setSlotId] = useState('')
  const [chosenDay, setChosenDay] = useState('')
  const [payment, setPayment] = useState<'transferencia' | 'efectivo'>('transferencia')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<{ fingerprint: string; id: string } | null>(null)
  const sending = useRef(false)
  const { products, settings, zones, slots, demo } = catalog
  const lines = items.map(item => ({ item, details: describeItem(item, products) }))
  const mass = lines.reduce((sum, { item, details }) => sum + (details?.pizzas ?? 0) * item.quantity, 0)
  const subtotal = lines.reduce((sum, { item, details }) => sum + (details?.price ?? 0) * item.quantity, 0)
  const zone = delivery === 'envio' ? zones.find(value => value.id === zoneId) : undefined
  const days = [...new Set(slots.map(value => value.date))]
  const hasRoom = (day: string) => slots.some(value => value.date === day && remaining(value, settings) >= mass)
  const today = buenosAiresDay()
  const day = days.includes(chosenDay) ? chosenDay : days.includes(today) ? today : days.find(hasRoom) ?? days[0]
  const daySlots = slots.filter(value => value.date === day)
  const slot = daySlots.find(value => value.id === slotId)
  const canSubmit = !demo && settings.is_open && lines.length > 0 && lines.every(line => line.details)
    && !!slot && remaining(slot, settings) >= mass && (delivery === 'retiro' || !!zone)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit || sending.current) return
    const fields = new FormData(event.currentTarget)
    const phone = argentinaPhone(String(fields.get('phone') ?? ''))
    if (!phone) {
      setError('Ingresá 10 dígitos con código de área, sin 0 ni 15, o el número completo con +54 9.')
      return
    }

    const payload = {
      name: String(fields.get('name') ?? '').trim(), phone, deliveryType: delivery, zoneId: zone?.id,
      address: String(fields.get('address') ?? '').trim(), slotId, paymentMethod: payment,
      notes: String(fields.get('notes') ?? '').trim(), expectedTotal: subtotal + (zone?.fee ?? 0), items: [...items].sort((a, b) => cartKey(a).localeCompare(cartKey(b))),
    }
    setError('')
    setBusy(true)
    sending.current = true
    try {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)))
      const fingerprint = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
      let previous = request.current
      try { previous ??= JSON.parse(sessionStorage.getItem('sabores.checkout') ?? 'null') } catch {}
      const id = previous?.fingerprint === fingerprint ? previous.id : crypto.randomUUID()
      request.current = { fingerprint, id }
      try { sessionStorage.setItem('sabores.checkout', JSON.stringify(request.current)) } catch {}
      const response = await fetch('/api/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, requestId: id }),
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error ?? 'No pudimos registrar tu pedido.')
        if (response.status === 409) router.refresh()
        return
      }
      router.replace(`/pedido/${data.tracking_token}`)
      clear()
      try { sessionStorage.removeItem('sabores.checkout') } catch {}
    } catch {
      setError('No pudimos verificar tu pedido. Reintentá con los mismos datos.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return <div className="shell flow-page">
    <Link className="back-link" href="/#menu">Volver al menú</Link>
    <h1>Mi pedido</h1>
    {demo && <div className="banner">Vista de ejemplo · Este formulario no registra pedidos.</div>}
    {!settings.is_open && <div className="banner warning">{settings.closed_message}</div>}
    {!ready ? <p role="status">Cargando carrito…</p> : !lines.length
      ? <div className="surface empty-state"><h2>Tu carrito está vacío</h2><Link className="button primary" href="/#menu">Elegir del menú</Link></div>
      : <div className="flow-grid">
        <aside className="surface order-summary">
          <h2>Tu selección</h2>
          <ul className="summary-lines">
            {lines.map(({ item, details }) => <li key={cartKey(item)}>
              <div><strong>{details?.name ?? 'Producto no disponible'}</strong>
                <p>{details ? money(details.price * item.quantity) : 'Quitalo del carrito para seguir.'}</p></div>
              {details ? <div className="stepper">
                <button aria-label={`Quitar una unidad de ${details.name}`} disabled={busy} onClick={() => update(item, -1)}><Minus/></button>
                <span>{item.quantity}</span>
                <button aria-label={`Agregar una unidad de ${details.name}`} disabled={busy || item.quantity >= 20} onClick={() => update(item, 1)}><Plus/></button>
              </div> : <button className="text-button" onClick={() => remove(item)}>Quitar</button>}
            </li>)}
          </ul>
          <p className="split"><span>Envío</span><span>{delivery === 'retiro' ? 'Retiro gratis' : zone ? money(zone.fee) : 'Elegí zona'}</span></p>
          <p className="split total"><strong>Total</strong><strong>{money(subtotal + (zone?.fee ?? 0))}</strong></p>
        </aside>

        <form className="surface form-stack checkout-form" onSubmit={submit}>
          <fieldset disabled={busy} className="form-stack">
            <legend>Tus datos</legend>
            <label>Nombre<input name="name" autoComplete="name" minLength={2} maxLength={100} required/></label>
            <label>WhatsApp<input name="phone" type="tel" autoComplete="tel" placeholder="11 2345 6789" maxLength={25} required/>
              <small>Con código de área, sin 0 ni 15.</small></label>
          </fieldset>
          <fieldset disabled={busy} className="form-stack">
            <legend>Entrega</legend>
            <div className="radio-grid">
              <label><input type="radio" name="delivery" checked={delivery === 'retiro'} onChange={() => setDelivery('retiro')}/> Retiro gratis</label>
              <label><input type="radio" name="delivery" checked={delivery === 'envio'} onChange={() => setDelivery('envio')}/> Envío a domicilio</label>
            </div>
            {delivery === 'envio' && <>
              <label>Zona<select required value={zoneId} onChange={event => setZoneId(event.target.value)}>
                <option value="">Elegí tu zona</option>{zones.map(value => <option key={value.id} value={value.id}>{value.name} · {money(value.fee)}</option>)}
              </select></label>
              <label>Dirección<input name="address" autoComplete="street-address" minLength={5} maxLength={250} required/></label>
            </>}
            <div className="turn-picker">
              <h3>Turno de horno</h3>
              <small>Tu pedido usa {mass} {mass === 1 ? 'cupo' : 'cupos'} de horno.</small>
              {days.length ? <>
                <div className="day-strip" role="group" aria-label="Fecha del pedido">
                  {days.map(value => <button key={value} type="button" aria-pressed={value === day} onClick={() => {
                    setChosenDay(value)
                    setSlotId('')
                  }}>
                    <strong>{value === today ? `Hoy · ${formatSlotDay(value)}` : formatSlotDay(value)}</strong>
                    <small>{hasRoom(value) ? 'Con cupo' : 'Sin cupo para tu pedido'}</small>
                  </button>)}
                </div>
                <div className="slot-grid" role="group" aria-label="Horarios de horno">
                  {daySlots.map(value => {
                    const free = remaining(value, settings)
                    return <button key={value.id} type="button" aria-pressed={value.id === slot?.id} disabled={free < mass} onClick={() => setSlotId(value.id)}>
                      <strong>{value.label} h</strong><small>{free < mass ? 'Cupo insuficiente' : `${free} ${free === 1 ? 'cupo' : 'cupos'}`}</small>
                    </button>
                  })}
                </div>
              </> : <p className="muted">No hay turnos disponibles por el momento.</p>}
            </div>
          </fieldset>
          <fieldset disabled={busy} className="form-stack">
            <legend>Pago</legend>
            <div className="radio-grid">
              <label><input type="radio" name="payment" checked={payment === 'transferencia'} onChange={() => setPayment('transferencia')}/> Transferencia al alias</label>
              <label><input type="radio" name="payment" checked={payment === 'efectivo'} onChange={() => setPayment('efectivo')}/> Efectivo</label>
            </div>
            {payment === 'transferencia' && <small>Vas a ver el alias en la página de seguimiento.</small>}
            <label>Aclaraciones <small>(opcional)</small><textarea name="notes" maxLength={500} rows={3}/></label>
          </fieldset>
          {error && <p className="banner warning" role="alert">{error}</p>}
          <button className="button primary" disabled={!canSubmit || busy} type="submit">{busy ? 'Registrando pedido…' : 'Confirmar pedido'}</button>
        </form>
      </div>}
  </div>
}
