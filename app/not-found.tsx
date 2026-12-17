import Link from 'next/link'

export default function NotFound() {
  return <div className="shell flow-page">
    <h1>No encontramos esta página</h1>
    <p>Si buscabas un pedido, revisá el enlace de seguimiento.</p>
    <Link href="/" className="button primary">Volver al menú</Link>
  </div>
}
