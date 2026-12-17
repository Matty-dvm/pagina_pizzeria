import { NextResponse } from 'next/server'
import { database, hasDatabase } from '@/lib/db'
import { readCheckout } from '@/lib/checkout'

const conflicts: Record<string, string> = {
  STORE_CLOSED: 'La pizzería pausó los pedidos.',
  STORE_UNCONFIGURED: 'La tienda todavía está preparando sus datos de contacto.',
  PRICE_CHANGED: 'El importe cambió. Revisá el nuevo total antes de confirmar.',
  SLOT_UNAVAILABLE: 'Ese turno ya no está disponible. Elegí otro.',
  SLOT_FULL: 'Ya no hay cupo para tu carrito en ese turno. Elegí otro.',
  ZONE_UNAVAILABLE: 'Esa zona de envío ya no está disponible.',
  PRODUCT_UNAVAILABLE: 'Uno de los productos ya no está disponible. Revisá tu carrito.',
  INVALID_HALVES: 'Esa combinación de mitades ya no está disponible.',
  REQUEST_CHANGED: 'Ya se registró un pedido anterior con esta solicitud.',
}

export async function POST(request: Request) {
  if (!hasDatabase()) return NextResponse.json({ error: 'Los pedidos todavía no están habilitados.' }, { status: 503 })
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Formato inválido.' }, { status: 415 })
  }
  let payload: ReturnType<typeof readCheckout>
  try {
    const reader = request.body?.getReader()
    if (!reader) throw new Error()
    const decoder = new TextDecoder()
    let bytes = 0
    let body = ''
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > 16_384) {
        await reader.cancel()
        return NextResponse.json({ error: 'El pedido es demasiado grande.' }, { status: 413 })
      }
      body += decoder.decode(chunk.value, { stream: true })
    }
    payload = readCheckout(JSON.parse(body + decoder.decode()))
  } catch {
    payload = null
  }
  if (!payload) return NextResponse.json({ error: 'Revisá los datos del pedido y el número de WhatsApp.' }, { status: 400 })

  try {
    const { data, error } = await database().rpc('place_order', { p: payload })
    if (error) {
      const message = conflicts[error.message]
      if (message) return NextResponse.json({ error: message }, { status: 409 })
      throw error
    }
    return NextResponse.json({ order: data, tracking_token: data.tracking_token }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'No pudimos verificar tu pedido. Reintentá con los mismos datos.' }, { status: 503 })
  }
}
