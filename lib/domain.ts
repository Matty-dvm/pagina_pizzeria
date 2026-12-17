export const categories = [
  ['pizzas', 'Pizzas'], ['combos', 'Combos'], ['bebidas', 'Bebidas'], ['extras', 'Extras'],
] as const

export type Category = typeof categories[number][0]
export type Product = {
  id: string
  name: string
  description: string
  price: number
  category: Category
  available: boolean
  allow_half_and_half: boolean
  image_url: string | null
  oven_pizzas: Record<string, number>
}

export type Settings = {
  is_open: boolean
  closed_message: string
  max_pizzas_per_slot: number
  preorder_mode: boolean
  bank_alias: string
  whatsapp_phone: string
}

export type Zone = { id: string; name: string; fee: number }
export type Slot = { id: string; date: string; label: string; max_capacity: number; reserved_count: number }
export type Catalog = {
  settings: Settings
  products: Product[]
  zones: Zone[]
  slots: Slot[]
  demo?: boolean
}
export type CartItem = { productId: string; secondId?: string; quantity: number }
export type Status = 'recibido' | 'en_horno' | 'en_camino' | 'entregado'
export type OrderItem = {
  id: string; product_name: string; quantity: number; unit_price: number; oven_pizzas: Record<string, number>
}
export type Order = {
  id: string
  order_number: number
  customer_name: string
  customer_phone: string
  delivery_type: 'retiro' | 'envio'
  delivery_zone_name: string | null
  delivery_address: string | null
  shipping_fee: number
  payment_method: 'transferencia' | 'efectivo'
  payment_status: 'pending' | 'paid'
  order_status: Status
  total_amount: number
  notes: string | null
  time_slots: Pick<Slot, 'date' | 'label'>
  order_items: OrderItem[]
  pizza_count: number
  cancelled_at: string | null
}
export type Tracking = Omit<Order, 'customer_phone' | 'pizza_count'> & {
  alias: string
  phone: string
  trackingUrl: string
}

export const statusFlow: Status[] = ['recibido', 'en_horno', 'en_camino', 'entregado']
const dateSettings = { timeZone: 'America/Argentina/Buenos_Aires' }
const moneyFormat = new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS', maximumFractionDigits: 0, minimumFractionDigits: 0,
})
export const money = (amount: number) => moneyFormat.format(amount)
export const cartKey = ({ productId, secondId }: CartItem) => [productId, secondId].filter(Boolean).sort().join('/')
export const remaining = (slot: Slot, settings: Settings) =>
  Math.max(0, Math.min(slot.max_capacity, settings.max_pizzas_per_slot) - slot.reserved_count)
export const whatsapp = (phone: string, message: string) => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
export const statusLabel = (status: Status, delivery: Order['delivery_type']) => ({
  recibido: 'Recibido', en_horno: 'En el horno', en_camino: delivery === 'retiro' ? 'Listo para retirar' : 'En camino',
  entregado: 'Entregado',
})[status]
export const orderTurn = (slot: Pick<Slot, 'date' | 'label'>) => `${slot.date.split('-').reverse().join('/')} · ${slot.label} h`
export const buenosAiresDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', dateSettings).format(now)
export const buenosAiresClock = (now = new Date()) =>
  new Intl.DateTimeFormat('en-GB', { ...dateSettings, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)

export function argentinaPhone(input: string) {
  const digits = input.replace(/[^0-9]/g, '')
  if (/^549\d{10}$/.test(digits)) return digits
  if (/^54\d{10}$/.test(digits)) return '549' + digits.slice(2)
  if (/^\d{10}$/.test(digits)) return '549' + digits
  return null
}

export function describeItem(item: CartItem, products: Product[]) {
  const first = products.find(({ id }) => id === item.productId)
  const second = products.find(({ id }) => id === item.secondId)
  if (!first?.available || (item.secondId && (!second?.available || !first.allow_half_and_half || !second.allow_half_and_half || first.id === second.id))) {
    return null
  }
  const pizzas = first.category === 'pizzas' ? 1 : Object.values(first.oven_pizzas).reduce((sum, count) => sum + count, 0)
  return {
    name: second ? `Mitad ${first.name} / Mitad ${second.name}` : first.name,
    price: Math.max(first.price, second?.price ?? 0),
    pizzas,
  }
}

export function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}

export function addDays(value: string, count: number) {
  const date = new Date(value)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

const formatDay = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
})
export const formatSlotDay = (value: string) => formatDay.format(new Date(value))
