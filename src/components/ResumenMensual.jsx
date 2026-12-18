// =====================================================================
// ResumenMensual — tarjeta visual del mes anterior (solo presentación, no guarda nada).
//   <ContenidoResumen />  el contenido (lo usa también la ficha del entrenador, en línea).
//   <ResumenMensual />    el mismo contenido en una ventana a pantalla completa para el atleta.
// Los datos los arma `lib/resumenMensual.js`; aquí solo se dibujan.
// =====================================================================
import { useEffect, useId, useRef } from 'react'
import { BOTON } from '../lib/estilos'
import { formatearKg } from '../lib/progresion'
import { AnilloSesiones, BarrasSueno, LineaPeso } from './GraficosResumenMensual'

const PRIMER_NOMBRE = (n) => (n || '').trim().split(/\s+/)[0] || ''

function Tarjeta({ etiqueta, indice, className = '', children }) {
  return (
    <section className={`resumen-aparece rounded-3xl border border-borde bg-superficie p-5 ${className}`} style={{ animationDelay: `${indice * 90}ms` }}>
      <h3 className="text-xs font-semibold uppercase tracking-widest text-suave">{etiqueta}</h3>
      {children}
    </section>
  )
}

function Chip({ children, tono = 'exito' }) {
  const clase = tono === 'exito' ? 'bg-exito/15 text-exito' : tono === 'alerta' ? 'bg-alerta/15 text-alerta' : 'bg-enlace/15 text-enlace'
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${clase}`}>{children}</span>
}

function BloquePeso({ peso }) {
  const abs = formatearKg(Math.abs(peso.delta))
  const signo = peso.delta > 0 ? '+' : peso.delta < 0 ? '−' : ''
  const titulo = peso.sentido === 'estable' ? 'Peso estable' : peso.sentido === 'baja' ? `Bajaste ${abs} kg` : `Subiste ${abs} kg`
  return (
    <>
      <p className="mt-2 text-4xl font-bold">{peso.sentido === 'estable' ? '≈ 0' : signo + abs}<span className="ml-1 text-base font-semibold text-suave">kg</span></p>
      <p className="text-sm font-semibold">{titulo}</p>
      <div className="mt-3"><LineaPeso puntos={peso.puntos} /></div>
      <p className="mt-1 text-xs text-suave">Promedio de la primera semana {formatearKg(peso.de)} kg → última semana {formatearKg(peso.a)} kg.</p>
      {peso.alineado === true && <div className="mt-3"><Chip tono="exito">En línea con tu objetivo</Chip></div>}
      {peso.alineado === false && <p className="mt-3 text-xs text-alerta">Se movió distinto a lo esperado para tu objetivo: coméntalo con tu entrenador.</p>}
    </>
  )
}

function BloqueFuerza({ fuerza }) {
  return (
    <>
      {fuerza.mejoran.length === 0 ? (
        <p className="mt-3 text-sm text-suave">Aún no hay mejoras comparables. Sigue registrando tus series y las verás aquí.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {fuerza.mejoran.map((f) => (
            <li key={f.nombre} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{f.nombre}</p>
                <p className="text-xs text-suave">{formatearKg(f.base)} → {formatearKg(f.ahora)} kg</p>
              </div>
              <Chip>+{f.pct} %</Chip>
            </li>
          ))}
        </ul>
      )}
      {fuerza.estancados.length > 0 && (
        <p className="mt-3 border-t border-borde-suave pt-3 text-xs text-suave">
          En pausa este mes: <span className="font-semibold text-alerta">{fuerza.estancados.map((f) => f.nombre).join(', ')}</span>. Es normal en algunas etapas.
        </p>
      )}
      <p className="mt-3 text-[11px] text-suave">Fuerza estimada (1RM) frente al mes anterior.</p>
    </>
  )
}

function BloqueDescanso({ d }) {
  return (
    <>
      {d.sueno != null && (
        <>
          <p className="mt-2 text-4xl font-bold">{formatearKg(d.sueno)}<span className="ml-1 text-base font-semibold text-suave">h de sueño</span></p>
          <p className="text-sm text-suave">en promedio por noche{d.diasPoco > 0 ? ` · ${d.diasPoco} ${d.diasPoco === 1 ? 'noche' : 'noches'} con menos de 6 h` : ''}</p>
          <div className="mt-2"><BarrasSueno semanas={d.semanas} /></div>
        </>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {d.recuperadoPct != null && <Chip tono={d.recuperadoPct >= 70 ? 'exito' : 'alerta'}>Recuperado {d.recuperadoPct} % de los días</Chip>}
        {(d.animo.bien + d.animo.regular + d.animo.mal) > 0 && (
          <span className="text-sm text-suave" aria-label={`Ánimo: ${d.animo.bien} bien, ${d.animo.regular} regular, ${d.animo.mal} mal`}>
            😄 {d.animo.bien} · 😐 {d.animo.regular} · 😞 {d.animo.mal}
          </span>
        )}
      </div>
    </>
  )
}

function BloqueNutricion({ n }) {
  const pct = (v) => `${(v / n.respondidos) * 100}%`
  return (
    <>
      <p className="mt-2 text-4xl font-bold">{n.pct}<span className="ml-1 text-base font-semibold text-suave">% de los días</span></p>
      <p className="text-sm text-suave">cumpliste tus calorías ({n.cumplio} de {n.respondidos} días respondidos)</p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-borde" role="img" aria-label={`Cumpliste ${n.cumplio}, de menos ${n.menos}, de más ${n.mas}`}>
        <div className="bg-exito" style={{ width: pct(n.cumplio) }} />
        <div className="bg-alerta/60" style={{ width: pct(n.menos) }} />
        <div className="bg-alerta" style={{ width: pct(n.mas) }} />
      </div>
      <p className="mt-2 text-xs text-suave">De menos: {n.menos} · De más: {n.mas}</p>
    </>
  )
}

export function ContenidoResumen({ resumen, nombre = '', idTitulo }) {
  const r = resumen
  const primero = PRIMER_NOMBRE(nombre)
  let i = 0
  return (
    <div className="flex flex-col gap-4">
      <header className="resumen-aparece relative overflow-hidden rounded-3xl border border-borde bg-linear-to-br from-primario/40 via-superficie to-superficie p-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-enlace/15 blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-widest text-enlace">Resumen de {r.mes.nombre}</p>
        <h2 id={idTitulo} tabIndex={-1} className="mt-1 text-3xl font-bold outline-none">{r.titular}</h2>
        <p className="mt-1 text-sm text-suave">{primero ? `${primero}, esto` : 'Esto'} fue lo que lograste este mes.</p>
      </header>

      <Tarjeta etiqueta="Constancia" indice={++i}>
        <div className="mt-3 flex items-center gap-5">
          <AnilloSesiones valor={r.sesiones} total={r.planificados} />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold">{r.sesiones} {r.sesiones === 1 ? 'sesión completada' : 'sesiones completadas'}</p>
            {r.constanciaPct != null ? (
              <>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-borde"><div className="h-full rounded-full bg-exito" style={{ width: `${r.constanciaPct}%` }} /></div>
                <p className="mt-2 text-sm text-suave">{r.constanciaPct} % de lo planificado según tu rutina actual.</p>
              </>
            ) : <p className="mt-1 text-sm text-suave">Cada sesión suma a tu progreso.</p>}
          </div>
        </div>
      </Tarjeta>

      <div className="grid gap-4 md:grid-cols-2">
        {r.peso && <Tarjeta etiqueta="Tu cuerpo" indice={++i}><BloquePeso peso={r.peso} /></Tarjeta>}
        <Tarjeta etiqueta="Tu fuerza" indice={++i}><BloqueFuerza fuerza={r.fuerza} /></Tarjeta>
        {r.descanso && <Tarjeta etiqueta="Tu descanso" indice={++i}><BloqueDescanso d={r.descanso} /></Tarjeta>}
        {r.nutricion && <Tarjeta etiqueta="Tu alimentación" indice={++i}><BloqueNutricion n={r.nutricion} /></Tarjeta>}
      </div>

      <section className="resumen-aparece rounded-3xl border border-enlace/40 bg-linear-to-br from-enlace/10 to-superficie p-5" style={{ animationDelay: `${++i * 90}ms` }}>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-enlace">Lo que dicen tus números</h3>
        <p className="mt-2 text-base leading-relaxed">{r.conclusion}</p>
      </section>

      <section className="resumen-aparece rounded-3xl border border-exito/40 bg-exito/10 p-5" style={{ animationDelay: `${++i * 90}ms` }}>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-exito">Tu meta para este mes</h3>
        <p className="mt-2 text-base font-semibold">{r.meta}</p>
      </section>
    </div>
  )
}

// Ventana a pantalla completa. Escape y el botón la cierran; el foco entra al título al abrir.
export default function ResumenMensual({ resumen, nombre, onCerrar }) {
  const idTitulo = useId()
  const cerrarRef = useRef(onCerrar) // así el efecto de abajo no se repite cuando el padre cambia la función
  useEffect(() => { cerrarRef.current = onCerrar })
  useEffect(() => {
    document.getElementById(idTitulo)?.focus()
    const tecla = (e) => { if (e.key === 'Escape') cerrarRef.current() }
    document.addEventListener('keydown', tecla)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden' // el fondo no se desplaza mientras está abierta
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = overflow }
  }, [idTitulo])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fondo/90 backdrop-blur-sm md:items-center md:p-6" role="dialog" aria-modal="true" aria-labelledby={idTitulo}>
      <div className="max-h-dvh w-full max-w-lg overflow-y-auto bg-fondo px-4 pt-4 md:max-h-[92dvh] md:max-w-3xl md:rounded-3xl md:border md:border-borde md:p-6 md:pb-0">
        <ContenidoResumen resumen={resumen} nombre={nombre} idTitulo={idTitulo} />
        <div className="sticky bottom-0 -mx-4 mt-4 bg-linear-to-t from-fondo via-fondo to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 md:-mx-6 md:px-6">
          <button type="button" className={`${BOTON} w-full`} onClick={onCerrar}>Seguir entrenando</button>
        </div>
      </div>
    </div>
  )
}
