import { isAdmin } from '@/lib/admin'
import { database } from '@/lib/db'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET() {
  if (!(await isAdmin())) return Response.json([], { status: 401, headers })
  const { data, error } = await database().from('orders')
    .select('id,order_number,customer_name,created_at').order('created_at', { ascending: false })
    .order('order_number', { ascending: false }).limit(50)
  return Response.json(data ?? [], { status: error ? 503 : 200, headers })
}
