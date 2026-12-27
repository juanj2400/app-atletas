// =====================================================================
// NotasAtletas — «Notas» del Dashboard (`/admin/notas`): escribe una nota o recomendación y envíala a UN atleta.
// Le aparece como ventana emergente en su pantalla de Entrenar solo el día que la envías (athlete_notes, migración 76).
// Aquí queda el historial reciente, con opción de borrar una nota (si es de hoy, el atleta deja de verla).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { BOTON, BOTON_SEC, CAMPO, CONTENIDO_ADMIN, TARJETA } from '../lib/estilos'
import { fechaLocalISO, formatearFecha } from '../lib/fechas'

const MAX = 600

export default function NotasAtletas() {
  const [atletas, setAtletas] = useState([])
  const [notas, setNotas] = useState(null)
  const [atletaId, setAtletaId] = useState('')
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      const [a, n] = await Promise.all([
        supabase.from('profiles').select('id, nombre_completo, email').eq('rol', 'client').eq('activo', true).order('nombre_completo').limit(500),
        supabase.from('athlete_notes')
          .select('id, user_id, texto, fecha, atleta:profiles!user_id(nombre_completo, email)')
          .order('created_at', { ascending: false }).limit(50),
      ])
      if (cancelado) return
      if (a.error) return setError('No se pudieron cargar los atletas.')
      setAtletas(a.data)
      if (n.error) { setNotas([]); setError('No se pudieron cargar las notas. Revisa que la migración 76 esté aplicada.') } else setNotas(n.data)
    }
    cargar()
    return () => { cancelado = true }
  }, [version])

  async function enviar(e) {
    e.preventDefault()
    const limpio = texto.trim()
    if (!atletaId) return setError('Elige a qué atleta se la envías.')
    if (!limpio) return setError('Escribe la nota.')
    if (limpio.length > MAX) return setError(`La nota admite hasta ${MAX} caracteres.`)
    setEnviando(true)
    setError('')
    setAviso('')
    const { data, error: err } = await supabase.from('athlete_notes')
      .insert({ user_id: atletaId, texto: limpio, fecha: fechaLocalISO() }).select('id')
    setEnviando(false)
    if (err || !data?.length) return setError('No se pudo enviar la nota.')
    setTexto('')
    setAviso('Nota enviada: la verá hoy al abrir Entrenar.')
    setVersion((v) => v + 1)
  }

  async function borrar(n) {
    if (!window.confirm('¿Borrar esta nota?')) return
    const { data, error: err } = await supabase.from('athlete_notes').delete().eq('id', n.id).select('id')
    if (err || !data?.length) return setError('No se pudo borrar la nota.')
    setError('')
    setVersion((v) => v + 1)
  }

  return (
    <MarcoAdmin>
      <Encabezado titulo="Notas a atletas" volverA="/admin" textoVolver="Atletas" />
      <main className={`${CONTENIDO_ADMIN} flex flex-col gap-4`}>
        <p className="max-w-xl text-sm text-suave">Escribe una nota o recomendación para un atleta. Le aparece como ventana emergente en su pantalla de Entrenar solo el día que la envías.</p>
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <form onSubmit={enviar} className={`${TARJETA} flex flex-col gap-3 lg:sticky lg:top-4`}>
          <div>
            <label htmlFor="nota-atleta" className="text-sm font-semibold">Atleta</label>
            <select id="nota-atleta" value={atletaId} onChange={(e) => setAtletaId(e.target.value)} className={CAMPO}>
              <option value="">Elige un atleta...</option>
              {atletas.map((a) => <option key={a.id} value={a.id}>{a.nombre_completo || a.email}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="nota-texto" className="text-sm font-semibold">Nota o recomendación</label>
            <textarea id="nota-texto" rows={4} maxLength={MAX} value={texto} onChange={(e) => setTexto(e.target.value)} className={CAMPO} />
            <p className="text-xs text-suave">{texto.length}/{MAX}</p>
          </div>
          {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          {aviso && <p role="status" className="text-sm text-exito">{aviso}</p>}
          <button type="submit" disabled={enviando} className={BOTON}>{enviando ? 'Enviando...' : 'Enviar nota'}</button>
        </form>

        <section aria-label="Notas enviadas" className="flex min-w-0 flex-col gap-4">
        <h2 className="font-bold">Enviadas recientemente</h2>
        {!notas && !error && <p role="status" className="text-suave">Cargando...</p>}
        {notas?.length === 0 && <p className="text-suave">Todavía no has enviado notas.</p>}
        <ul className="flex flex-col gap-3">
          {notas?.map((n) => (
            <li key={n.id} className={`${TARJETA} flex flex-col gap-2`}>
              <p className="text-sm text-suave">{n.atleta?.nombre_completo || n.atleta?.email || 'Atleta'} · {formatearFecha(n.fecha)}</p>
              <p className="whitespace-pre-wrap">{n.texto}</p>
              <div><button type="button" onClick={() => borrar(n)} className={BOTON_SEC}>Borrar</button></div>
            </li>
          ))}
        </ul>
        </section>
        </div>
      </main>
    </MarcoAdmin>
  )
}
