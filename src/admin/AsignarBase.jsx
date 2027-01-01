// =====================================================================
// AsignarBase — pasos para asignar una rutina base: 1) confirmar los datos guardados del atleta,
// 2) ¿va a competir?, 3) revisar y crear. No guarda nada: el asistente crea todo al final.
// =====================================================================
import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { Pasos, BotonesPaso } from './Pasos'
import PlanLargo from './PlanLargo'
import MetodoPlan from './MetodoPlan'
import { metodoDe } from '../lib/metodologias'
import { BOTON, BOTON_SEC, CAMPO, TARJETA, claseToggle } from '../lib/estilos'
import { fechaLocalISO, formatearFechaCorta, inicioSemanaISO, sumarDiasISO } from '../lib/fechas'
import { EQUIPOS, UBICACIONES } from '../lib/equipo'
const CurvasCompetencia = lazy(() => import('./CurvasCompetencia'))

const PASOS = ['Datos del atleta', 'Competencia y metodología', 'Revisar y crear']

function Dato({ titulo, children }) {
  return (
    <div className="border-t border-borde pt-2">
      <p className="text-sm font-semibold">{titulo}</p>
      <div className="text-sm text-suave">{children}</div>
    </div>
  )
}

export default function AsignarBase({
  paso, onPaso, atletaId, datos, rutina, nombreBase, comp, onComp, plan, errorPlan, gobernable, curvas,
  rms, onRm, conRm, avisosPlan, planLargo, onPlanLargo, objetivoPlanLargo, onCrear, puedeCrear, textoCrear,
}) {
  const marcada = (clave, etiqueta) => {
    const r = datos.marcas?.[clave]
    return (
      <div>
        <label htmlFor={`asig-${clave}`} className="text-xs text-suave">{etiqueta}</label>
        <input id={`asig-${clave}`} inputMode="decimal" value={comp[clave]} placeholder="kg" onChange={(e) => onComp({ [clave]: e.target.value })} className={CAMPO} />
        <p className="mt-1 text-xs text-suave">{r ? `Récord: ${r.peso} kg × ${r.reps} (${formatearFechaCorta(fechaLocalISO(new Date(r.fecha)))})${r.reps > 1 ? `, 1RM estimado ${r.kg} kg` : ''}` : 'Sin récord registrado.'}</p>
      </div>
    )
  }
  const lunes = inicioSemanaISO()
  const lesionado = datos.lesiones.length > 0

  return (
    <div className="flex flex-col gap-4">
      <Pasos pasos={PASOS} actual={paso} onCambio={onPaso} />

      {paso === 0 && (
        <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Datos del atleta">
          <h2 className="font-bold">Confirma lo que ya está guardado</h2>
          <Dato titulo="Lesiones activas">
            {datos.lesiones.length ? datos.lesiones.map((l) => l.zona).join(', ') : 'Ninguna registrada.'}
          </Dato>
          <Dato titulo="Equipo">
            {datos.inventario.length === 0 ? 'Sin inventario: se asume que tiene todo.' : UBICACIONES.map((u) => {
              const lista = datos.inventario.filter((x) => x.ubicacion === u.valor)
                .map((x) => `${EQUIPOS.find((e) => e.valor === x.equipo)?.etiqueta ?? x.equipo}${x.peso_max_kg ? ` (${x.peso_max_kg} kg)` : ''}`)
              return lista.length ? <p key={u.valor}>{u.etiqueta}: {lista.join(', ')}</p> : null
            })}
          </Dato>
          <Dato titulo="Ejercicios en lista negra">{datos.listaNegra.length || 'Ninguno.'}</Dato>
          <Dato titulo="Récords de arranque y envión">
            {datos.marcas === null ? 'No se pudieron cargar.' : ['arranque', 'envion'].map((k) => (
              <p key={k}>{k === 'arranque' ? 'Arranque' : 'Envión'}: {datos.marcas[k] ? `${datos.marcas[k].kg} kg (1RM)` : 'sin registro'}</p>
            ))}
          </Dato>
          <Dato titulo={`Días de «${nombreBase}»`}>{rutina.dias.length} por semana</Dato>
          {conRm.length > 0 && (
            <Dato titulo="RM de fuerza (opcional)">
              <div className="mt-1 grid grid-cols-2 gap-2">
                {conRm.map((e) => (
                  <div key={e.id}>
                    <label htmlFor={`rm-${e.id}`} className="text-xs text-suave">{e.nombre}</label>
                    <input id={`rm-${e.id}`} inputMode="decimal" value={rms[e.id] ?? ''} onChange={(ev) => onRm(e.id, ev.target.value)} placeholder="kg" className={CAMPO} />
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs">Solo salen los que tiene esta base. Sin RM, se calcula con lo que registre el atleta.</p>
            </Dato>
          )}
          <p className="text-xs text-suave">Si algo no está al día, corrígelo en <Link to={`/admin/atletas/${atletaId}`} className="font-semibold text-enlace">la ficha del atleta</Link> antes de crear la rutina.</p>
        </section>
      )}

      {paso === 1 && (
        <>
          <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Competencia">
            <h2 className="font-bold">¿Este atleta va a competir?</h2>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="¿Va a competir?">
              <button type="button" aria-pressed={comp.compite === true} onClick={() => onComp({ compite: true })} className={claseToggle(comp.compite === true)}>Sí</button>
              <button type="button" aria-pressed={comp.compite === false} onClick={() => onComp({ compite: false })} className={claseToggle(comp.compite === false)}>No</button>
            </div>
            {comp.compite && !gobernable && <p role="alert" className="text-sm text-alerta">Esta base no tiene halterofilia ni sentadilla o peso muerto con progresión: un plan de competencia no cambiaría nada. Marca «No» o usa otra base.</p>}
            {comp.compite === false && gobernable && (
              <>
                <p className="text-sm text-suave">¿Planificar halterofilia y sentadilla con una metodología?</p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Usar metodología">
                  <button type="button" aria-pressed={comp.usaMetodo} onClick={() => onComp({ usaMetodo: true })} className={claseToggle(comp.usaMetodo)}>Sí</button>
                  <button type="button" aria-pressed={!comp.usaMetodo} onClick={() => onComp({ usaMetodo: false })} className={claseToggle(!comp.usaMetodo)}>No</button>
                </div>
              </>
            )}
            {gobernable && (comp.compite || (comp.compite === false && comp.usaMetodo)) && (
              <>
                <MetodoPlan id="asig" metodo={comp.metodo} onMetodo={(metodo) => onComp({ metodo })} condiciones={comp.condiciones} onCondiciones={(condiciones) => onComp({ condiciones })} />
                <div>
                  <label htmlFor="asig-inicio" className="text-xs text-suave">El plan empieza</label>
                  <select id="asig-inicio" value={comp.semana} onChange={(e) => onComp({ semana: Number(e.target.value) })} className={CAMPO}>
                    <option value={0}>Esta semana (lunes {formatearFechaCorta(lunes)})</option>
                    <option value={1}>La próxima (lunes {formatearFechaCorta(sumarDiasISO(lunes, 7))})</option>
                  </select>
                </div>
                {comp.compite ? (
                  <div>
                    <label htmlFor="asig-fecha" className="text-xs text-suave">Fecha de la competencia</label>
                    <input id="asig-fecha" type="date" value={comp.fecha} min={lunes} onChange={(e) => onComp({ fecha: e.target.value })} className={CAMPO} />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="asig-semanas" className="text-xs text-suave">Duración</label>
                    <select id="asig-semanas" value={comp.semanas} onChange={(e) => onComp({ semanas: Number(e.target.value) })} className={CAMPO}>
                      {Array.from({ length: 14 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n} semanas</option>)}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {marcada('arranque', 'RM de arranque (kg)')}
                  {marcada('envion', 'RM de envión (kg)')}
                </div>
                <p className="text-xs text-suave">Sin marca, cada ejercicio usa su propio RM.</p>
                {errorPlan && <p role="alert" className="text-sm text-alerta">{errorPlan}</p>}
                {avisosPlan.map((a) => <p key={a} role="status" className="text-sm text-alerta">{a}</p>)}
              </>
            )}
          </section>
          {comp.compite === false && !(comp.usaMetodo && gobernable) && <PlanLargo objetivoInicial={objetivoPlanLargo} plan={planLargo} onCambio={onPlanLargo} />}
        </>
      )}

      {paso === 2 && (
        <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Revisar y crear">
          <h2 className="font-bold">Revisar y crear</h2>
          <Dato titulo="Rutina">{nombreBase} · {rutina.dias.length} días. Se crea en borrador.</Dato>
          <Dato titulo="Competencia y duración">
            {comp.compite === null && 'Falta responder si va a competir (paso 2).'}
            {plan && `${metodoDe(plan.metodo).etiqueta}: ${plan.semanas.length} semanas desde el ${formatearFechaCorta(plan.inicio)}${plan.compite ? `, compite el ${formatearFechaCorta(plan.competencia)}` : ''}.`}
            {!plan && (comp.compite || comp.usaMetodo) && comp.compite !== null && 'Falta completar el plan (paso 2).'}
            {!plan && comp.compite === false && !comp.usaMetodo && (planLargo ? `Plan de ${planLargo.semanas.length} semanas.` : 'Sin plan de duración.')}
          </Dato>
          {plan && metodoDe(plan.metodo).avanzado && <p role="alert" className="text-sm text-alerta">Estilo búlgaro: úsalo solo con atletas avanzados.{lesionado ? ' Este atleta tiene lesiones activas.' : ''}</p>}
          {plan && (
            <>
              <Suspense fallback={<p role="status" className="text-sm text-suave">Cargando curvas…</p>}>
                <CurvasCompetencia datos={curvas.datos} categorias={curvas.categorias} />
              </Suspense>
              <p className="text-xs text-suave">Propuesta de partida. Los porcentajes de cada semana se ajustan en el editor, en «Plan de competencia».</p>
            </>
          )}
          <button type="button" onClick={onCrear} disabled={!puedeCrear} className={BOTON}>{textoCrear}</button>
          {comp.compite === null && <button type="button" onClick={() => onPaso(1)} className={BOTON_SEC}>Ir al paso 2</button>}
        </section>
      )}

      <BotonesPaso pasos={PASOS} actual={paso} onCambio={onPaso} />
    </div>
  )
}
