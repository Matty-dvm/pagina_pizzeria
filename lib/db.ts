import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { buenosAiresClock, buenosAiresDay, type Catalog, type Order, type Product, type Settings, type Slot, type Zone } from './domain'
import { demo } from './demo'

export function hasDatabase() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
}

export function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Falta configurar Supabase')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

const settingsColumns = 'is_open,closed_message,max_pizzas_per_slot,preorder_mode,bank_alias,whatsapp_phone'
const productColumns = 'id,name,description,price,category,available,allow_half_and_half,image_url,oven_pizzas'
export const orderColumns = 'id,order_number,customer_name,customer_phone,delivery_type,delivery_zone_name,delivery_address,shipping_fee,payment_method,payment_status,order_status,total_amount,notes,pizza_count,cancelled_at,time_slots!inner(date,label),order_items(id,product_name,quantity,unit_price,oven_pizzas)'

export async function getCatalog(includeSlots: boolean): Promise<Catalog> {
  if (!hasDatabase()) return demo
  const db = database()
  if (includeSlots) {
    const { error } = await db.rpc('sync_weekly_slots')
    if (error && error.code !== 'PGRST202') throw new Error('No se pudieron cargar los horarios semanales')
  }
  const [settings, products, zones, slots] = await Promise.all([
    db.from('store_settings').select(settingsColumns).eq('id', 1).single<Settings>(),
    db.from('products').select(productColumns).eq('available', true).order('price'),
    includeSlots ? db.from('delivery_zones').select('id,name,fee').eq('active', true).order('name') : null,
    includeSlots ? db.from('time_slots').select('id,date,label,max_capacity,reserved_count')
      .gte('date', buenosAiresDay()).eq('active', true).order('date').order('label').limit(500) : null,
  ])
  if (settings.error || products.error || zones?.error || slots?.error) throw new Error('No se pudo cargar el menú')
  const day = buenosAiresDay()
  const clock = buenosAiresClock()
  return {
    settings: { ...settings.data, bank_alias: '', whatsapp_phone: '' },
    products: products.data as Product[],
    zones: (zones?.data ?? []) as Zone[],
    slots: ((slots?.data ?? []) as Slot[]).filter(slot =>
      (slot.date === day && slot.label > clock) || (slot.date > day && settings.data.preorder_mode)),
  }
}

export async function getTracking(token: string, baseUrl: string) {
  if (!/^[a-f0-9]{32}$/.test(token) || !hasDatabase()) return null
  const db = database()
  const [order, settings] = await Promise.all([
    db.from('orders').select(orderColumns).eq('tracking_token', token).maybeSingle<Order>(),
    db.from('store_settings').select('bank_alias,whatsapp_phone').eq('id', 1).single(),
  ])
  if (order.error || settings.error) throw new Error('No se pudo cargar el pedido')
  if (!order.data) return null
  const { customer_phone, pizza_count, ...detail } = order.data
  return {
    ...detail,
    alias: detail.payment_method === 'transferencia' && detail.payment_status === 'pending' && !detail.cancelled_at
      ? settings.data.bank_alias : '',
    phone: settings.data.whatsapp_phone,
    trackingUrl: new URL(`/pedido/${token}`, baseUrl).toString(),
  }
}
