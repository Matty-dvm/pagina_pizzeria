'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { cartKey, type CartItem } from '@/lib/domain'

const storageKey = 'sabores.cart.v1'
const listeners = new Set<() => void>()
const empty: CartItem[] = []
let rawCache: string | null = null
let itemCache = empty
let clientReady = false

function readStorage() {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (raw !== rawCache) {
      rawCache = raw
      const parsed: unknown = JSON.parse(raw ?? 'null')
      itemCache = Array.isArray(parsed) ? parsed.filter(item =>
        item && typeof item.productId === 'string' && (item.secondId === undefined || typeof item.secondId === 'string')
        && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 20).slice(0, 30) : empty
    }
  } catch {
    // Keep the in-memory cart when storage is unavailable.
  }
  return itemCache
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  window.addEventListener('storage', callback)
  clientReady = true
  return () => {
    listeners.delete(callback)
    window.removeEventListener('storage', callback)
  }
}

function save(next: CartItem[]) {
  itemCache = next
  rawCache = JSON.stringify(next)
  try {
    window.localStorage.setItem(storageKey, rawCache)
  } catch {
    // Checkout remains usable with a cart stored in memory.
  }
  listeners.forEach(listener => listener())
}

function update(item: CartItem, delta: number) {
  const cart = readStorage()
  const key = cartKey(item)
  const line = cart.find(value => cartKey(value) === key)
  if (!line) {
    if (delta > 0 && cart.length < 30) save([...cart, { ...item, quantity: delta }])
    return
  }
  save(cart.map(value => cartKey(value) === key ? { ...value, quantity: Math.min(20, value.quantity + delta) } : value)
    .filter(value => value.quantity > 0))
}

const context = createContext({ items: empty, ready: false, update, clear: () => save(empty), remove: (_item: CartItem) => {} })

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, readStorage, () => empty)
  const ready = useSyncExternalStore(subscribe, () => clientReady, () => false)
  return <context.Provider value={{
    items, ready, update, clear: () => save(empty),
    remove: item => save(readStorage().filter(line => cartKey(line) !== cartKey(item))),
  }}>{children}</context.Provider>
}

export const useCart = () => useContext(context)
