import Link from 'next/link'
import { adminPassword, isAdmin } from '@/lib/admin'
import { database, hasDatabase, orderColumns } from '@/lib/db'
import { addDays, buenosAiresDay, isDateKey, money, orderTurn, remaining, statusFlow, statusLabel, whatsapp, type Order, type Product, type Settings, type Slot } from '@/lib/domain'
import { addSlot, login, logout, updateOrder, updateProduct, updateSlot, updateStore, saveWeeklyHours } from './actions'
import { AdminRefresh } from '@/components/admin-refresh'

import { AdminNotifications } from '@/components/admin-notifications'
import { WeeklyHours } from '@/components/weekly-hours'
import { AdminDateFilter } from '@/components/admin-date-filter'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Administración', robots: { index: false, follow: false } }

const notices: Record<string, string> = {
  ok: 'Cambios guardados.', config: 'Configurá Supabase y la contraseña del panel.',
  login: 'Contraseña incorrecta.', limit: 'Hay demasiados intentos. Volvé a probar en cinco minutos.',
  error: 'No se pudo completar el cambio. Volvé a intentarlo.', invalid: 'Revisá los datos ingresados.',
  conflict: 'El pedido cambió. Revisá su estado actual.', duplicate: 'Los turnos de ese rango ya existen.',
  hours_saved: 'Horarios semanales guardados.',
  hours: 'En cada día abierto, cargá entre 1 y 12 horarios en formato HH:MM.',
  business: 'Cargá el alias y el WhatsApp reales antes de habilitar pedidos.',
}

function OrderAction({ order, date, page, action, children }: { order: Order; date?: string; page: number; action: string; children: string }) {
  return <form action={updateOrder}>
    <input type="hidden" name="id" value={order.id}/><input type="hidden" name="date" value={date}/>
    <input type="hidden" name="pagina" value={page}/><input type="hidden" name="status" value={order.order_status}/><input type="hidden" name="action" value={action}/>
    <button className={`button ${action === 'advance' ? 'primary' : 'outline'}`}>{children}</button>
  </form>
}

