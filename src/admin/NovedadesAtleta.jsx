// =====================================================================
// NovedadesAtleta — resumen corto de lo que hizo el atleta desde la última vez que lo revisaste.
//
// Es de PRESENTACIÓN: recibe el resultado de `useNovedadesAtleta` (lo carga DetalleAtleta) y dibuja las líneas
// de `lib/novedades.js`. Cada línea lleva a su sección (`onIr(pestana, seccion)`). Si no hay nada nuevo, una
// sola línea tranquila; si la migración 42 aún no está aplicada (datos null), no dibuja nada.
// =====================================================================
import { TARJETA } from '../lib/estilos'
import { lineasNovedades, textoVentana } from '../lib/novedades'

const PUNTO = { atencion: 'bg-alerta', nuevo: 'bg-enlace' }

export default function NovedadesAtleta({ estado, onIr }) {
  if (estado.cargando) return <p role="status" className="text-sm text-suave">Revisando novedades...</p>
  if (!estado.datos) return null

  const lineas = lineasNovedades(estado.datos)
  const hayAtencion = lineas.some((l) => l.nivel === 'atencion')

  return (
    <section aria-labelledby="novedades-atleta" className={`${TARJETA} ${hayAtencion ? 'border-alerta' : ''}`}>
      <h3 id="novedades-atleta" className="font-bold">Novedades</h3>
      <p className="text-xs text-suave">{textoVentana(estado.vistoEn)}</p>

      {lineas.length === 0 ? (
        <p className="mt-2 text-sm text-suave">Sin novedades: no ha registrado nada nuevo.</p>
      ) : (
        <ul className="mt-1 flex flex-col">
          {lineas.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => onIr(l.pestana, l.seccion)}
                className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm">
                <span className="flex min-w-0 items-start gap-2">
                  <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[l.nivel]}`} />
                  <span className="min-w-0">{l.texto}</span>
                </span>
                <span className="shrink-0 text-enlace" aria-hidden="true">Ver ›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {estado.incompleto && (
        <p role="status" className="mt-1 text-xs text-alerta">Una parte de las novedades no se pudo cargar; el resumen puede estar incompleto.</p>
      )}
    </section>
  )
}
