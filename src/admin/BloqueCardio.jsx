// =====================================================================
// BloqueCardio — trabajo cardiovascular de un día de la rutina (editor del entrenador).
//
// Va APARTE de los ejercicios de fuerza/halterofilia: tabla propia `routine_cardio` (migración 36), así no
// cuenta para series, récords, 1RM, volumen ni «día realizado». Cada bloque: tipo de máquina, minutos,
// rango de pulsaciones (opcional) y, si es caminadora, inclinación y velocidad. Debajo de cada bloque se
// ve la estimación de calorías (src/lib/cardio.js) con el peso, edad y sexo del atleta.
// `aplicar(operación, textoOk)` es el del editor: avisa del resultado y recarga la rutina.
// =====================================================================
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Plegable from '../components/Plegable'
import EstimacionCardio from '../components/EstimacionCardio'
import { CAMPO, BOTON, BOTON_SEC } from '../lib/estilos'
import {
  MODALIDADES, MAX_CARDIO_POR_DIA, formDeCardio, nombreCardio, resumenCardio, textoKcal, estimarCalorias, validarCardio,
} from '../lib/cardio'

const fallo = (res) => res.error || !res.data || res.data.length === 0
const mini = 'text-xs text-suave'

// Formulario de un bloque (nuevo o existente). `inicial` = fila de la base o null.
export function FormCardio({ inicial, datos, cargandoDatos, guardando, textoGuardar, onGuardar, onCancelar = null, onQuitar = null, sinEstimacion = false, idNuevo = 'nuevo' }) {
  const [f, setF] = useState(() => formDeCardio(inicial))
  const [error, setError] = useState('')
  const [fotoGuardada, setFotoGuardada] = useState(() => JSON.stringify(formDeCardio(inicial)))
  const cambiar = (campo, valor) => { setF((x) => ({ ...x, [campo]: valor })); setError('') }
  const esCaminadora = f.modalidad === 'caminadora'
  const hayCambios = JSON.stringify(f) !== fotoGuardada
  const idBase = `cardio-${inicial?.id ?? idNuevo}`

  // Vista previa con lo que hay escrito (aunque aún no esté guardado): así el entrenador decide con visibilidad.
  const prueba = validarCardio(f)
  const vista = prueba.datos ?? null

  async function enviar(evento) {
    evento.preventDefault()
    const r = validarCardio(f)
    if (r.error) return setError(r.error)
    const ok = await onGuardar(r.datos)
    if (ok) setFotoGuardada(JSON.stringify(f))
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" noValidate>
      <div>
        <label htmlFor={`${idBase}-modalidad`} className={mini}>Tipo de máquina</label>
        <select id={`${idBase}-modalidad`} value={f.modalidad} onChange={(e) => cambiar('modalidad', e.target.value)} className={CAMPO}>
          {MODALIDADES.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
        </select>
      </div>

      {f.modalidad === 'otro' && (
        <div>
          <label htmlFor={`${idBase}-nombre`} className={mini}>Nombre (opcional)</label>
          <input id={`${idBase}-nombre`} value={f.nombre} maxLength={60} onChange={(e) => cambiar('nombre', e.target.value)}
            placeholder="Ej.: Spinning, Ski-erg" className={CAMPO} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Forma del cardio">
        {[[false, 'Continuo'], [true, 'Por intervalos']].map(([valor, texto]) => (
          <button key={texto} type="button" aria-pressed={f.porIntervalos === valor} onClick={() => cambiar('porIntervalos', valor)}
            className={f.porIntervalos === valor ? BOTON : BOTON_SEC}>{texto}</button>
        ))}
      </div>

      {f.porIntervalos && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[['trabajo', 'Fuerte (seg)'], ['suave', 'Suave (seg)'], ['rondas', 'Rondas']].map(([campo, texto]) => (
              <div key={campo}>
                <label htmlFor={`${idBase}-${campo}`} className={mini}>{texto}</label>
                <input id={`${idBase}-${campo}`} inputMode="numeric" value={f[campo]} onChange={(e) => cambiar(campo, e.target.value)} className={CAMPO} />
              </div>
            ))}
          </div>
          <p className={mini}>Los minutos totales se calculan solos. El calentamiento y la vuelta a la calma van como bloques aparte.</p>
        </>
      )}

      <div className={`grid gap-2 ${f.porIntervalos ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {!f.porIntervalos && (
          <div>
            <label htmlFor={`${idBase}-min`} className={mini}>Minutos</label>
            <input id={`${idBase}-min`} inputMode="numeric" value={f.minutos} onChange={(e) => cambiar('minutos', e.target.value)} className={CAMPO} />
          </div>
        )}
        <div>
          <label htmlFor={`${idBase}-fcmin`} className={mini}>Pulsaciones mín.</label>
          <input id={`${idBase}-fcmin`} inputMode="numeric" value={f.fcMin} placeholder="120" onChange={(e) => cambiar('fcMin', e.target.value)} className={CAMPO} />
        </div>
        <div>
          <label htmlFor={`${idBase}-fcmax`} className={mini}>Pulsaciones máx.</label>
          <input id={`${idBase}-fcmax`} inputMode="numeric" value={f.fcMax} placeholder="140" onChange={(e) => cambiar('fcMax', e.target.value)} className={CAMPO} />
        </div>
      </div>

      {esCaminadora && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${idBase}-inc`} className={mini}>Inclinación (%)</label>
            <input id={`${idBase}-inc`} inputMode="decimal" value={f.inclinacion} placeholder="5" onChange={(e) => cambiar('inclinacion', e.target.value)} className={CAMPO} />
          </div>
          <div>
            <label htmlFor={`${idBase}-vel`} className={mini}>Velocidad (km/h)</label>
            <input id={`${idBase}-vel`} inputMode="decimal" value={f.velocidad} placeholder="5,5" onChange={(e) => cambiar('velocidad', e.target.value)} className={CAMPO} />
          </div>
        </div>
      )}

      <div>
        <label htmlFor={`${idBase}-notas`} className={mini}>Notas (opcional)</label>
        <input id={`${idBase}-notas`} value={f.notas} maxLength={300} onChange={(e) => cambiar('notas', e.target.value)} className={CAMPO} />
      </div>

      <p className={mini}>
        Con pulsaciones la estimación es más ajustada. En caminadora, la velocidad permite que la inclinación cuente en el cálculo.
      </p>

      {!sinEstimacion && (
        <div className="rounded-xl border border-borde bg-hundido p-3">
          {vista
            ? <EstimacionCardio cardio={vista} datos={datos} cargando={cargandoDatos} />
            : <p className="text-sm text-suave">Completa los datos para ver las calorías estimadas.</p>}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!hayCambios || guardando} className={BOTON}>
          {guardando ? 'Guardando...' : hayCambios ? textoGuardar : 'Guardado'}
        </button>
        {onCancelar && <button type="button" onClick={onCancelar} className={BOTON_SEC}>Cancelar</button>}
        {onQuitar && <button type="button" onClick={onQuitar} className={`${BOTON_SEC} text-alerta`}>Quitar</button>}
      </div>
    </form>
  )
}

