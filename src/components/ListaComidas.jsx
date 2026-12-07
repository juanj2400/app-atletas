// =====================================================================
// ListaComidas — las comidas del día de un atleta, para CONSULTAR (y cambiar alimentos puntualmente).
//
// Es de PRESENTACIÓN: no consulta nada, dibuja la lista que recibe (la forma que entrega
// `armarComidas` de lib/comidas.js, con los reemplazos ya aplicados por `aplicarReemplazos`).
// Cada comida es una tarjeta desplegable (<details>: funciona sin JavaScript y es accesible) que
// arranca ABIERTA, para que el atleta vea de un vistazo qué comer, en qué estado (crudo o cocido) y
// en qué cantidad exacta; puede cerrar las que ya pasaron.
//
// Si los alimentos vienen del catálogo (snapshot de la migración 25) también muestra los macros de
// cada alimento y el total de la comida; los menús antiguos o manuales se ven como siempre.
//
// CAMBIOS (migración 41): cada comida tiene UNA sola opción. Con `onReemplazar`, cada alimento del
// catálogo tiene un botón «Cambiar» que abre `CambiarAlimento` (pasar a cocido, reemplazar por otro o
// volver al original, solo hoy o de hoy en adelante). Un alimento reemplazado se marca con su origen.
// AGREGAR Y QUITAR (migración 60): con `onQuitar` cada alimento tiene «Quitar» (`QuitarAlimento`); con `onAgregar`
// cada comida tiene «Agregar alimento» (`AgregarAlimento`: cualquier alimento del catálogo, para completar calorías);
// con `onRestaurar`, lo quitado del menú se lista en «Quitaste...» con «Volver a poner». Los extras del atleta se marcan
// «Agregado por ti». `contexto` = { totalDia, objetivo } solo sirve para mostrar cómo quedaría el día al agregar.
// Sin estas funciones (vista de solo lectura) no hay botones.
// =====================================================================
import { useState } from 'react'
import { textoCantidad, totalesAsignados } from '../lib/comidas'
import { FACTOR_AJUSTE_MIN, TOLERANCIA_KCAL, cabeEnTope, sePuedeReemplazar, topeKcalDeComida } from '../lib/reemplazos'
import { textoEstado } from '../lib/alimentos'
import { TARJETA, BOTON_SEC } from '../lib/estilos'
import CambiarAlimento from './CambiarAlimento'
import AgregarAlimento from './AgregarAlimento'
import QuitarAlimento from './QuitarAlimento'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

const textoAlcance = (alcance) => (alcance === 'dia' ? 'solo hoy' : 'de hoy en adelante')

