import type { Metadata } from 'next'
import Link from 'next/link'
import { CartProvider } from '@/components/cart'
import { Header } from '@/components/header'
import { Flame } from '@/components/icons'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Sabores · Pizzería artesanal', template: '%s · Sabores' },
  description: 'Pizzas caseras, combos y turnos de horno. Pedí en Sabores.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es-AR" data-scroll-behavior="smooth"><body>
    <CartProvider>
      <Header/>
      <main id="contenido">{children}</main>
      <footer className="footer"><div className="shell footer-inner">
        <span className="footer-brand"><Flame/> Sabores Pizzería</span>
        <span>Pizzas caseras · Zona Norte</span>
        <Link href="/admin">Administración</Link>
      </div></footer>
    </CartProvider>
  </body></html>
}
