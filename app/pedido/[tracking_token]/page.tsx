import { notFound } from 'next/navigation'
import { TrackingPanel } from '@/components/tracking'
import { getTracking } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Seguimiento del pedido', robots: { index: false, follow: false } }

export default async function Page({ params }: { params: Promise<{ tracking_token: string }> }) {
  const { tracking_token: token } = await params
  const order = await getTracking(token, process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000')
  if (!order) notFound()
  return <TrackingPanel key={token} initial={order} token={token}/>
}
