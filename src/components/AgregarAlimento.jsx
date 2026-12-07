// =====================================================================
// AgregarAlimento — panel del ATLETA para agregar un alimento EXTRA a una de sus comidas (migración 60).
//
// Sirve para completar las calorías o los macros del día sin depender de lo que dejó el entrenador. Pasos:
//   1. Elegir hasta cuándo aplica: «solo hoy» o «de hoy en adelante».
//   2. Buscar CUALQUIER alimento del catálogo (necesita internet; escribe al menos 2 letras).
//   3. Escribir la cantidad en gramos (empieza en la porción del catálogo o en 100 g) y ver cuánto aporta. Si el
//      alimento tiene versión cruda/cocida se puede cambiar. Si se conoce el objetivo del día, se muestra cómo
//      quedaría el total.
// Es de PRESENTACIÓN: no guarda nada; al confirmar llama a `onConfirmar({ nuevo, gramos, alcance })`
// (`nuevo` = fila de `foods`). Guardar sí funciona sin señal (cola offline); buscar no.
//   comida    la comida (de `aplicarReemplazos`: nombre, alimentos y presupuesto)
//   topeDe    topeDe(alcance) = { presupuesto, tope }: kcal que puede ocupar lo agregado (`topeKcalDeComida`). La comida SIEMPRE
//             mantiene sus kcal: al agregar, los demás alimentos bajan solos (`ajustarAlPresupuesto`, hasta un mínimo). No se
//             puede pasar de lo que cabe. Se muestra cómo quedan los demás antes de guardar.
//   totalDia  { calorias, proteina, carbohidratos, grasas } de lo que suma el día ahora (o null)
//   objetivo  { kcal, ... } objetivo del día (o null)
// =====================================================================
import { useEffect, useState } from 'react'
import { buscarAlimentosParaAgregar, buscarVarianteDeAlimento } from '../lib/buscarReemplazos'
import {
  GRAMOS_RAZONABLES_MAX, ajustarAlPresupuesto, cabeEnTope, calcularAgregado, gramosIniciales, gramosMaximosParaTope, gramosQueCaben,
} from '../lib/reemplazos'
import { textoEstado } from '../lib/alimentos'
import { aNumero } from '../lib/numeros'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import FilaAlimentoCatalogo from './FilaAlimentoCatalogo'
import SelectorAlcance from './SelectorAlcance'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })
const MIN_LETRAS = 2