// Una comida con sus alimentos. Está aparte para recordar qué panel está abierto (Cambiar o Quitar de un alimento, o Agregar).
function TarjetaComidaAtleta({ comida, comidaPerm, conectado, onReemplazar, onAgregar, onQuitar, onRestaurar, contexto }) {
  const alimentos = comida.alimentos
  const quitados = comida.quitados ?? []
  const totales = totalesAsignados(alimentos)
  const hayMacros = alimentos.some((a) => a.asignado)
  const [panel, setPanel] = useState(null) // { tipo: 'cambiar' | 'quitar' | 'agregar', clave } con el panel abierto
  // Tope de calorías de la comida: el atleta no puede subirlas (ver `topeKcalDeComida`). Sin presupuesto no se cambia nada.
  const sinPresupuesto = comida.presupuestoKcal == null
  const topeDe = (clave) => (alcance) => topeKcalDeComida({ comidaHoy: comida, comidaPerm, clave, alcance })

  async function confirmar(a, cambio) {
    setPanel(null)
    await onReemplazar(comida, a, cambio)
  }
  async function confirmarQuitar(a, cambio) {
    setPanel(null)
    await onQuitar(comida, a, cambio)
  }
  async function confirmarAgregar(cambio) {
    setPanel(null)
    await onAgregar(comida, cambio)
  }

  return (
    <li>
      <details open className={`${TARJETA} group`}>
        {/* min-h-11: el encabezado es el botón de abrir/cerrar y debe ser fácil de tocar */}
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block text-xl font-bold leading-tight">{comida.nombre}</span>
            <span className="block text-sm text-suave">
              {alimentos.length} {alimentos.length === 1 ? 'alimento' : 'alimentos'}
              {hayMacros && ` · ${numero(totales.calorias)} kcal`}
            </span>
          </span>
          <span aria-hidden="true" className="text-xl text-enlace transition-transform group-open:rotate-90">›</span>
        </summary>

        {comida.notas && (
          <p className="mt-2 rounded-xl bg-hundido p-3 text-base text-suave">{comida.notas}</p>
        )}

        {alimentos.length === 0 ? (
          <p className="mt-2 text-sm text-suave">
            {quitados.length > 0 ? 'Quitaste todos los alimentos de esta comida.' : 'Tu entrenador aún no agregó alimentos a esta comida.'}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-borde">
            {alimentos.map((a) => (
              <li key={a.id} className="py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold leading-snug">
                      {a.alimento}
                      {/* Estado de preparación: crudo o cocido (en "n/a" o en menús antiguos no se muestra) */}
                      {(a.estado === 'crudo' || a.estado === 'cocido') && (
                        <span className="ml-2 rounded-full bg-hundido px-2 py-0.5 align-middle text-sm font-semibold text-enlace">
                          {textoEstado(a.estado)}
                        </span>
                      )}
                    </span>
                    {a.extra && (
                      <span className="block text-sm text-exito">
                        Agregado por ti · {textoAlcance(a.extra.alcance)}
                        {a.extra.pendiente && ' · se guardará al volver la conexión'}
                      </span>
                    )}
                    {a.reemplazo && (
                      <span className="block text-sm text-exito">
                        En lugar de {a.reemplazo.original}{a.reemplazo.estadoOriginal ? ` (${a.reemplazo.estadoOriginal})` : ''}
                        {' · '}{a.reemplazo.alcance === 'dia' ? 'solo hoy' : 'de hoy en adelante'}
                        {a.reemplazo.pendiente && ' · se guardará al volver la conexión'}
                      </span>
                    )}
                    {a.ajusteDia && !a.ajusteAuto && (
                      <span className="block text-sm text-enlace">
                        Ajustado a las calorías de hoy, día libre (antes {numero(a.ajusteDia.antes)} g)
                      </span>
                    )}
                    {a.ajusteAuto && (
                      <span className="block text-sm text-enlace">
                        Ajustado para mantener las calorías de la comida (antes {numero(a.sinAjuste.cantidad)} g)
                      </span>
                    )}
                    {a.nota && <span className="block text-sm text-suave">{a.nota}</span>}
                    {a.asignado && (
                      <span className="block text-sm text-suave">
                        {numero(a.asignado.calorias)} kcal · P {numero(a.asignado.proteina)} · C {numero(a.asignado.carbohidratos)} · G {numero(a.asignado.grasas)} g
                      </span>
                    )}
                  </span>
                  {/* La cantidad es lo importante: va a la derecha, en negrita y sin partirse */}
                  <span className="shrink-0 whitespace-nowrap text-xl font-bold">{textoCantidad(a.cantidad, a.unidad)}</span>
                </div>

                {(onReemplazar || onQuitar) && (
                  panel?.clave === a.clave ? (
                    panel.tipo === 'cambiar' ? (
                      <CambiarAlimento alimento={a} comida={comida.nombre} conectado={conectado} topeDe={topeDe(a.clave)} onCerrar={() => setPanel(null)}
                        onConfirmar={(cambio) => confirmar(a, cambio)} />
                    ) : (
                      <QuitarAlimento alimento={a} onCerrar={() => setPanel(null)} onConfirmar={(cambio) => confirmarQuitar(a, cambio)} />
                    )
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {onReemplazar && !sinPresupuesto && sePuedeReemplazar(a) && (
                        <button type="button" onClick={() => setPanel({ tipo: 'cambiar', clave: a.clave })} className={BOTON_SEC}
                          aria-label={`Cambiar ${a.alimento} en ${comida.nombre}`}>
                          Cambiar
                        </button>
                      )}
                      {onQuitar && (
                        <button type="button" onClick={() => setPanel({ tipo: 'quitar', clave: a.clave })} className={BOTON_SEC}
                          aria-label={`Quitar ${a.alimento} de ${comida.nombre}`}>
                          Quitar
                        </button>
                      )}
                    </div>
                  )
                )}
              </li>
            ))}
          </ul>
        )}

        {quitados.length > 0 && (
          <div className="mt-2 rounded-xl bg-hundido p-3">
            <p className="text-sm font-semibold text-suave">Quitaste de esta comida</p>
            <ul className="mt-1 flex flex-col gap-2">
              {quitados.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-sm text-suave">
                    <span className="line-through">{q.alimento}</span> · {textoAlcance(q.quitado.alcance)}
                    {q.quitado.pendiente && ' · se guardará al volver la conexión'}
                  </span>
                  {onRestaurar && (
                    <button type="button" onClick={() => onRestaurar(comida, q)} disabled={sinPresupuesto || !cabeEnTope(Number(q.asignado?.calorias ?? 0) * FACTOR_AJUSTE_MIN, topeDe(null)('adelante').tope)}
                      title="Solo se puede volver a poner si cabe en las calorías de la comida" className={`${BOTON_SEC} shrink-0`}
                      aria-label={`Volver a poner ${q.alimento} en ${comida.nombre}`}>
                      Volver a poner
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {sinPresupuesto && (onReemplazar || onAgregar) && (
          <p className="mt-2 text-sm text-suave">Esta comida tiene alimentos sin calorías calculadas: pídele a tu entrenador que la actualice para poder cambiarla o agregarle.</p>
        )}
        {onAgregar && !sinPresupuesto && (
          panel?.tipo === 'agregar' ? (
            <AgregarAlimento comida={comida} topeDe={topeDe(null)} conectado={conectado} totalDia={contexto?.totalDia ?? null} objetivo={contexto?.objetivo ?? null}
              onCerrar={() => setPanel(null)} onConfirmar={confirmarAgregar} />
          ) : (
            <button type="button" onClick={() => setPanel({ tipo: 'agregar', clave: null })} className={`${BOTON_SEC} mt-3`}
              aria-label={`Agregar un alimento a ${comida.nombre}`}>
              Agregar alimento
            </button>
          )
        )}

        {hayMacros && comida.presupuestoKcal != null && comida.presupuestoKcal - totales.calorias > TOLERANCIA_KCAL && alimentos.length > 0 && (
          <p role="status" className="mt-2 text-sm text-suave">
            Esta comida quedó {numero(comida.presupuestoKcal - totales.calorias)} kcal por debajo de las {numero(comida.presupuestoKcal)} de tu menú: los demás alimentos ya subieron al máximo permitido.
          </p>
        )}
        {hayMacros && (
          <p className="mt-2 rounded-xl bg-hundido p-3 text-base">
            <span className="font-semibold">Total: </span>
            <span className="font-bold">{numero(totales.calorias)} kcal</span>
            <span className="text-suave"> · P {numero(totales.proteina)} · C {numero(totales.carbohidratos)} · G {numero(totales.grasas)} g</span>
          </p>
        )}
      </details>
    </li>
  )
}

export default function ListaComidas({ comidas, comidasPerm = [], conectado = true, onReemplazar = null, onAgregar = null, onQuitar = null, onRestaurar = null, contexto = null }) {
  return (
    <ul className="flex flex-col gap-3">
      {comidas.map((comida) => (
        <TarjetaComidaAtleta key={comida.id} comida={comida} comidaPerm={comidasPerm.find((c) => c.id === comida.id) ?? null} conectado={conectado} onReemplazar={onReemplazar}
          onAgregar={onAgregar} onQuitar={onQuitar} onRestaurar={onRestaurar} contexto={contexto} />
      ))}
    </ul>
  )
}
