'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { adminCookie, adminPassword, matchesPassword, requireAdmin, sessionSeconds, signAdminSession } from '@/lib/admin'
import { database, hasDatabase } from '@/lib/db'
import { uuid } from '@/lib/checkout'
import { addDays, buenosAiresClock, buenosAiresDay, isDateKey, statusFlow, type Status } from '@/lib/domain'

const settingRefresh = () => {
  revalidatePath('/')
  revalidatePath('/checkout')
  revalidatePath('/admin')
}
const dayPattern = /^\d{4}-\d{2}-\d{2}$/
const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/

function finish(form: FormData, result: string) {
  const date = String(form.get('date') ?? '')
  const page = String(form.get('pagina') ?? '')
  redirect(`/admin?resultado=${result}${dayPattern.test(date) ? `&fecha=${date}` : ''}${/^[1-9]\d{0,4}$/.test(page) ? `&pagina=${page}#pedidos` : ''}`)
}

export async function login(form: FormData) {
  const secret = adminPassword()
  if (!secret || !hasDatabase()) redirect('/admin?resultado=config')
  const password = String(form.get('password') ?? '')
  if (!matchesPassword(password, secret)) {
    const { data: allowed, error } = await database().rpc('allow_admin_login')
    if (error) redirect('/admin?resultado=error')
    redirect(allowed ? '/admin?resultado=login' : '/admin?resultado=limit')
  }
  const { data: allowed, error } = await database().rpc('allow_admin_login')
  if (error) redirect('/admin?resultado=error')
  if (!allowed) redirect('/admin?resultado=limit')
  const jar = await cookies()
  jar.set(adminCookie, signAdminSession(secret), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/admin', maxAge: sessionSeconds,
  })
  redirect('/admin')
}

export async function logout() {
  const jar = await cookies()
  jar.set(adminCookie, '', { path: '/admin', maxAge: 0 })
  redirect('/admin')
}

export async function updateStore(form: FormData) {
  await requireAdmin()
  const field = form.get('field')
  const enabled = form.get('enabled') === 'true'
  if (field !== 'is_open' && field !== 'preorder_mode') finish(form, 'invalid')
  const db = database()
  if (field === 'is_open' && enabled) {
    const { data, error } = await db.from('store_settings').select('bank_alias,whatsapp_phone').eq('id', 1).single()
    if (error || !data) finish(form, 'error')
    if (!data?.bank_alias?.trim() || data.bank_alias === 'CAMBIAR.ALIAS' || data.whatsapp_phone === '5491100000000') finish(form, 'business')
  }
  const { error } = await db.from('store_settings').update({ [String(field)]: enabled }).eq('id', 1)
  settingRefresh()
  finish(form, error ? 'error' : 'ok')
}

export async function updateProduct(form: FormData) {
  await requireAdmin()
  const id = form.get('id')
  if (!uuid(id)) finish(form, 'invalid')
  const { error } = await database().from('products').update({ available: form.get('available') === 'true' }).eq('id', id)
  settingRefresh()
  finish(form, error ? 'error' : 'ok')
}

export async function updateOrder(form: FormData) {
  await requireAdmin()
  const id = form.get('id')
  const action = form.get('action')
  const status = form.get('status') as Status
  if (!uuid(id) || !['pay', 'advance', 'cancel'].includes(String(action)) || !statusFlow.includes(status)) finish(form, 'invalid')
  const { data, error } = await database().rpc('change_order', { p_id: id, p_action: action, p_expected: status })
  settingRefresh()
  finish(form, error ? 'error' : data ? 'ok' : 'conflict')
}

export async function addSlot(form: FormData) {
  await requireAdmin()
  const date = String(form.get('slot_date') ?? '')
  const until = String(form.get('slot_until') ?? '') || date
  const today = buenosAiresDay()
  const label = String(form.get('label') ?? '')
  const cap = String(form.get('capacity') ?? '')
  const capacity = Number(cap)
  if (!isDateKey(date) || !isDateKey(until) || date < today || until < date || until > addDays(date, 30)
    || !clockPattern.test(label) || (date === today && label <= buenosAiresClock())
    || (cap && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100))) finish(form, 'invalid')
  const db = database()
  const { data, error } = await db.from('store_settings').select('max_pizzas_per_slot').eq('id', 1).single()
  if (error || !data) finish(form, 'error')
  if (cap && capacity > data!.max_pizzas_per_slot) finish(form, 'invalid')
  const turns = []
  for (let day = date; day <= until; day = addDays(day, 1)) {
    turns.push({ date: day, label, max_capacity: cap ? capacity : data!.max_pizzas_per_slot })
  }
  const result = await db.from('time_slots')
    .upsert(turns, { onConflict: 'date,label', ignoreDuplicates: true }).select('id')
  settingRefresh()
  finish(form, result.error ? 'error' : result.data.length ? 'ok' : 'duplicate')
}

export async function updateSlot(form: FormData) {
  await requireAdmin()
  const id = form.get('id')
  if (!uuid(id)) finish(form, 'invalid')
  const db = database()
  const active = form.get('enabled') === 'true'
  let { error } = await db.from('time_slots').update({ active, weekly_managed: false }).eq('id', id)
  if (error?.code === 'PGRST204') {
    ({ error } = await db.from('time_slots').update({ active }).eq('id', id))
  }
  settingRefresh()
  finish(form, error ? 'error' : 'ok')
}


export async function saveWeeklyHours(form: FormData) {
  await requireAdmin()
  const days: Record<string, string[]> = {}
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const input = String(form.get(`hours-${weekday}`) ?? '').trim()
    const times = [...new Set(input.split(/[\s,]+/).filter(Boolean))].sort()
    if (times.length > 12 || times.some(time => !clockPattern.test(time))) finish(form, 'hours')
    if (form.get(`open-${weekday}`) !== 'yes') continue
    if (!times.length) finish(form, 'hours')
    days[String(weekday)] = times
  }
  const { error } = await database().rpc('sync_weekly_slots', { p_days: days })
  if (error) {
  console.error('Error horario semanal:', {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  })
}
  settingRefresh()
  finish(form, error ? 'error' : 'hours_saved')
}
