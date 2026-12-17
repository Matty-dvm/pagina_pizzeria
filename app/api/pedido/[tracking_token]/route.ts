import { NextResponse } from 'next/server'
import { getTracking } from '@/lib/db'

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }

export async function GET(_request: Request, { params }: { params: Promise<{ tracking_token: string }> }) {
  const { tracking_token: token } = await params
  try {
    const order = await getTracking(token, process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000')
    return NextResponse.json(order ?? { error: 'Pedido no encontrado.' }, { status: order ? 200 : 404, headers })
  } catch {
    return NextResponse.json({ error: 'Seguimiento temporalmente indisponible.' }, { status: 503, headers })
  }
}
