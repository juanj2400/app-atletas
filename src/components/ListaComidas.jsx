// =====================================================================
// ListaComidas — las comidas del día de un atleta, para CONSULTAR (solo lectura).
//
// Es de PRESENTACIÓN: no consulta nada, dibuja la lista que recibe (la forma que entrega
// `armarComidas` de lib/comidas.js). Cada comida es una tarjeta desplegable (<details>:
// funciona sin JavaScript y es accesible) que arranca ABIERTA, para que el atleta vea de
// un vistazo qué comer, en qué estado (crudo o cocido) y en qué cantidad exacta; puede cerrar
// las que ya pasaron.
//
// Si los alimentos vienen del catálogo (snapshot de la migración 25) también muestra los
// macros de cada alimento y el total de la comida; los menús antiguos o manuales se ven como siempre.
//
// OPCIONES (migración 31): si el entrenador dejó 2 o 3 opciones en una comida, el atleta las ve (todas
// aportan lo mismo) y elige cuál tomar hoy. Primero «mira» una opción (botones Opción 1, 2, 3) y luego la
// elige con el botón de abajo. La elección la guarda quien usa este componente (`onElegir`); con
// `onElegir` vacío (por ejemplo, una vista de solo lectura) se muestran las opciones sin poder elegir.
// =====================================================================
import { useState } from 'react'
import { opcionesConAlimentos, textoCantidad, totalesAsignados } from '../lib/comidas'
import { claveComida } from '../lib/eleccionesComidas'
import { textoEstado } from '../lib/alimentos'
import { BOTON, TARJETA } from '../lib/estilos'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

// Una comida con sus opciones. Está aparte para poder recordar qué opción se está mirando.
function TarjetaComidaAtleta({ comida, eleccion, onElegir }) {
  const opciones = opcionesConAlimentos(comida)
  // Sin alimentos (o solo con la opción 1) se ve como siempre.
  const visibles = opciones.length > 0 ? opciones : [{ opcion: 1, alimentos: comida.alimentos }]
  const variasOpciones = visibles.length > 1
  const [viendo, setViendo] = useState(() => (visibles.some((o) => o.opcion === eleccion?.opcion) ? eleccion.opcion : visibles[0].opcion))
  const actual = visibles.find((o) => o.opcion === viendo) ?? visibles[0]
  const alimentos = actual.alimentos
  const totales = totalesAsignados(alimentos)
  const hayMacros = alimentos.some((a) => a.asignado)
  const elegidaVisible = visibles.some((o) => o.opcion === eleccion?.opcion) ? eleccion.opcion : null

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
              {variasOpciones && ` · ${visibles.length} opciones`}
              {variasOpciones && elegidaVisible && ` · elegiste la ${elegidaVisible}`}
            </span>
          </span>
          <span aria-hidden="true" className="text-xl text-enlace transition-transform group-open:rotate-90">›</span>
        </summary>

        {comida.notas && (
          <p className="mt-2 rounded-xl bg-hundido p-3 text-base text-suave">{comida.notas}</p>
        )}

        {variasOpciones && (
          <div className="mt-3">
            <p className="text-sm text-suave">Todas las opciones aportan lo mismo. Mira cada una y elige cuál vas a tomar.</p>
            <div role="group" aria-label={`Opciones de ${comida.nombre}`} className="mt-2 grid grid-cols-3 gap-2">
              {visibles.map((o) => {
                const t = totalesAsignados(o.alimentos)
                const conMacros = o.alimentos.some((a) => a.asignado)
                const activa = o.opcion === actual.opcion
                return (
                  <button
                    key={o.opcion}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setViendo(o.opcion)}
                    className={`min-h-11 rounded-xl border px-2 py-1 text-base font-semibold ${activa ? 'border-primario bg-primario text-white' : 'border-borde'}`}
                  >
                    <span className="block">Opción {o.opcion}</span>
                    {conMacros && <span className={`block text-sm font-normal ${activa ? 'text-white' : 'text-suave'}`}>{numero(t.calorias)} kcal</span>}
                    {elegidaVisible === o.opcion && <span className={`block text-sm font-normal ${activa ? 'text-white' : 'text-exito'}`}>Elegida</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {alimentos.length === 0 ? (
          <p className="mt-2 text-sm text-suave">Tu entrenador aún no agregó alimentos a esta comida.</p>
        ) : (
          <ul className="mt-2 divide-y divide-borde">
            {alimentos.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 py-2.5">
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
                  {a.nota && <span className="block text-sm text-suave">{a.nota}</span>}
                  {a.asignado && (
                    <span className="block text-sm text-suave">
                      {numero(a.asignado.calorias)} kcal · P {numero(a.asignado.proteina)} · C {numero(a.asignado.carbohidratos)} · G {numero(a.asignado.grasas)} g
                    </span>
                  )}
                </span>
                {/* La cantidad es lo importante: va a la derecha, en negrita y sin partirse */}
                <span className="shrink-0 whitespace-nowrap text-xl font-bold">{textoCantidad(a.cantidad, a.unidad)}</span>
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

        {variasOpciones && onElegir && (
          elegidaVisible === actual.opcion ? (
            <p role="status" className="mt-3 rounded-xl bg-hundido p-3 text-base font-semibold text-exito">
              Esta es tu opción de hoy.
              {eleccion?.pendiente && <span className="block text-xs font-normal text-suave">Se guardará sola cuando vuelva la conexión.</span>}
            </p>
          ) : (
            <button type="button" onClick={() => onElegir(comida, actual.opcion)} className={`${BOTON} mt-3 w-full`}>
              {elegidaVisible ? `Cambiar a la opción ${actual.opcion}` : `Elegir la opción ${actual.opcion} para hoy`}
            </button>
          )
        )}
      </details>
    </li>
  )
}

export default function ListaComidas({ comidas, elecciones = {}, onElegir = null }) {
  return (
    <ul className="flex flex-col gap-3">
      {comidas.map((comida) => (
        <TarjetaComidaAtleta
          key={comida.id}
          comida={comida}
          eleccion={elecciones[claveComida(comida.nombre)] ?? null}
          onElegir={onElegir}
        />
      ))}
    </ul>
  )
}
