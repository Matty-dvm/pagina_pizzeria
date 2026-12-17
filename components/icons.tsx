import type { ReactNode } from 'react'

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
}
export const Flame = ({ size }: { size?: number }) => <Icon size={size}><path d="M12 22c-4.5 0-7-3-7-6.5C5 11 8.5 9 9 5c1.8 1 2.5 3 2.5 4.5 2-2 3-4.5 2-7.5 4 3 5.5 7.5 5.5 12 0 4.5-3 8-7 8Z"/><path d="M12 22c-1.8 0-3-1.4-3-3 0-2 1.6-3.4 3-5 1.4 1.6 3 3 3 5 0 1.6-1.2 3-3 3Z"/></Icon>
export const Bag = () => <Icon><path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></Icon>
export const Pizza = () => <Icon><path d="M12 22 3 5a16 16 0 0 1 18 0l-9 17Z"/><path d="M5 8a12 12 0 0 1 14 0M10 10h.01M14 12h.01M11 15h.01" strokeWidth="2.2"/></Icon>
export const Clock = () => <Icon><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></Icon>
export const Pin = () => <Icon><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.25"/></Icon>
export const Plus = () => <Icon size={16}><path d="M12 5v14M5 12h14"/></Icon>
export const Minus = () => <Icon size={16}><path d="M5 12h14"/></Icon>
export const Close = () => <Icon><path d="m6 6 12 12M18 6 6 18"/></Icon>
