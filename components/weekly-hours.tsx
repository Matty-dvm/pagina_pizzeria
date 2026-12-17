'use client'

import { useState } from 'react'

export function WeeklyHours({ weekday, label, times }: { weekday: number; label: string; times: string[] }) {
  const [open, setOpen] = useState(times.length > 0)
  return <div className="weekly-row">
    <label className="weekly-day">
      <input type="checkbox" name={`open-${weekday}`} value="yes" checked={open} onChange={event => setOpen(event.target.checked)}/>
      {label}
    </label>
    <label className="weekly-times"><span className="sr-only">Horarios del {label.toLowerCase()}</span>
      <input name={`hours-${weekday}`} defaultValue={times.map(time => time.slice(0,5)).join(', ')}
        placeholder={open ? '20:00, 20:30, 21:00' : 'Cerrado'} disabled={!open} required={open} maxLength={96}/>
    </label>
  </div>
}