export default function AgregarAlimento({ comida: tarjeta, conectado, topeDe, totalDia = null, objetivo = null, onConfirmar, onCerrar }) {
  const comida = tarjeta.nombre
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState({ cargando: false, alimentos: [], error: '' })
  const [elegido, setElegido] = useState(null) // fila de `foods`
  const [variante, setVariante] = useState({ cargando: false, alimento: null, error: '' })
  const [gramosTexto, setGramosTexto] = useState('')
  const [alcance, setAlcance] = useState('dia')

  // Búsqueda en el catálogo (300 ms después de dejar de escribir).
  useEffect(() => {
    if (!conectado || texto.trim().length < MIN_LETRAS) { setLista({ cargando: false, alimentos: [], error: '' }); return undefined }
    let cancelado = false
    setLista((l) => ({ ...l, cargando: true, error: '' }))
    const t = setTimeout(() => {
      buscarAlimentosParaAgregar(texto.trim()).then(({ alimentos, error: e }) => {
        if (!cancelado) setLista({ cargando: false, alimentos: alimentos ?? [], error: e ?? '' })
      })
    }, 300)
    return () => { cancelado = true; clearTimeout(t) }
  }, [texto, conectado])

  // La versión cruda/cocida del alimento elegido (si existe).
  useEffect(() => {
    if (!elegido || !conectado) { setVariante({ cargando: false, alimento: null, error: '' }); return undefined }
    let cancelado = false
    setVariante({ cargando: true, alimento: null, error: '' })
    buscarVarianteDeAlimento(elegido.id).then(({ alimento, error: e }) => {
      if (!cancelado) setVariante({ cargando: false, alimento: alimento ?? null, error: e ?? '' })
    })
    return () => { cancelado = true }
  }, [elegido, conectado])

  // Kcal que aún caben en la comida según hasta cuándo aplica (lo de «en adelante» también debe caber mañana).
  const { presupuesto, tope } = topeDe(alcance)
  const hayEspacio = tope != null && tope > 0

  function elegir(f) {
    setElegido(f)
    // Empieza en la porción del catálogo si cabe; si no, en lo que cabe en la comida (0 = no cabe nada: se muestra cómo hacer espacio).
    const caben = gramosQueCaben({ nuevo: f, tope, preferidos: Number(f.porcion_g) > 0 ? Number(f.porcion_g) : null })
    setGramosTexto(String(caben > 0 ? caben : gramosIniciales(f)))
  }

  const vistaBase = elegido ? calcularAgregado({ nuevo: elegido, gramos: aNumero(gramosTexto) }) : null
  const maxGramos = elegido ? gramosMaximosParaTope({ nuevo: elegido, tope }) : 0
  const sobra = vistaBase && !vistaBase.error && presupuesto != null ? Math.round((vistaBase.aporte.calorias - Math.max(tope, 0)) * 10) / 10 : 0
  const noCabe = Boolean(vistaBase) && !vistaBase.error && !cabeEnTope(vistaBase.aporte.calorias, tope)
  const vista = noCabe ? { ...vistaBase, error: 'Con esa cantidad los demás alimentos tendrían que bajar demasiado: la comida no puede pasar de las calorías que armó tu entrenador.' } : vistaBase
  // Cómo quedarían los demás alimentos de la comida con lo que va a agregar (se reajustan solos).
  const previa = vistaBase && !vistaBase.error && !noCabe
    ? ajustarAlPresupuesto([...tarjeta.alimentos, { id: 'previa', clave: 'previa', cantidad: vistaBase.gramos, unidad: 'g', bloqueado: true, asignado: vistaBase.aporte }], presupuesto)
        .filter((x) => x.ajusteAuto)
    : []
  const totalNuevo = vista && !vista.error && totalDia ? totalDia.calorias + vista.aporte.calorias : null
  const otroEstado = variante.alimento?.estado

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold">Agregar a {comida}</p>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cerrar</button>
      </div>

      <SelectorAlcance valor={alcance} onCambio={setAlcance} nombre={`alcance-agregar-${comida}`}
        ayuda={{ dia: 'Es un extra solo de hoy: mañana no estará.', adelante: 'Se queda en esta comida cada día hasta que lo quites.' }} />

      {!conectado && (
        <p role="status" className="text-sm text-alerta">Sin conexión: para buscar un alimento nuevo necesitas internet.</p>
      )}

      {/* Regla: la comida no puede pasar de las kcal que armó el entrenador; lo demás se ajusta en el check-in. */}
      <p role="status" className={`text-sm ${hayEspacio ? 'text-suave' : 'text-alerta'}`}>
        {hayEspacio
          ? <>La comida mantiene sus {numero(presupuesto)} kcal: lo que agregues hace que los demás alimentos bajen solos. Lo máximo que puedes agregar son <span className="font-semibold text-texto">{numero(tope)} kcal</span>.</>
          : 'Esta comida no tiene espacio para agregar más: ya no puede bajar más los demás alimentos. Quita alguno primero.'}
      </p>

      {elegido ? (
        <div className="flex flex-col gap-2">
          <p className="text-base">
            <span className="font-semibold">{elegido.nombre}</span>
            {elegido.estado !== 'n/a' && (
              <span className="ml-2 rounded-full bg-fondo px-2 py-0.5 text-sm font-semibold text-enlace">{textoEstado(elegido.estado)}</span>
            )}
          </p>
          {otroEstado && (
            <div>
              <button type="button" onClick={() => setElegido(variante.alimento)} className={BOTON_SEC}>
                {`Usar la versión ${textoEstado(otroEstado).toLowerCase()}`}
              </button>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label htmlFor="cantidad-agregar" className="text-sm text-suave">Cantidad (g)</label>
            <input id="cantidad-agregar" inputMode="decimal" value={gramosTexto} onChange={(e) => setGramosTexto(e.target.value)}
              aria-invalid={Boolean(vista.error)} className={`${CAMPO} text-2xl font-bold`} />
            {Number(elegido.porcion_g) > 0 && (
              <p className="text-xs text-suave">1 {elegido.porcion_nombre || 'porción'} ≈ {numero(elegido.porcion_g)} g</p>
            )}
          </div>
          {vista.error && <p role="alert" className="text-sm text-alerta">{vista.error}</p>}
          {noCabe && maxGramos > 0 && (
            <p className="text-sm text-suave">Lo máximo que cabe ahora son <span className="font-semibold text-texto">{numero(maxGramos)} g</span> (te pasas {numero(sobra)} kcal).</p>
          )}
          {previa.length > 0 && (
            <div className="rounded-xl bg-fondo p-2 text-sm text-suave">
              <p>Para mantener las calorías de esta comida, los demás alimentos se ajustan:</p>
              <ul className="mt-1 list-disc pl-5">
                {previa.map((x) => <li key={x.clave}>{x.alimento}: {numero(x.sinAjuste.cantidad)} → <span className="font-semibold text-texto">{numero(x.cantidad)} g</span></li>)}
              </ul>
            </div>
          )}
          {!vista.error && (
            <>
              <p className="text-sm text-suave">
                Aporta {numero(vista.aporte.calorias)} kcal · P {numero(vista.aporte.proteina)} · C {numero(vista.aporte.carbohidratos)} · G {numero(vista.aporte.grasas)} g
              </p>
              {totalNuevo !== null && (
                <p className="text-sm text-suave">
                  Tu día pasaría de {numero(totalDia.calorias)} a <span className="font-semibold text-texto">{numero(totalNuevo)} kcal</span>
                  {objetivo ? ` (tu objetivo de hoy es ${numero(objetivo.kcal)} kcal)` : ''}.
                </p>
              )}
              {vista.gramos > GRAMOS_RAZONABLES_MAX && (
                <p role="status" className="text-sm font-semibold text-alerta">Es una cantidad muy grande: revísala antes de guardar.</p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={Boolean(vista.error)} onClick={() => onConfirmar({ nuevo: elegido, gramos: vista.gramos, alcance })} className={BOTON}>
              Agregar a {comida}
            </button>
            <button type="button" onClick={() => setElegido(null)} className={BOTON_SEC}>Elegir otro</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar (ej: banano, huevo, avena)..."
            aria-label="Buscar un alimento para agregar" disabled={!conectado} className={CAMPO} />
          {conectado && texto.trim().length < MIN_LETRAS && (
            <p className="text-xs text-suave">Escribe al menos {MIN_LETRAS} letras para buscar en el catálogo.</p>
          )}
          {lista.cargando && <p role="status" className="text-sm text-suave">Buscando...</p>}
          {lista.error && <p role="alert" className="text-sm text-alerta">{lista.error}</p>}
          {!lista.cargando && !lista.error && conectado && texto.trim().length >= MIN_LETRAS && lista.alimentos.length === 0 && (
            <p className="text-sm text-suave">No hay alimentos que coincidan.</p>
          )}
          {lista.alimentos.length > 0 && (
            <ul className="flex flex-col gap-2">
              {lista.alimentos.map((f) => <FilaAlimentoCatalogo key={f.id} f={f} onElegir={elegir} />)}
            </ul>
          )}
          {lista.alimentos.length >= 30 && (
            <p className="text-xs text-suave">Hay más alimentos: escribe más letras para encontrar uno en especial.</p>
          )}
        </div>
      )}
    </div>
  )
}
