// AvisoNotaEntrenador — ventana emergente con la nota o recomendación que el entrenador le envió al atleta HOY
// (athlete_notes, migración 76). Solo muestra las del día de hoy (fecha local) y al cerrarla recuerda, en este
// dispositivo, que ya se vio (localStorage, con try/catch: es solo una comodidad). Lectura con caché para uso sin señal.
// Si la tabla aún no existe (migración sin aplicar) no muestra nada ni rompe la pantalla.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cargarConCache } from '../lib/cacheOffline'
import { BOTON } from '../lib/estilos'

const CLAVE = 'notasEntrenadorVistas'

function leerVistas() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || [] } catch { return [] }
}
function marcarVista(id) {
  try { localStorage.setItem(CLAVE, JSON.stringify([...leerVistas(), id].slice(-50))) } catch { /* sin almacenamiento: se verá de nuevo */ }
}

export default function AvisoNotaEntrenador({ usuarioId, hoy }) {
  const [notas, setNotas] = useState([])

  useEffect(() => {
    let cancelado = false
    cargarConCache(usuarioId, 'notas_entrenador', async () => {
      const { data, error } = await supabase
        .from('athlete_notes')
        .select('id, texto, fecha')
        .eq('user_id', usuarioId)
        .eq('fecha', hoy)
        .order('created_at', { ascending: true })
        .limit(10)
      return error ? { error } : { notas: data, dia: hoy }
    }).then((r) => {
      if (cancelado || r.error) return
      const vistas = leerVistas()
      setNotas((r.notas ?? []).filter((n) => n.fecha === hoy && !vistas.includes(n.id)))
    })
    return () => { cancelado = true }
  }, [usuarioId, hoy])

  if (notas.length === 0) return null
  function cerrar() {
    notas.forEach((n) => marcarVista(n.id))
    setNotas([])
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-nota" className="flex max-h-[85vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-2xl border border-borde bg-superficie p-5">
        <h2 id="titulo-nota" className="text-xl font-bold">{notas.length > 1 ? 'Notas de tu entrenador' : 'Nota de tu entrenador'}</h2>
        {notas.map((n) => <p key={n.id} className="whitespace-pre-wrap">{n.texto}</p>)}
        <button type="button" onClick={cerrar} className={BOTON}>Entendido</button>
      </div>
    </div>
  )
}
