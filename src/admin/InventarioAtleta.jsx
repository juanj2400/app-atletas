// =====================================================================
// InventarioAtleta — con qué equipo cuenta UN atleta en el gimnasio y en casa (migración 53).
// Solo lo edita el entrenador. El asistente de rutinas lo usa para armar las opciones A y B.
// No cambia rutinas ya creadas.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BOTON, BOTON_SEC, CAMPO, TARJETA } from '../lib/estilos'
import { aNumero } from '../lib/numeros'
import { EQUIPOS, PESO_MAX_KG, UBICACIONES } from '../lib/equipo'

const claseToggle = (activo) =>
  `min-h-11 rounded-xl border px-3 text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`

const GIMNASIO_COMPLETO = ['barra', 'rack', 'banco', 'mancuernas', 'dominadas', 'polea', 'maquina', 'disco', 'peso_corporal']

// filas -> { equipo: texto del peso máximo } (la clave presente = lo tiene)
const aFormulario = (filas, ubicacion) => Object.fromEntries(
  filas.filter((f) => f.ubicacion === ubicacion)
    .map((f) => [f.equipo, f.peso_max_kg == null ? '' : String(Number(f.peso_max_kg)).replace('.', ',')]),
)

function Lugar({ atletaId, lugar, inicial }) {
  const [marcado, setMarcado] = useState(inicial)
  const [guardado, setGuardado] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)
  const sinGuardar = JSON.stringify(Object.entries(marcado).sort()) !== JSON.stringify(Object.entries(guardado).sort())

  function alternar(valor) {
    setMarcado((m) => {
      const copia = { ...m }
      if (valor in copia) delete copia[valor]
      else copia[valor] = ''
      return copia
    })
    setMensaje(null)
  }

  async function guardar() {
    const filas = []
    for (const [equipo, texto] of Object.entries(marcado)) {
      const conPeso = EQUIPOS.find((e) => e.valor === equipo)?.conPeso
      const peso = conPeso ? aNumero(texto) : null
      if (peso !== null && !(peso > 0 && peso <= PESO_MAX_KG)) {
        return setMensaje({ tipo: 'error', texto: `Revisa el peso máximo: debe estar entre 0 y ${PESO_MAX_KG} kg, o quedar vacío.` })
      }
      filas.push({ user_id: atletaId, ubicacion: lugar.valor, equipo, peso_max_kg: peso, actualizado_en: new Date().toISOString() })
    }
    setGuardando(true)
    setMensaje(null)
    // Primero se guarda lo marcado y después se borra lo desmarcado: si algo falla no se pierde el inventario.
    let error = null
    if (filas.length) ({ error } = await supabase.from('athlete_equipment').upsert(filas, { onConflict: 'user_id,ubicacion,equipo' }))
    const sobran = Object.keys(guardado).filter((e) => !(e in marcado))
    if (!error && sobran.length) {
      ({ error } = await supabase.from('athlete_equipment').delete()
        .eq('user_id', atletaId).eq('ubicacion', lugar.valor).in('equipo', sobran))
    }
    setGuardando(false)
    if (error) return setMensaje({ tipo: 'error', texto: 'No se pudo guardar el inventario. Inténtalo de nuevo.' })
    setGuardado(marcado)
    setMensaje({ tipo: 'ok', texto: 'Inventario guardado.' })
  }

  const conPeso = EQUIPOS.filter((e) => e.conPeso && e.valor in marcado)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h4 className="font-semibold">{lugar.etiqueta} (opción {lugar.opcion})</h4>
        {Object.keys(guardado).length === 0 && <p className="text-xs text-suave">Sin inventario: el asistente no restringe nada con él.</p>}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Equipo en ${lugar.etiqueta.toLowerCase()}`}>
        {EQUIPOS.map((e) => (
          <button key={e.valor} type="button" aria-pressed={e.valor in marcado} onClick={() => alternar(e.valor)} className={claseToggle(e.valor in marcado)}>{e.etiqueta}</button>
        ))}
      </div>
      {conPeso.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {conPeso.map((e) => (
            <div key={e.valor}>
              <label htmlFor={`inv-${lugar.valor}-${e.valor}`} className="text-xs text-suave">{e.etiqueta}: {e.ayudaPeso}</label>
              <input id={`inv-${lugar.valor}-${e.valor}`} inputMode="decimal" value={marcado[e.valor]} placeholder="Sin tope"
                onChange={(ev) => { const v = ev.target.value; setMarcado((m) => ({ ...m, [e.valor]: v })); setMensaje(null) }} className={CAMPO} />
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={guardar} disabled={guardando || !sinGuardar} className={BOTON}>{guardando ? 'Guardando...' : `Guardar ${lugar.etiqueta.toLowerCase()}`}</button>
        {lugar.valor === 'gimnasio' && (
          <button type="button" onClick={() => { setMarcado((m) => ({ ...Object.fromEntries(GIMNASIO_COMPLETO.map((e) => [e, ''])), ...m })); setMensaje(null) }} className={BOTON_SEC}>
            Marcar gimnasio completo
          </button>
        )}
      </div>
      {mensaje && <p role="status" className={`text-sm ${mensaje.tipo === 'error' ? 'text-alerta' : 'text-suave'}`}>{mensaje.texto}</p>}
    </div>
  )
}

export default function InventarioAtleta({ atletaId }) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase.from('athlete_equipment').select('ubicacion, equipo, peso_max_kg').eq('user_id', atletaId)
      .then(({ data, error: fallo }) => {
        if (cancelado) return
        if (fallo) setError('No se pudo cargar el inventario de equipo.')
        else { setFilas(data); setError('') }
      })
    return () => { cancelado = true }
  }, [atletaId])

  return (
    <section className={`${TARJETA} flex flex-col gap-4`}>
      <div>
        <h3 className="text-lg font-bold">Equipo disponible</h3>
        <p className="text-sm text-suave">Lo usa el asistente al crear rutinas. No cambia las que ya existen. El peso corporal siempre cuenta.</p>
      </div>
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!error && filas === null && <p className="text-suave">Cargando...</p>}
      {filas && UBICACIONES.map((l) => <Lugar key={`${atletaId}-${l.valor}`} atletaId={atletaId} lugar={l} inicial={aFormulario(filas, l.valor)} />)}
    </section>
  )
}
