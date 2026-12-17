'use client'

import { useRouter } from 'next/navigation'

export function AdminDateFilter({ date }: { date?: string }) {
  const router = useRouter()
  return <label className="date-filter-label">Elegir fecha
    <input type="date" aria-label="Filtrar pedidos por fecha" value={date ?? ''}
      onChange={event => router.push(event.target.value ? `/admin?fecha=${event.target.value}#pedidos` : '/admin#pedidos', { scroll: false })}/>
  </label>
}
