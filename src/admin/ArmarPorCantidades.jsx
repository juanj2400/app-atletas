// =====================================================================
// ArmarPorCantidades — forma 2 de «Armar comidas»: el entrenador dice CUÁNTOS alimentos de cada grupo quiere
// para el día (proteínas, carbohidratos, grasas, verduras, frutas) y la app ESCOGE los alimentos del catálogo
// (lógica en lib/elegirAlimentos.js). Antes de generar se ve la lista elegida: se puede cambiar un alimento,
// fijarlo o pedir otra combinación. «Generar propuesta» le pasa esa lista al mismo motor de siempre
// (lib/armarComidas.js) a través de `onGenerar`; lo propuesto sigue siendo un borrador sin guardar.
//
// El catálogo no se descarga entero: al pulsar «Elegir alimentos» se hace UNA consulta con límite por categoría
// (soloActivos y soloBase, igual que el buscador) y se guarda en memoria mientras la pantalla esté abierta.
// =====================================================================
import { useMemo, useState } from 'react'
import { buscarAlimentos } from '../lib/buscarAlimentos'
import {
  CATEGORIAS_DEL_POOL, GRUPOS_CANTIDAD, cantidadesIniciales, coberturaPorComida, elegirAlimentos, reemplazarAlimento, validarCantidades,
} from '../lib/elegirAlimentos'
import { textoEstado } from '../lib/alimentos'
import { BOTON, BOTON_SEC, claseToggle } from '../lib/estilos'

const LIMITE_POR_CATEGORIA = 150