// `opcion` (migración 43): a qué variante del día pertenece el cardio que se muestra y se crea ('A' o 'B').
// El editor le pasa en `dia.routine_cardio` solo los bloques de esa opción.
export default function BloqueCardio({ dia, aplicar, datos, cargandoDatos, opcion = 'A' }) {
  const lista = dia.routine_cardio ?? []
  const [agregando, setAgregando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const siguienteOrden = lista.reduce((max, c) => Math.max(max, c.orden), 0) + 1

  async function crear(datosCardio) {
    setGuardando(true)
    const ok = await aplicar(
      supabase.from('routine_cardio').insert({ day_id: dia.id, orden: siguienteOrden, opcion, ...datosCardio }).select('id'),
      'Cardio agregado.',
    )
    setGuardando(false)
    if (ok) setAgregando(false)
    return ok
  }

  async function actualizar(id, datosCardio) {
    setGuardando(true)
    const ok = await aplicar(supabase.from('routine_cardio').update(datosCardio).eq('id', id).select('id'), 'Cardio guardado.')
    setGuardando(false)
    return ok
  }

  function quitar(c) {
    if (!window.confirm(`¿Quitar "${nombreCardio(c)}" de este día?`)) return
    aplicar(supabase.from('routine_cardio').delete().eq('id', c.id).select('id'), 'Cardio quitado.')
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Cardio del día">
      <h4 className="border-l-4 border-exito pl-3 font-bold">Cardio ({lista.length})</h4>
      {lista.length === 0 && !agregando && (
        <p className="text-sm text-suave">Este día no tiene cardio. Va aparte de los ejercicios de fuerza.</p>
      )}

      <ul className="flex flex-col gap-3">
        {lista.map((c) => {
          const kcal = textoKcal(estimarCalorias(c, datos))
          return (
            <li key={c.id} className="rounded-xl border border-borde p-3">
              <Plegable
                titulo={nombreCardio(c)}
                resumen={[resumenCardio(c), kcal].filter(Boolean).join(' · ')}
              >
                <FormCardio
                  inicial={c} datos={datos} cargandoDatos={cargandoDatos} guardando={guardando}
                  textoGuardar="Guardar cardio"
                  onGuardar={(d) => actualizar(c.id, d)}
                  onQuitar={() => quitar(c)}
                />
              </Plegable>
            </li>
          )
        })}
      </ul>

      {agregando ? (
        <div className="rounded-xl border border-borde p-3">
          <FormCardio
            inicial={null} datos={datos} cargandoDatos={cargandoDatos} guardando={guardando}
            textoGuardar="Agregar cardio" onGuardar={crear} onCancelar={() => setAgregando(false)}
          />
        </div>
      ) : (
        <button type="button" onClick={() => setAgregando(true)} disabled={lista.length >= MAX_CARDIO_POR_DIA} className={BOTON}>
          {lista.length >= MAX_CARDIO_POR_DIA ? `Máximo ${MAX_CARDIO_POR_DIA} bloques de cardio por día` : 'Agregar cardio'}
        </button>
      )}
    </section>
  )
}
