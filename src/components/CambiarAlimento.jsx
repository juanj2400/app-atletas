// =====================================================================
// CambiarAlimento — panel del ATLETA para cambiar un alimento de su comida (migración 41).
//
// Tres cosas, siempre con la misma pregunta de alcance («solo hoy» o «de hoy en adelante»):
//   1. «Pasar a cocido / crudo»: el mismo alimento en el otro estado, con los gramos ajustados para
//      que aporte las mismas calorías.
//   2. «Reemplazar por otro»: un alimento de la misma categoría; la cantidad se calcula para igualar
//      el macro principal del original (y se muestra cuánto cambian las calorías).
//   3. «Volver al original» (si ya está reemplazado).
// Es de PRESENTACIÓN: no guarda nada; al confirmar llama a `onConfirmar({ nuevo, gramos, alcance })`
// (`nuevo` null = volver al original). Buscar en el catálogo necesita internet; guardar no (cola).
// =====================================================================
import { useEffect, useState } from 'react'
import { buscarAlimentosParaReemplazo, buscarVarianteDeAlimento } from '../lib/buscarReemplazos'
import { ALCANCES, ETIQUETA_CRITERIO, calcularReemplazo } from '../lib/reemplazos'
import { textoEstado } from '../lib/alimentos'
import { BOTON, BOTON_SEC, CAMPO } from '../lib/estilos'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })
const signo = (n) => `${n > 0 ? '+' : ''}${numero(n)}`

export default function CambiarAlimento({ alimento: a, conectado, onConfirmar, onCerrar }) {
  const [variante, setVariante] = useState({ cargando: true, alimento: null, error: '' })
  const [buscando, setBuscando] = useState(false)
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState({ cargando: false, alimentos: [], error: '' })
  const [elegido, setElegido] = useState(null) // { nuevo, calculo }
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

  // Búsqueda de reemplazos: al abrir trae sugerencias de la misma categoría y luego filtra al escribir (300 ms).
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

  function elegir(nuevo, criterio) {
    setError('')
    const calculo = calcularReemplazo({ original: a, nuevo, criterio })
    if (calculo.error) { setError(calculo.error); return }
    setElegido({ nuevo, calculo })
  }

  const confirmar = (nuevo, gramos) => onConfirmar({ nuevo, gramos, alcance })
  const otroEstado = variante.alimento?.estado
  const estaReemplazado = Boolean(a.reemplazo)

  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold">Cambiar «{a.alimento}»</p>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cerrar</button>
      </div>

      {/* Alcance: vale para todo lo que se confirme abajo */}
      <fieldset>
        <legend className="mb-1 text-sm text-suave">¿Hasta cuándo aplica?</legend>
        <div className="grid grid-cols-2 gap-2">
          {ALCANCES.map((o) => (
            <label key={o.valor}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-center text-base font-semibold ${alcance === o.valor ? 'border-primario bg-primario text-white' : 'border-borde'}`}>
              <input type="radio" name={`alcance-${a.clave}`} value={o.valor} checked={alcance === o.valor}
                onChange={() => setAlcance(o.valor)} className="sr-only" />
              {o.etiqueta}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-suave">
          {alcance === 'dia' ? 'Mañana vuelve a tu menú normal.' : 'Se queda así cada día hasta que lo cambies de nuevo o tu entrenador modifique el menú.'}
        </p>
      </fieldset>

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
          <p className="text-2xl font-bold">{elegido.calculo.gramos} g</p>
          <p className="text-sm text-suave">
            {numero(elegido.calculo.aporte.calorias)} kcal · P {numero(elegido.calculo.aporte.proteina)} · C {numero(elegido.calculo.aporte.carbohidratos)} · G {numero(elegido.calculo.aporte.grasas)} g
          </p>
          <p className="text-sm text-suave">
            Cantidad calculada para igualar tus {ETIQUETA_CRITERIO[elegido.calculo.criterio]}
            {' '}({numero(a.asignado.calorias)} kcal antes).
            {elegido.calculo.diferencia.pctKcal !== null && elegido.calculo.diferencia.pctKcal !== 0 && (
              <span className="font-semibold text-alerta"> Las calorías cambian {signo(elegido.calculo.diferencia.calorias)} kcal ({signo(elegido.calculo.diferencia.pctKcal)} %).</span>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => confirmar(elegido.nuevo, elegido.calculo.gramos)} className={BOTON}>
              Guardar cambio
            </button>
            <button type="button" onClick={() => setElegido(null)} className={BOTON_SEC}>Elegir otro</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {otroEstado && (
              <button type="button" onClick={() => elegir(variante.alimento, 'calorias')} className={BOTON_SEC}>
                {`Pasar a ${otroEstado}`}
              </button>
            )}
            <button type="button" onClick={() => setBuscando((b) => !b)} disabled={!conectado} className={BOTON_SEC}>
              Reemplazar por otro alimento
            </button>
            {estaReemplazado && (
              <button type="button" onClick={() => confirmar(null, null)} className={BOTON_SEC}>
                {`Volver a ${a.reemplazo.original}`}
              </button>
            )}
          </div>
          {variante.cargando && conectado && <p role="status" className="text-xs text-suave">Revisando si hay versión cruda o cocida...</p>}
          {variante.error && <p role="alert" className="text-sm text-alerta">{variante.error}</p>}

          {buscando && conectado && (
            <div className="flex flex-col gap-2">
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar (ej: atún, pavo)..."
                aria-label="Buscar un alimento para reemplazar" className={CAMPO} />
              <p className="text-xs text-suave">Solo aparecen alimentos de la misma categoría.</p>
              {lista.cargando && <p role="status" className="text-sm text-suave">Buscando...</p>}
              {lista.error && <p role="alert" className="text-sm text-alerta">{lista.error}</p>}
              {!lista.cargando && !lista.error && lista.alimentos.length === 0 && (
                <p className="text-sm text-suave">No hay alimentos que coincidan.</p>
              )}
              <ul className="flex flex-col gap-2">
                {lista.alimentos.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-borde bg-superficie p-3">
                    <span className="min-w-0">
                      <span className="block text-base font-semibold">
                        {f.nombre}
                        {f.estado !== 'n/a' && <span className="ml-2 text-sm font-normal text-enlace">· {textoEstado(f.estado)}</span>}
                      </span>
                      <span className="block text-xs text-suave">{numero(f.calorias)} kcal por 100 g</span>
                    </span>
                    <button type="button" onClick={() => elegir(f)} className={BOTON_SEC}>Elegir</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
    </div>
  )
}
