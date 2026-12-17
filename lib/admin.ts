import 'server-only'
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const adminCookie = 'sabores_admin'
export const sessionSeconds = 8 * 60 * 60

const hash = (value: string) => createHash('sha256').update(value).digest()
const signature = (value: string, password: string) => createHmac('sha256', password).update('sabores-admin:' + value).digest('hex')
export const adminPassword = () => process.env.ADMIN_PASSWORD?.trim()

export function matchesPassword(input: string, secret: string) {
  return timingSafeEqual(hash(input), hash(secret))
}

export function signAdminSession(password: string) {
  const content = `${Math.floor(Date.now() / 1000) + sessionSeconds}.${randomUUID()}`
  return content + '.' + signature(content, password)
}

export async function isAdmin() {
  const secret = adminPassword()
  const session = (await cookies()).get(adminCookie)?.value
  if (!secret || !session || !/^\d+\.[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(session)) return false
  const [expiry, nonce, actual] = session.split('.')
  return Number(expiry) > Date.now() / 1000
    && timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(signature(expiry + '.' + nonce, secret), 'hex'))
}

export async function requireAdmin() {
  if (!(await isAdmin())) redirect('/admin')
}
