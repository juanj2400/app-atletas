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
// Con `onReemplazar` vacío (vista de solo lectura) no hay botones.
// =====================================================================
import { useState } from 'react'
import { textoCantidad, totalesAsignados } from '../lib/comidas'
import { sePuedeReemplazar } from '../lib/reemplazos'
import { textoEstado } from '../lib/alimentos'
import { TARJETA, BOTON_SEC } from '../lib/estilos'
import CambiarAlimento from './CambiarAlimento'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

// Una comida con sus alimentos. Está aparte para recordar qué alimento tiene abierto el panel «Cambiar».
function TarjetaComidaAtleta({ comida, conectado, onReemplazar }) {
  const alimentos = comida.alimentos
  const totales = totalesAsignados(alimentos)
  const hayMacros = alimentos.some((a) => a.asignado)
  const [cambiando, setCambiando] = useState(null) // `clave` del alimento con el panel abierto

  async function confirmar(a, cambio) {
    setCambiando(null)
    await onReemplazar(comida, a, cambio)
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
          <p className="mt-2 text-sm text-suave">Tu entrenador aún no agregó alimentos a esta comida.</p>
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
                    {a.reemplazo && (
                      <span className="block text-sm text-exito">
                        En lugar de {a.reemplazo.original}{a.reemplazo.estadoOriginal ? ` (${a.reemplazo.estadoOriginal})` : ''}
                        {' · '}{a.reemplazo.alcance === 'dia' ? 'solo hoy' : 'de hoy en adelante'}
                        {a.reemplazo.pendiente && ' · se guardará al volver la conexión'}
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

                {onReemplazar && sePuedeReemplazar(a) && (
                  cambiando === a.clave ? (
                    <CambiarAlimento alimento={a} comida={comida.nombre} conectado={conectado} onCerrar={() => setCambiando(null)}
                      onConfirmar={(cambio) => confirmar(a, cambio)} />
                  ) : (
                    <button type="button" onClick={() => setCambiando(a.clave)} className={`${BOTON_SEC} mt-2`}
                      aria-label={`Cambiar ${a.alimento} en ${comida.nombre}`}>
                      Cambiar
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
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

export default function ListaComidas({ comidas, conectado = true, onReemplazar = null }) {
  return (
    <ul className="flex flex-col gap-3">
      {comidas.map((comida) => (
        <TarjetaComidaAtleta key={comida.id} comida={comida} conectado={conectado} onReemplazar={onReemplazar} />
      ))}
    </ul>
  )
}
