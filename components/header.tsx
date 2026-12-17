'use client'

import Link from 'next/link'
import { useCart } from './cart'
import { Bag, Flame } from './icons'

export function Header() {
  const { items } = useCart()
  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  return <header className="top">
    <div className="shell top-inner">
      <Link href="/" className="brand" aria-label="Sabores Pizzería, inicio">
        <span className="brand-mark"><Flame size={25}/></span>
        <span>Sabores <small>PIZZERÍA ARTESANAL</small></span>
      </Link>
      <nav aria-label="Principal" className="top-nav">
        <Link className="nav-menu" href="/#menu">Menú</Link>
        <Link className="cart-top" href="/checkout"><Bag/> <span>Mi pedido</span><b>{count}</b></Link>
      </nav>
    </div>
  </header>
}