export default async function Page({ searchParams }: {
  searchParams: Promise<{ fecha?: string; resultado?: string; pagina?: string; pedido?: string }>
}) {
  const { fecha, resultado, pagina, pedido } = await searchParams
  const today = buenosAiresDay()
  const date = typeof fecha === 'string' && isDateKey(fecha) ? fecha : undefined
  const productionDate = date ?? today
  const tomorrow = addDays(today, 1)
  const page = typeof pagina === 'string' && /^[1-9]\d{0,4}$/.test(pagina) ? Number(pagina) : 1
  const orderNumber = typeof pedido === 'string' && /^[1-9]\d{0,9}$/.test(pedido) && Number(pedido) <= 2147483647 ? Number(pedido) : null
  const pageSize = 24
  const offset = (page - 1) * pageSize
  const configured = hasDatabase() && !!adminPassword()
  const notice = resultado && notices[resultado]

  if (!configured || !(await isAdmin())) return <div className="shell flow-page login-page">
    <p className="eyebrow red">SABORES PIZZERÍA</p><h1>Administración</h1>
    <form action={login} className="surface form-stack">
      <h2>Acceso al panel</h2>
      {!configured && <p className="banner warning">Configurá Supabase y la contraseña del panel para ingresar.</p>}
      {configured && notice && <p className="banner warning" role="alert">{notice}</p>}
      <label>Contraseña<input name="password" type="password" autoComplete="current-password" maxLength={160} required disabled={!configured}/></label>
      <button className="button primary" disabled={!configured}>Ingresar</button>
    </form>
  </div>

  const db = database()
  const scheduleSync = await db.rpc('sync_weekly_slots')
  const scheduleAvailable = !scheduleSync.error
  let feed = db.from('orders').select(orderColumns).order('order_number', { ascending: false })
  if (orderNumber) feed = feed.eq('order_number', orderNumber)
  else if (date) feed = feed.eq('time_slots.date', date)
  const [store, catalog, turns, orders, listed, weekly] = await Promise.all([
    db.from('store_settings').select('is_open,preorder_mode,max_pizzas_per_slot').eq('id', 1).single<Settings>(),
    db.from('products').select('id,name,available,category').order('category').order('name'),
    db.from('time_slots').select('id,date,label,max_capacity,reserved_count,active').gte('date', date ?? today).lte('date', date ?? addDays(today, 30)).order('date').order('label'),
    db.from('orders').select(orderColumns).eq('time_slots.date', productionDate).is('cancelled_at', null)
      .order('order_number'),
    feed.range(offset, offset + pageSize),
    scheduleAvailable ? db.from('weekly_hours').select('weekday,times') : null,
  ])
  if (store.error || catalog.error || turns.error || orders.error || listed.error) throw new Error('No se pudo cargar la operación')
  const settings = store.data
  const week = new Map((weekly?.data ?? []).map(item => [item.weekday, item.times as string[]]))
  const weekdays = [[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'],
    [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo']] as const
  const products = catalog.data as Pick<Product, 'id' | 'name' | 'available' | 'category'>[]
  const slots = turns.data as (Slot & { active: boolean })[]
  const dayOrders = (orders.data as unknown as Order[])
    .sort((a, b) => a.time_slots.label.localeCompare(b.time_slots.label) || a.order_number - b.order_number)
  const shown = (listed.data as unknown as Order[]).slice(0, pageSize)
  const pageHref = (target: number) => `/admin?pagina=${target}${date ? `&fecha=${date}` : ''}#pedidos`
  const flavors = new Map<string, number>()
  let pizzas = 0
  let pendingPizzas = 0
  let paid = 0
  let pendingAmount = 0

  for (const order of dayOrders) {
    pizzas += order.pizza_count
    if (order.order_status === 'recibido') pendingPizzas += order.pizza_count
    if (order.payment_status === 'paid') paid += order.total_amount
    else pendingAmount += order.total_amount
    for (const item of order.order_items) {
      for (const [name, count] of Object.entries(item.oven_pizzas)) {
        flavors.set(name, (flavors.get(name) ?? 0) + count * item.quantity)
      }
    }
  }

  return <div className="shell flow-page admin-page">
    <AdminRefresh/>
    <div className="section-heading">
      <div><p className="eyebrow red">OPERACIÓN DE LA PIZZERÍA</p><h1>Administración</h1></div>
      <div className="admin-toolbar"><AdminNotifications/><form action={logout}><button className="button outline">Cerrar sesión</button></form></div>
    </div>
    {notice && <p className={`banner ${['ok', 'hours_saved'].includes(resultado ?? '') ? '' : 'warning'}`} role="status">{notice}</p>}
    <div className="surface form-stack">
      <p className="split"><strong>{settings.is_open ? 'Pedidos abiertos' : 'Pedidos pausados'}</strong>
        <span>{settings.preorder_mode ? 'Preventa activa' : 'Turnos solo para hoy'}</span></p>
      <form action={updateStore}>
        <input type="hidden" name="date" value={date}/><input type="hidden" name="field" value="is_open"/>
        <input type="hidden" name="enabled" value={String(!settings.is_open)}/>
        <button className="button primary admin-main">{settings.is_open ? 'Pausar pedidos por hoy' : 'Abrir pedidos'}</button>
      </form>
      <form action={updateStore}>
        <input type="hidden" name="date" value={date}/><input type="hidden" name="field" value="preorder_mode"/>
        <input type="hidden" name="enabled" value={String(!settings.preorder_mode)}/>
        <button className="button outline">{settings.preorder_mode ? 'Desactivar preventa' : 'Activar preventa'}</button>
      </form>
    </div>
    <section className="surface form-stack" aria-label="Resumen de producción">
      <h2>{date && date !== today ? `Producción · ${date.split('-').reverse().join('/')}` : 'Producción de hoy'}</h2>
      <div className="metric-grid">
        <div><span>Masas programadas</span><strong>{pizzas}</strong></div>
        <div><span>Masas por preparar</span><strong>{pendingPizzas}</strong></div>
        <div><span>Cobrado</span><strong>{money(paid)}</strong></div>
        <div><span>Por cobrar</span><strong>{money(pendingAmount)}</strong></div>
      </div>
      {flavors.size > 0 && <ul className="flavor-list">{[...flavors.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'))
        .map(([name, count]) => <li key={name}><strong>{count.toLocaleString('es-AR')}</strong> {name}</li>)}</ul>}
    </section>

    <section id="pedidos" className="admin-orders form-stack">
      <div className="split"><h2>{orderNumber ? `Pedido #${orderNumber}` : 'Pedidos'}</h2></div>
      <div className="surface admin-filters">
        <div className="filter-links" aria-label="Filtros de pedidos">
          <Link aria-current={!date && !orderNumber ? 'true' : undefined} className={!date && !orderNumber ? 'current' : ''} href="/admin#pedidos">Todos</Link>
          <Link aria-current={date === today ? 'true' : undefined} className={date === today ? 'current' : ''} href={`/admin?fecha=${today}#pedidos`}>Hoy</Link>
          <Link aria-current={date === tomorrow ? 'true' : undefined} className={date === tomorrow ? 'current' : ''} href={`/admin?fecha=${tomorrow}#pedidos`}>Mañana</Link>
        </div>
        <AdminDateFilter date={date}/>
      </div>
      {!shown.length && <p className="surface empty-state">{date ? 'No hay pedidos programados para este día.' : 'No hay pedidos para mostrar.'}</p>}
      {shown.map(order => {
        const next = statusFlow[statusFlow.indexOf(order.order_status) + 1]
        const label = order.cancelled_at ? 'Cancelado' : statusLabel(order.order_status, order.delivery_type)
        const message = {
          recibido: '¡Recibimos tu pedido!', en_horno: '¡Tu pizza ya está en el horno!',
          en_camino: order.delivery_type === 'retiro' ? '¡Tu pedido está listo para retirar!' : '¡Ya salió tu pedido!',
          entregado: '¡Tu pedido fue entregado!',
        }[order.order_status]
        return <article key={order.id} className="surface form-stack order-card" data-order-status={order.cancelled_at ? 'cancelado' : order.order_status}>
          <div className="split"><h3>#{order.order_number} · {order.customer_name}</h3><span className="pill">{label}</span></div>
          <p>{orderTurn(order.time_slots)} · {order.delivery_type === 'retiro' ? 'Retiro' : `${order.delivery_zone_name} · ${order.delivery_address}`}</p>
          <ul className="summary-lines">{order.order_items.map(item => <li key={item.id}><span>{item.quantity} × {item.product_name}</span></li>)}</ul>
          {order.notes && <p className="preserve-wrap">{order.notes}</p>}
          <p><strong>{money(order.total_amount)}</strong> · {order.payment_method === 'efectivo' ? 'Efectivo' : 'Transferencia'} · {order.payment_status === 'paid' ? 'Pago confirmado' : 'Pago pendiente'}</p>
          {!order.cancelled_at && <div className="action-line">
            {next && <OrderAction order={order} date={date} page={page} action="advance">{statusLabel(next, order.delivery_type)}</OrderAction>}
            {order.payment_status === 'pending' && <OrderAction order={order} date={date} page={page} action="pay">Confirmar pago</OrderAction>}
            <a className="text-button" href={whatsapp(order.customer_phone, `Hola, ${order.customer_name}. ${message} Pedido #${order.order_number} · Sabores Pizzería.`)} target="_blank" rel="noopener noreferrer">Avisar por WhatsApp</a>
          </div>}
          {!order.cancelled_at && order.order_status === 'recibido' && order.payment_status === 'pending' && <details>
            <summary>Cancelar y liberar cupo</summary>
            <OrderAction order={order} date={date} page={page} action="cancel">Confirmar cancelación</OrderAction>
          </details>}
        </article>
      })}
      {!orderNumber && (page > 1 || listed.data.length > pageSize) && <nav className="split" aria-label="Páginas de pedidos">
        {page > 1 ? <Link className="button outline" href={pageHref(page - 1)}>Anterior</Link> : <span/>}
        <span>Página {page}</span>
        {listed.data.length > pageSize ? <Link className="button outline" href={pageHref(page + 1)}>Siguiente</Link> : <span/>}
      </nav>}
    </section>

    <section className="surface form-stack">
      <h2>Horario semanal</h2>
      {scheduleAvailable && !weekly?.error ? <form action={saveWeeklyHours} className="form-stack">
        <input type="hidden" name="date" value={date}/>
        <p className="muted">Marcá los días que abrís y escribí los horarios de cada turno separados por comas. Activá preventa para mostrar días futuros.</p>
        <div className="weekly-grid">{weekdays.map(([weekday, label]) => <WeeklyHours
          key={`${weekday}:${(week.get(weekday) ?? []).join(',')}`} weekday={weekday} label={label} times={week.get(weekday) ?? []}/>)}</div>
        <button className="button primary weekly-save">Guardar horario semanal</button>
      </form> : <p className="banner warning">No se pudo cargar el horario semanal. Si todavía falta instalarlo, ejecutá la migración 003 en Supabase.</p>}
    </section>

    <section className="surface form-stack">
      <h2>Turnos de horno</h2>
      <p className="muted">Usá los interruptores para hacer excepciones en fechas puntuales.</p>
      <ul className="summary-lines">{slots.map(slot => <li key={slot.id}>
        <span><strong>{orderTurn(slot)}</strong> · {remaining(slot, settings)} cupos libres</span>
        <form action={updateSlot}>
          <input type="hidden" name="date" value={date}/><input type="hidden" name="id" value={slot.id}/>
          <input type="hidden" name="enabled" value={String(!slot.active)}/>
          <button role="switch" aria-label={`Turno de las ${slot.label}`} aria-checked={slot.active} className="toggle"><span/>{slot.active ? 'Activo' : 'Pausado'}</button>
        </form>
      </li>)}</ul>
      <form className="slot-form" action={addSlot}>
        <input type="hidden" name="date" value={date}/>
        <label>Fecha<input type="date" name="slot_date" min={today} defaultValue={productionDate < today ? today : productionDate} required/></label>
        <label>Repetir hasta <small>(opcional)</small><input name="slot_until" type="date" min={today}/></label>
        <label>Horario<input type="time" name="label" required/></label>
        <label>Cupo<input type="number" name="capacity" min={1} max={settings.max_pizzas_per_slot} placeholder={String(settings.max_pizzas_per_slot)}/></label>
        <button className="button outline">Guardar turnos</button>
        <p className="slot-help muted">Con fecha final, se agrega ese horario cada día del rango, hasta 31 días. Activá preventa para ofrecer días futuros.</p>
      </form>
    </section>

    <section className="surface form-stack">
      <h2>Productos</h2>
      <ul className="summary-lines">{products.map(product => <li key={product.id}>
        <strong>{product.name}</strong>
        <form action={updateProduct}>
          <input type="hidden" name="id" value={product.id}/><input type="hidden" name="date" value={date}/>
          <input type="hidden" name="available" value={String(!product.available)}/>
          <button role="switch" aria-label={product.name} aria-checked={product.available} className="toggle"><span/>{product.available ? 'Activo' : 'Pausado'}</button>
        </form>
      </li>)}</ul>
    </section>
  </div>
}
