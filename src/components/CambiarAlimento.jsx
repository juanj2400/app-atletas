// =====================================================================
// CambiarAlimento — panel del ATLETA para cambiar un alimento de su comida (migración 41).
//
// Tres cosas, siempre con la misma pregunta de alcance («solo hoy» o «de hoy en adelante»):
//   1. «Pasar a cocido / crudo»: el mismo alimento en el otro estado, con los gramos ajustados para
//      que aporte las mismas calorías.
//   2. «Reemplazar por otro»: CUALQUIER alimento del catálogo (migración 45). Primero van los SUGERIDOS
//      (parecidos al original y que encajan con la comida; ver `lib/sugerenciasReemplazo.js`). La cantidad
//      se calcula para igualar las CALORÍAS del original (así la comida y el día mantienen sus kcal), el
//      atleta puede editarla, y se muestra cuánto cambian las calorías y los macros.
//   3. «Volver al original» (si ya está reemplazado).
// Es de PRESENTACIÓN: no guarda nada; al confirmar llama a `onConfirmar({ nuevo, gramos, alcance })`
// (`nuevo` null = volver al original). Buscar en el catálogo necesita internet; guardar no (cola).
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { buscarAlimentosParaReemplazo, buscarVarianteDeAlimento } from '../lib/buscarReemplazos'
import {
  GRAMOS_RAZONABLES_MAX, alimentoComoCatalogo, FACTOR_AJUSTE_MIN, cabeEnTope, calcularReemplazo, gramosMaximosParaTope, recalcularConGramos,
} from '../lib/reemplazos'
import { ordenarReemplazos } from '../lib/sugerenciasReemplazo'
import { textoEstado } from '../lib/alimentos'
import { aNumero } from '../lib/numeros'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'
import FilaAlimentoCatalogo from './FilaAlimentoCatalogo'
import SelectorAlcance from './SelectorAlcance'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })
const signo = (n) => `${n > 0 ? '+' : ''}${numero(n)}`

