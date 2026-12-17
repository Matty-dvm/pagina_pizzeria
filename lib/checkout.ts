import { argentinaPhone, type CartItem } from './domain'

export const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)

export function readCheckout(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const phone = typeof input.phone === 'string' && input.phone.length <= 25 ? argentinaPhone(input.phone) : null
  const address = typeof input.address === 'string' ? input.address.trim() : ''
  const notes = typeof input.notes === 'string' ? input.notes.trim() : ''
  const { deliveryType, paymentMethod, zoneId, slotId, requestId, expectedTotal } = input
  if (name.length < 2 || name.length > 100 || !phone || notes.length > 500 || !uuid(slotId) || !uuid(requestId)) return null
  if (typeof expectedTotal !== 'number' || !Number.isSafeInteger(expectedTotal) || expectedTotal < 0 || expectedTotal > 2147483647) return null
  if (deliveryType !== 'retiro' && deliveryType !== 'envio') return null
  if (deliveryType === 'envio' && (!uuid(zoneId) || address.length < 5 || address.length > 250)) return null
  if (paymentMethod !== 'efectivo' && paymentMethod !== 'transferencia') return null
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 30) return null
  const items: CartItem[] = []
  const seen = new Set<string>()
  for (const item of input.items) {
    if (!item || !uuid(item.productId) || (item.secondId != null && !uuid(item.secondId))) return null
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) return null
    const pair = [item.productId, item.secondId].filter(Boolean).map(id => id.toLowerCase()).sort()
    const key = pair.join('/')
    if (seen.has(key)) return null
    seen.add(key)
    items.push({ productId: pair[0], ...(pair[1] && { secondId: pair[1] }), quantity: item.quantity })
  }
  items.sort((a, b) => (a.productId + (a.secondId ?? '')).localeCompare(b.productId + (b.secondId ?? '')))
  return {
    name, phone, deliveryType, paymentMethod, slotId: slotId.toLowerCase(), requestId: requestId.toLowerCase(), items, notes, expectedTotal,
    address: deliveryType === 'envio' ? address : null, zoneId: deliveryType === 'envio' ? zoneId as string : null,
  }
}
