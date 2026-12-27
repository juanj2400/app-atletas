// =====================================================================
// AjusteCaloriasCheckIn — en el check-in, cuando el atleta dice que ayer consumió MÁS o MENOS
// calorías, puede anotar los alimentos que explican la diferencia (opcional).
// Busca en el catálogo (con internet), elige la cantidad en gramos o en porciones genéricas
// ("2 huevos") y ve una vista previa de las calorías. Solo presenta y arma la lista: el estado
// vive en CheckIn y la base de datos recalcula las calorías al guardar.
// =====================================================================
import { useEffect, useState } from 'react'
import { buscarAlimentosCheckin } from '../lib/buscarAlimentosCheckin'
import { terminosBusqueda } from '../lib/alimentos'
import {
  MAX_ALIMENTOS_AJUSTE, caloriasDeItem, itemDeAlimento, leerCantidad, textoCantidadItem, totalAjuste,
} from '../lib/ajusteCheckin'
import { textoEstado } from '../lib/alimentos'
import { CAMPO, BOTON, BOTON_SEC } from '../lib/estilos'

const num = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

export default function AjusteCaloriasCheckIn({ tipo, items, onChange }) {
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState({ alimentos: [], cargando: false, error: '' })
  const [elegido, setElegido] = useState(null) // alimento del buscador al que se le pone cantidad
  const [modo, setModo] = useState('gramos')
  const [cantidad, setCantidad] = useState('')
  const [errorCantidad, setErrorCantidad] = useState('')

  const mas = tipo === 'mas'
  const lleno = items.length >= MAX_ALIMENTOS_AJUSTE

  // Búsqueda con espera de 300 ms tras la última tecla; con menos de 2 letras no consulta.
  useEffect(() => {
    const palabras = terminosBusqueda(texto).join('')
    if (palabras.length < 2) { setResultado({ alimentos: [], cargando: false, error: '' }); return undefined }
    let cancelado = false
    setResultado((r) => ({ ...r, cargando: true, error: '' }))
    const t = setTimeout(() => {
      buscarAlimentosCheckin(texto).then(({ alimentos, error }) => {
        if (cancelado) return
        setResultado(error ? { alimentos: [], cargando: false, error } : { alimentos, cargando: false, error: '' })
      })
    }, 300)
    return () => { cancelado = true; clearTimeout(t) }
  }, [texto])

  function elegir(alimento) {
    setElegido(alimento)
    setModo(alimento.porcion_g == null ? 'gramos' : 'porciones')
    setCantidad(alimento.porcion_g == null ? '' : '1')
    setErrorCantidad('')
  }

  function agregar() {
    const r = leerCantidad({ modo, texto: cantidad, alimento: elegido })
    if (r.error) return setErrorCantidad(r.error)
    onChange([...items, itemDeAlimento(elegido, modo, r.valor)])
    setElegido(null); setCantidad(''); setTexto('')
  }

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-borde pt-4">
      <div>
        <p className="font-semibold">{mas ? '¿Qué comiste de más?' : '¿Qué dejaste de comer?'} <span className="font-normal text-suave">· opcional</span></p>
        <p className="text-sm text-suave">
          {mas
            ? 'Anota lo que comiste fuera de tu plan: así tu entrenador ve cuántas calorías de más fueron.'
            : 'Anota lo que no comiste de tu plan: así tu entrenador ve cuántas calorías te faltaron.'}
        </p>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((it) => (
            <li key={it.clave} className="flex items-center justify-between gap-2 rounded-xl bg-hundido p-3">
              <div className="min-w-0">
                <p className="font-semibold">{it.nombre} <span className="text-sm font-normal text-suave">· {textoEstado(it.estado)}</span></p>
                <p className="text-sm text-suave">{textoCantidadItem(it)} · <span className="tabular-nums">{num(caloriasDeItem(it))}</span> kcal</p>
              </div>
              <button type="button" onClick={() => onChange(items.filter((x) => x.clave !== it.clave))}
                aria-label={`Quitar ${it.nombre}`} className="min-h-11 px-2 text-sm font-semibold text-alerta">Quitar</button>
            </li>
          ))}
          <li className="text-sm">
            <span className="font-semibold tabular-nums">≈ {num(totalAjuste(items))} kcal</span>
            <span className="text-suave"> {mas ? 'de más' : 'de menos'} (la cifra final la calcula la app al guardar)</span>
          </li>
        </ul>
      )}

      {elegido ? (
        <div className="flex flex-col gap-2 rounded-xl border border-borde p-3">
          <p className="font-semibold">{elegido.nombre} <span className="text-sm font-normal text-suave">· {textoEstado(elegido.estado)}</span></p>
          {elegido.porcion_g != null && (
            <div role="group" aria-label="Medir en" className="grid grid-cols-2 gap-2">
              {[['porciones', `Porciones (${elegido.porcion_nombre})`], ['gramos', 'Gramos']].map(([valor, etiqueta]) => (
                <button key={valor} type="button" aria-pressed={modo === valor}
                  onClick={() => { setModo(valor); setCantidad(valor === 'porciones' ? '1' : ''); setErrorCantidad('') }}
                  className={`min-h-11 rounded-xl border px-2 text-sm font-semibold ${modo === valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`}>
                  {etiqueta}
                </button>
              ))}
            </div>
          )}
          <div>
            <label htmlFor="aj-cantidad" className="text-xs text-suave">{modo === 'porciones' ? 'Cuántas porciones' : 'Gramos'}</label>
            <input id="aj-cantidad" inputMode="decimal" value={cantidad} autoFocus
              onChange={(e) => { setCantidad(e.target.value); setErrorCantidad('') }} className={CAMPO} />
          </div>
          {errorCantidad && <p role="alert" className="text-sm text-alerta">{errorCantidad}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={agregar} className={`${BOTON} flex-1`}>Agregar</button>
            <button type="button" onClick={() => setElegido(null)} className={BOTON_SEC}>Cancelar</button>
          </div>
        </div>
      ) : (
        !lleno && (
          <div>
            <label htmlFor="aj-buscar" className="text-xs text-suave">Buscar alimento</label>
            <input id="aj-buscar" type="search" value={texto} onChange={(e) => setTexto(e.target.value)}
              placeholder="Ej: arroz, huevo, banano" autoComplete="off" className={CAMPO} />
            {resultado.cargando && <p role="status" className="mt-1 text-sm text-suave">Buscando...</p>}
            {resultado.error && <p role="alert" className="mt-1 text-sm text-alerta">{resultado.error}</p>}
            {!resultado.cargando && !resultado.error && terminosBusqueda(texto).join('').length >= 2 && resultado.alimentos.length === 0 && (
              <p role="status" className="mt-1 text-sm text-suave">No hay alimentos con ese nombre en el catálogo.</p>
            )}
            {resultado.alimentos.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1">
                {resultado.alimentos.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => elegir(a)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-hundido px-3 py-2 text-left">
                      <span>{a.nombre} <span className="text-sm text-suave">· {textoEstado(a.estado)}</span></span>
                      <span className="whitespace-nowrap text-xs text-suave tabular-nums">{num(a.calorias)} kcal/100 g</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      )}
      {lleno && <p className="text-xs text-suave">Llegaste al máximo de {MAX_ALIMENTOS_AJUSTE} alimentos.</p>}
    </div>
  )
}