export default function ArmarPorCantidades({ cargandoPlan, sinPlan, permitido, comidas, onGenerar }) {
  const [cantidades, setCantidades] = useState(cantidadesIniciales)
  const [pool, setPool] = useState(null) // alimentos del catálogo ya cargados (null = aún no)
  const [cargandoPool, setCargandoPool] = useState(false)
  const [seleccion, setSeleccion] = useState([]) // [{ alimento, grupo, fijo }]
  const [avisos, setAvisos] = useState([])
  const [desactualizada, setDesactualizada] = useState(false) // cambió una cantidad desde la última elección
  const [semilla, setSemilla] = useState(() => Math.floor(Math.random() * 1_000_000))
  const [error, setError] = useState('')

  const total = GRUPOS_CANTIDAD.reduce((suma, g) => suma + cantidades[g.clave], 0)
  const cobertura = useMemo(() => coberturaPorComida(seleccion.map((s) => s.alimento).filter(permitido), comidas), [seleccion, permitido, comidas])

  function cambiarCantidad(clave, delta, max) {
    setError('')
    setCantidades((actual) => ({ ...actual, [clave]: Math.min(max, Math.max(0, actual[clave] + delta)) }))
    if (seleccion.length > 0) setDesactualizada(true)
  }

  // Una consulta con límite por categoría; se hace una sola vez.
  async function cargarPool() {
    if (pool) return pool
    setCargandoPool(true)
    const respuestas = await Promise.all(CATEGORIAS_DEL_POOL.map((categoria) => buscarAlimentos({ categoria, limite: LIMITE_POR_CATEGORIA })))
    setCargandoPool(false)
    const fallo = respuestas.find((r) => r.error)
    if (fallo) { setError(fallo.error); return null }
    const todos = respuestas.flatMap((r) => r.alimentos)
    setPool(todos)
    return todos
  }

  async function elegir(nuevaSemilla) {
    setError('')
    const v = validarCantidades(cantidades)
    if (v.error) return setError(v.error)
    const alimentos = await cargarPool()
    if (!alimentos) return
    const r = elegirAlimentos({
      pool: alimentos.filter(permitido),
      comidas,
      cantidades,
      semilla: nuevaSemilla,
      fijos: seleccion.filter((s) => s.fijo && permitido(s.alimento)).map((s) => ({ alimento: s.alimento, grupo: s.grupo })),
    })
    if (r.error) return setError(r.error)
    setSemilla(nuevaSemilla)
    setSeleccion(r.seleccion)
    setAvisos(r.avisos)
    setDesactualizada(false)
  }

  function cambiarUno(id) {
    setError('')
    const r = reemplazarAlimento({ pool: pool.filter(permitido), seleccion, id, semilla: semilla + Math.floor(Math.random() * 1000) })
    if (r.error) return setError(r.error)
    setSeleccion(r.seleccion)
  }

  const alternarFijo = (id) => setSeleccion((actual) => actual.map((s) => (s.alimento.id === id ? { ...s, fijo: !s.fijo } : s)))
  const hayEleccion = seleccion.length > 0
  const etiquetaGrupo = (clave) => GRUPOS_CANTIDAD.find((g) => g.clave === clave)?.etiqueta ?? ''

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-suave">
        Di cuántos alimentos de cada grupo quieres usar <strong>en el día</strong> y la app los escoge del catálogo. Después arma el
        desayuno, el almuerzo y la cena con el Plan nutricional, repartiendo esos alimentos entre las comidas. Los lácteos cuentan como
        proteína y las legumbres como carbohidrato. No elige comida rápida, fritos ni dulces por su cuenta: para usarlos, agrégalos en
        «Con mi lista».
      </p>

      <div role="group" aria-label="Cantidad de alimentos por grupo" className="flex flex-col gap-2">
        {GRUPOS_CANTIDAD.map((g) => (
          <div key={g.clave} className="flex items-center justify-between gap-3 rounded-xl border border-borde bg-hundido px-3 py-1">
            <span className="text-sm font-semibold">{g.etiqueta}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => cambiarCantidad(g.clave, -1, g.max)} disabled={cantidades[g.clave] <= 0}
                aria-label={`Menos ${g.etiqueta.toLowerCase()}`} className={`${BOTON_SEC} w-11 px-0 text-lg`}>−</button>
              <span className="w-8 text-center font-semibold" aria-live="polite">{cantidades[g.clave]}</span>
              <button type="button" onClick={() => cambiarCantidad(g.clave, 1, g.max)} disabled={cantidades[g.clave] >= g.max}
                aria-label={`Más ${g.etiqueta.toLowerCase()}`} className={`${BOTON_SEC} w-11 px-0 text-lg`}>+</button>
            </div>
          </div>
        ))}
        <p className="text-xs text-suave">Total: {total} alimentos. Lo ideal para variar: 3 o más proteínas, 2 o más carbohidratos, 1 grasa, 2 verduras y 1 fruta.</p>
      </div>

      <button type="button" onClick={() => elegir(hayEleccion && !desactualizada ? semilla + 1 : semilla)} disabled={cargandoPool || cargandoPlan} className={hayEleccion && !desactualizada ? BOTON_SEC : BOTON}>
        {cargandoPool ? 'Cargando alimentos...' : hayEleccion ? (desactualizada ? 'Elegir de nuevo con estas cantidades' : 'Otra combinación') : 'Elegir alimentos'}
      </button>

      {hayEleccion && (
        <section aria-label="Alimentos elegidos" className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Alimentos elegidos</p>
          {desactualizada && <p role="status" className="text-sm text-alerta">Cambiaste las cantidades: pulsa «Elegir de nuevo» (se conservan los fijados) antes de generar.</p>}
          <ul className="flex flex-col gap-2">
            {seleccion.map((s) => (
              <li key={s.alimento.id} className="flex items-center justify-between gap-2 rounded-xl border border-borde bg-hundido p-2 pl-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{s.alimento.nombre}</p>
                  <p className="text-xs text-suave">{etiquetaGrupo(s.grupo)} · {textoEstado(s.alimento.estado)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" aria-pressed={s.fijo} onClick={() => alternarFijo(s.alimento.id)} className={`${claseToggle(s.fijo)} px-2`}>
                    {s.fijo ? 'Fijado' : 'Fijar'}
                  </button>
                  <button type="button" onClick={() => cambiarUno(s.alimento.id)} disabled={s.fijo || desactualizada} className={`${BOTON_SEC} px-2`}
                    aria-label={`Cambiar ${s.alimento.nombre} por otro`}>
                    Cambiar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {(avisos.length > 0 || cobertura.length > 0) && (
            <ul role="status" className="list-disc pl-5 text-sm text-alerta">
              {[...avisos, ...cobertura].map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          )}
        </section>
      )}

      <button type="button" onClick={() => onGenerar(seleccion.map((s) => s.alimento))}
        disabled={!hayEleccion || desactualizada || cargandoPlan || sinPlan} className={BOTON}>
        Generar propuesta
      </button>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
