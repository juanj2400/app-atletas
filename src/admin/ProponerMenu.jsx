// =====================================================================
// ProponerMenu — un botón: la app escoge los alimentos del catálogo (lib/elegirAlimentos.js) y arma las
// comidas (lib/armarComidas.js). «Elegir yo los alimentos» abre el armado con lista propia (ArmarComidas).
// Nada se guarda: la propuesta entra como borrador.
// =====================================================================
import { useState } from 'react'
import { armarComidas, REPARTOS } from '../lib/armarComidas'
import { buscarAlimentos } from '../lib/buscarAlimentos'
import { CATEGORIAS_DEL_POOL, cantidadesIniciales, elegirAlimentos } from '../lib/elegirAlimentos'
import { motivoExclusion, PARAMETROS_INICIALES } from '../lib/parametrosComidas'
import { objetivoDePlan } from '../lib/dieta'
import { BOTON, CAMPO } from '../lib/estilos'
import Plegable from '../components/Plegable'
import ParametrosComidas from './ParametrosComidas'
import ArmarComidas from './ArmarComidas'

const LIMITE_POR_CATEGORIA = 150

export default function ProponerMenu({ plan, cargandoPlan, hayComidas, paso, onAplicar }) {
  const [parametros, setParametros] = useState(PARAMETROS_INICIALES)
  const [pool, setPool] = useState(null)
  const [semilla, setSemilla] = useState(() => Math.floor(Math.random() * 1_000_000))
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [propuesto, setPropuesto] = useState(false)
  const sinPlan = !cargandoPlan && !objetivoDePlan(plan)

  async function cargarPool() {
    if (pool) return pool
    const respuestas = await Promise.all(CATEGORIAS_DEL_POOL.map((categoria) => buscarAlimentos({ categoria, limite: LIMITE_POR_CATEGORIA })))
    const fallo = respuestas.find((r) => r.error)
    if (fallo) { setError(fallo.error); return null }
    const todos = respuestas.flatMap((r) => r.alimentos)
    setPool(todos)
    return todos
  }

  async function proponer() {
    setError('')
    setCargando(true)
    const alimentos = await cargarPool()
    setCargando(false)
    if (!alimentos) return
    const { numComidas, obligatorios } = parametros
    const permitido = (a) => !motivoExclusion(a, parametros)
    // Con más de 3 comidas hace falta más variedad para las meriendas.
    const cantidades = cantidadesIniciales()
    if (numComidas > 3) Object.assign(cantidades, { proteina: 4, carbohidrato: 3, fruta: 2 })
    const elegidos = elegirAlimentos({ pool: alimentos.filter(permitido), cantidades, semilla, comidas: REPARTOS[numComidas].map((c) => c.clave) })
    if (elegidos.error) return setError(elegidos.error)
    const fijos = obligatorios.filter(permitido)
    const lista = [...fijos, ...elegidos.seleccion.map((s) => s.alimento).filter((a) => !fijos.some((f) => f.id === a.id))]
    const r = armarComidas({ alimentos: lista, plan, paso, numComidas, obligatorios: fijos.map((a) => a.id) })
    if (r.error) return setError(r.error)
    if (hayComidas && !window.confirm('¿Reemplazar las comidas en pantalla por la propuesta? No se guarda nada hasta que pulses «Guardar comidas».')) return
    onAplicar({ ...r, avisos: [...elegidos.avisos, ...r.avisos] })
    setSemilla((s) => s + 1)
    setPropuesto(true)
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor="pm-comidas" className="text-sm font-semibold">¿Cuántas comidas al día?</label>
        <select id="pm-comidas" value={parametros.numComidas} onChange={(e) => setParametros({ ...parametros, numComidas: Number(e.target.value) })} className={CAMPO}>
          {Object.entries(REPARTOS).map(([n, comidas]) => <option key={n} value={n}>{n}: {comidas.map((c) => c.nombre.toLowerCase()).join(', ')}</option>)}
        </select>
      </div>
      <Plegable titulo="Gustos y restricciones (opcional)" etiquetaAbrir="Abrir">
        <ParametrosComidas sinComidas parametros={parametros} onCambiar={setParametros} />
      </Plegable>
      {sinPlan && <p role="status" className="text-sm text-alerta">Falta el plan nutricional: complétalo en «1. Objetivo».</p>}
      <button type="button" onClick={proponer} disabled={cargando || cargandoPlan || sinPlan} className={BOTON}>
        {cargando ? 'Armando...' : propuesto ? 'Otra propuesta' : 'Proponer menú'}
      </button>
      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
      {propuesto && <p role="status" className="text-sm text-suave">Propuesta cargada abajo, aún sin guardar.</p>}
      <ArmarComidas plan={plan} cargandoPlan={cargandoPlan} hayComidas={hayComidas} paso={paso} onAplicar={onAplicar} titulo="Prefiero elegir yo los alimentos" />
    </div>
  )
}
