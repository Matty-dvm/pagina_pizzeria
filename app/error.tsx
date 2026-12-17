'use client'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="shell flow-page">
    <h1>Hubo un problema al cargar</h1>
    <p>Podés volver a intentar en unos segundos.</p>
    <button className="button primary" onClick={reset}>Reintentar</button>
  </div>
}
