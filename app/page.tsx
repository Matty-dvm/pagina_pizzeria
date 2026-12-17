import { Menu } from '@/components/menu'
import { getCatalog } from '@/lib/db'

export const dynamic = 'force-dynamic'
export default async function Page() {
  return <Menu catalog={await getCatalog(false)}/>
}
