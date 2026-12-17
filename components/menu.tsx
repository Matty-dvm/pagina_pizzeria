'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { categories, describeItem, money, type Catalog, type Category, type Product } from '@/lib/domain'
import { useCart } from './cart'
import { Bag, Clock, Close, Flame, Pin, Pizza, Plus } from './icons'

const photographs: Record<string, string> = {
  Muzzarella: '/muzzarella.webp', Napolitana: '/napolitana.webp', Fugazzeta: '/fugazzeta.webp',
  Pepperoni: '/pepperoni.webp', 'Jamón y morrón': '/jamon.webp', 'Cuatro quesos': '/cuatro.webp',
}

export function Menu({ catalog }: { catalog: Catalog }) {
  const { products, settings, demo } = catalog
  const { items, update } = useCart()
  const [category, setCategory] = useState<Category>('pizzas')
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const eligible = products.filter(product => product.allow_half_and_half && product.available)
  const halves = first && second && first !== second ? describeItem({ productId: first, secondId: second, quantity: 1 }, products) : null
  const total = items.reduce((sum, item) => sum + (describeItem(item, products)?.price ?? 0) * item.quantity, 0)
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0)
  const displayed = products.filter(product => product.category === category)

  function add(product: Product) {
    update({ productId: product.id, quantity: 1 }, 1)
    setNotice(`${product.name} en el carrito`)
  }

  return <>
    <section className="hero">
      <div className="hero-visual" aria-hidden="true"/>
      <div className="shell hero-inner">
        <p className="eyebrow hero-kicker"><Flame size={17}/> DEL HORNO A TU MESA</p>
        <h1>Pizza casera,<br/> <em>bien hecha.</em></h1>
        <p className="hero-description">Masa artesanal, sabores de barrio y tu pizza recién salida del horno.</p>
        <a className="button primary" href="#menu">Ver el menú</a>
        <div className="hero-details"><span><Pin/> Zona Norte, Buenos Aires</span><span><Clock/> Retiro y envío por turno</span></div>
      </div>
    </section>

    <section id="menu" className="shell menu-section">
      {demo && <div className="banner">Vista de ejemplo · Los pedidos requieren configurar la tienda.</div>}
      {!settings.is_open && <div className="banner warning" role="status">{settings.closed_message}</div>}
      {settings.is_open && settings.preorder_mode && <div className="banner">Preventa abierta · Elegí un turno para los próximos días.</div>}
      <div className="section-heading">
        <div><p className="eyebrow red">COCINA DE BARRIO</p><h2>El menú</h2></div>
        {eligible.length > 1 && <button className="button outline" type="button" onClick={() => dialog.current?.showModal()}><Pizza/> Armar mitad y mitad</button>}
      </div>
      <div className="categories" aria-label="Categorías">
        {categories.map(([key, label]) => <button type="button" key={key} aria-pressed={category === key}
          className={category === key ? 'selected' : ''} onClick={() => setCategory(key)}>{label}</button>)}
      </div>
      <div className="menu-grid">
        {displayed.map(product => {
          const image = product.image_url || photographs[product.name]
          return <article className="product-card" key={product.id}>
            {image && <img className="product-photo" src={image} alt="" width={420} height={220} loading="lazy" referrerPolicy="no-referrer"/>}
            <div className="product-content">
              <h3>{product.name}</h3><p>{product.description}</p>
              <div className="product-bottom"><strong>{money(product.price)}</strong>
                <button type="button" className="add-button" aria-label={`Agregar ${product.name}`} onClick={() => add(product)}><Plus/> Agregar</button>
              </div>
            </div>
          </article>
        })}
        {!displayed.length && <p className="surface empty-state">Por ahora no hay productos en esta categoría.</p>}
      </div>
    </section>

    <dialog className="modal" ref={dialog} aria-labelledby="halves-title" onClose={() => { setFirst(''); setSecond('') }}>
      <div className="modal-heading"><h2 id="halves-title">Mitad y mitad</h2>
        <button className="icon-button" aria-label="Cerrar" onClick={() => dialog.current?.close()}><Close/></button></div>
      <p>Elegí dos sabores para una pizza grande. Pagás el precio del sabor más caro.</p>
      <div className="form-stack">
        <label>Primera mitad<select value={first} onChange={event => setFirst(event.target.value)}>
          <option value="">Elegí un sabor</option>{eligible.map(product => <option key={product.id} value={product.id} disabled={second === product.id}>{product.name}</option>)}
        </select></label>
        <label>Segunda mitad<select value={second} onChange={event => setSecond(event.target.value)}>
          <option value="">Elegí un sabor</option>{eligible.map(product => <option key={product.id} value={product.id} disabled={first === product.id}>{product.name}</option>)}
        </select></label>
        <button className="button primary" type="button" disabled={!halves} onClick={() => {
          if (!halves) return
          update({ productId: first, secondId: second, quantity: 1 }, 1)
          setNotice(`${halves.name} en el carrito`)
          dialog.current?.close()
        }}>{halves ? `Agregar · ${money(halves.price)}` : 'Agregar pizza'}</button>
      </div>
    </dialog>

    <span className="sr-only" role="status">{notice} {quantity > 0 && `${quantity} productos en total.`}</span>
    {quantity > 0 && <div className="cart-dock"><Link href="/checkout" className="button primary">
      <Bag/><span>Ver pedido · {quantity}</span><strong>{money(total)}</strong>
    </Link></div>}
  </>
}
