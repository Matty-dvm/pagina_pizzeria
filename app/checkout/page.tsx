import { Checkout } from '@/components/checkout'
import { getCatalog } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mi pedido' }

export default async function Page() {
  return <Checkout catalog={await getCatalog(true)}/>
}