// `comida` = nombre de la comida donde está el alimento («Almuerzo»): sirve para sugerir lo que encaja.
// `topeDe(alcance)` = { presupuesto, tope }: las kcal que este alimento puede aportar sin que la comida pase de lo que armó el
// entrenador (`topeKcalDeComida`). El atleta puede bajar calorías pero no subirlas. Sin presupuesto (tope null) no se cambia nada.
export default function CambiarAlimento({ alimento: a, comida, conectado, topeDe, onConfirmar, onCerrar }) {
  const [variante, setVariante] = useState({ cargando: true, alimento: null, error: '' })
  const [buscando, setBuscando] = useState(false)
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState({ cargando: false, alimentos: [], error: '' })
  const [elegido, setElegido] = useState(null) // { nuevo, calculo }
  const [gramosTexto, setGramosTexto] = useState('') // cantidad editable del alimento elegido
  const [alcance, setAlcance] = useState('dia')
  const [error, setError] = useState('')

  // El par crudo <-> cocido del alimento que se ve ahora (necesita internet).
  useEffect(() => {
    if (!conectado) { setVariante({ cargando: false, alimento: null, error: '' }); return undefined }
    let cancelado = false
    buscarVarianteDeAlimento(a.foodId).then(({ alimento, error: e }) => {
      if (!cancelado) setVariante({ cargando: false, alimento: alimento ?? null, error: e ?? '' })
    })
    return () => { cancelado = true }
  }, [a.foodId, conectado])

  // Búsqueda de reemplazos: al abrir trae los primeros del catálogo (los parecidos primero) y luego filtra al escribir (300 ms).
  useEffect(() => {
    if (!buscando || !conectado) return undefined
    let cancelado = false
    setLista((l) => ({ ...l, cargando: true, error: '' }))
    const t = setTimeout(() => {
      buscarAlimentosParaReemplazo(a.foodId, texto).then(({ alimentos, error: e }) => {
        if (!cancelado) setLista({ cargando: false, alimentos: alimentos ?? [], error: e ?? '' })
      })
    }, texto ? 300 : 0)
    return () => { cancelado = true; clearTimeout(t) }
  }, [buscando, conectado, texto, a.foodId])

  // Sugeridos primero (parecidos y que encajan con la comida); el resto, en el orden de la base.
  const alimentosOrdenados = useMemo(
    () => ordenarReemplazos(lista.alimentos, { original: a, comida }),
    [lista.alimentos, a, comida],
  )
  const sugeridos = alimentosOrdenados.filter((f) => f.sugerido)
  const otros = alimentosOrdenados.filter((f) => !f.sugerido)

  // Tope de kcal de este alimento según hasta cuándo aplica el cambio (lo de «en adelante» también debe caber mañana).
  const { presupuesto, tope } = topeDe(alcance)

  function elegir(nuevo) {
    setError('')
    const calculo = calcularReemplazo({ original: a, nuevo })
    if (calculo.error) { setError(calculo.error); return }
    // Si igualar las calorías del original no cabe en la comida (porque el atleta agregó otras cosas), empieza en lo que cabe.
    const max = gramosMaximosParaTope({ nuevo, tope })
    if (max < 1) { setError('Tu comida ya está completa: no queda espacio para este alimento. Quita o baja otro primero.'); return }
    const gramos = Math.min(calculo.gramos, max)
    setGramosTexto(String(gramos))
    setElegido({ nuevo, calculo: { ...calculo, gramos } })
  }

  // «Ajustar cantidad»: el MISMO alimento con otra cantidad (para hacerle espacio a algo que agregas). Solo se puede bajar.
  function ajustarCantidad() {
    setError('')
    const nuevo = alimentoComoCatalogo(a)
    setGramosTexto(String(a.cantidad))
    setElegido({ nuevo, calculo: { gramos: Number(a.cantidad) }, soloCantidad: true })
  }

  // Aporte con la cantidad que el atleta tenga escrita (empieza en la calculada). null = aún no se eligió nada.
  const vistaBase = elegido ? recalcularConGramos({ original: a, nuevo: elegido.nuevo, gramos: aNumero(gramosTexto) }) : null
  // Regla: la comida no puede pasar de las kcal que armó el entrenador (bajar sí se puede).
  const maxGramos = elegido ? gramosMaximosParaTope({ nuevo: elegido.nuevo, tope }) : 0
  const vista = vistaBase && !vistaBase.error && !cabeEnTope(vistaBase.aporte.calorias, tope)
    ? { ...vistaBase, error: `Con esa cantidad tu comida pasaría de sus ${numero(presupuesto)} kcal. Máximo ${numero(maxGramos)} g${elegido.soloCantidad ? '' : ' de este alimento'}.` }
    : vistaBase
  // «Volver al original» tampoco puede pasarse (p. ej. si agregaste algo con el espacio que dejó el reemplazo).
  const originalCabe = !a.reemplazo || cabeEnTope(Number(a.origen.asignado?.calorias ?? 0) * FACTOR_AJUSTE_MIN, tope)

  const confirmar = (nuevo, gramos) => onConfirmar({ nuevo, gramos, alcance })
  const cantidadCambiada = vista && !vista.error && vista.gramos !== elegido.calculo.gramos
  const otroEstado = variante.alimento?.estado
  const estaReemplazado = Boolean(a.reemplazo)
  const sePuedeAjustar = Boolean(a.base) // solo los alimentos con macros por 100 g (los del catálogo)

  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold">Cambiar «{a.alimento}»</p>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cerrar</button>
      </div>

      {/* Alcance: vale para todo lo que se confirme abajo */}
      <SelectorAlcance valor={alcance} onCambio={setAlcance} nombre={`alcance-${a.clave}`}
        ayuda={{ dia: 'Mañana vuelve a tu menú normal.', adelante: 'Se queda así cada día hasta que lo cambies de nuevo o tu entrenador modifique el menú.' }} />

      {!conectado && (
        <p role="status" className="text-sm text-alerta">
          Sin conexión: puedes volver al original, pero para cocinar o buscar otro alimento necesitas internet.
        </p>
      )}

      {/* Vista previa de un cambio elegido */}
      {elegido ? (
        <div className="flex flex-col gap-2">
          <p className="text-base">
            <span className="font-semibold">{elegido.nuevo.nombre}</span>
            <span className="ml-2 rounded-full bg-fondo px-2 py-0.5 text-sm font-semibold text-enlace">{textoEstado(elegido.nuevo.estado)}</span>
          </p>
          <div className="flex flex-col gap-1">
            <label htmlFor={`gramos-${a.clave}`} className="text-sm text-suave">Cantidad (g)</label>
            <input id={`gramos-${a.clave}`} inputMode="decimal" value={gramosTexto}
              onChange={(e) => setGramosTexto(e.target.value)} aria-invalid={Boolean(vista.error)}
              className={`${CAMPO} text-2xl font-bold`} />
          </div>
          {vista.error ? (
            <p role="alert" className="text-sm text-alerta">{vista.error}</p>
          ) : (
            <>
              <p className="text-sm text-suave">
                {numero(vista.aporte.calorias)} kcal · P {numero(vista.aporte.proteina)} · C {numero(vista.aporte.carbohidratos)} · G {numero(vista.aporte.grasas)} g
              </p>
              <p className="text-sm text-suave">
                {elegido.soloCantidad
                  ? 'Mismo alimento con otra cantidad: los demás alimentos de la comida se ajustan solos'
                  : cantidadCambiada ? 'Cantidad ajustada por ti' : 'Cantidad calculada para igualar tus calorías'}
                {' '}({numero(a.asignado.calorias)} kcal antes).
                {vista.diferencia.pctKcal !== null && vista.diferencia.pctKcal !== 0 && (
                  <span className="font-semibold text-alerta"> Las calorías cambian {signo(vista.diferencia.calorias)} kcal ({signo(vista.diferencia.pctKcal)} %).</span>
                )}
              </p>
              {vista.gramos > GRAMOS_RAZONABLES_MAX && (
                <p role="status" className="text-sm font-semibold text-alerta">Es una cantidad muy grande: revísala antes de guardar.</p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => confirmar(elegido.nuevo, vista.gramos)} disabled={Boolean(vista.error)} className={BOTON}>
              Guardar cambio
            </button>
            <button type="button" onClick={() => setElegido(null)} className={BOTON_SEC}>Elegir otro</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {otroEstado && (
              <button type="button" onClick={() => elegir(variante.alimento)} className={BOTON_SEC}>
                {`Pasar a ${otroEstado}`}
              </button>
            )}
            <button type="button" onClick={() => setBuscando((b) => !b)} disabled={!conectado} className={BOTON_SEC}>
              Reemplazar por otro alimento
            </button>
            {sePuedeAjustar && (
              <button type="button" onClick={ajustarCantidad} className={BOTON_SEC}>Ajustar cantidad</button>
            )}
            {estaReemplazado && (
              <button type="button" onClick={() => confirmar(null, null)} disabled={!originalCabe} className={BOTON_SEC}>
                {`Volver a ${a.reemplazo.original}`}
              </button>
            )}
          </div>
          {estaReemplazado && !originalCabe && (
            <p role="status" className="text-sm text-alerta">Para volver a {a.reemplazo.original} falta espacio en esta comida: quita o baja lo que agregaste.</p>
          )}
          {variante.cargando && conectado && <p role="status" className="text-xs text-suave">Revisando si hay versión cruda o cocida...</p>}
          {variante.error && <p role="alert" className="text-sm text-alerta">{variante.error}</p>}

          {buscando && conectado && (
            <div className="flex flex-col gap-2">
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar (ej: atún, pavo)..."
                aria-label="Buscar un alimento para reemplazar" className={CAMPO} />
              <p className="text-xs text-suave">
                Puedes elegir cualquier alimento del catálogo. Primero van los sugeridos: parecidos a este alimento y que encajan con la comida.
              </p>
              {lista.cargando && <p role="status" className="text-sm text-suave">Buscando...</p>}
              {lista.error && <p role="alert" className="text-sm text-alerta">{lista.error}</p>}
              {!lista.cargando && !lista.error && lista.alimentos.length === 0 && (
                <p className="text-sm text-suave">No hay alimentos que coincidan.</p>
              )}
              {sugeridos.length > 0 && (
                <>
                  <h3 className="text-sm font-semibold text-exito">Sugeridos</h3>
                  <ul className="flex flex-col gap-2">
                    {sugeridos.map((f) => <FilaAlimentoCatalogo key={f.id} f={f} onElegir={elegir} />)}
                  </ul>
                </>
              )}
              {otros.length > 0 && (
                <>
                  {sugeridos.length > 0 && <h3 className="text-sm font-semibold text-suave">Otros alimentos</h3>}
                  <ul className="flex flex-col gap-2">
                    {otros.map((f) => <FilaAlimentoCatalogo key={f.id} f={f} onElegir={elegir} />)}
                  </ul>
                </>
              )}
              {lista.alimentos.length >= 30 && (
                <p className="text-xs text-suave">Hay más alimentos: escribe arriba para buscar uno en especial.</p>
              )}
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
