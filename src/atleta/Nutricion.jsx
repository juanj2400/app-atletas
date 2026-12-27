// =====================================================================
// Nutricion — sección principal "Nutrición" del atleta (/atleta/nutricion).
// Es una pestaña de la barra inferior (junto a Entrenar y Mis datos). Muestra, en este orden:
//   1. Sus COMIDAS del día: qué comer en cada una y en qué cantidad (lo arma su entrenador). Puede cambiar
//      un alimento (pasarlo a cocido o reemplazarlo), AGREGAR un alimento extra o QUITAR uno, solo por hoy o de
//      hoy en adelante (migraciones 41 y 60), y ve cuánto le falta (o le sobra) para su objetivo del día.
//   2. Su objetivo diario: calorías, macros y notas del plan nutricional.
//   3. Cómo van sus calorías de los últimos 7 días frente a ese objetivo.
// Como es hija de PantallaAtleta, pasa por el portero del check-in igual que el resto.
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { resumirMediciones } from '../lib/mediciones'
import { textoAdherencia } from '../lib/nutricion'
import { objetivoDeFecha, tablaSemana } from '../lib/planNutricional'
import { menuDelDia, menuMasEstricto } from '../lib/menuDelDia'
import { diferenciaConObjetivo, hayMacros, resumenComidas, totalesAsignados, ultimaActualizacion } from '../lib/comidas'
import { cargarComidas } from '../lib/cargarComidas'
import { cargarConCache } from '../lib/cacheOffline'
import { leerCola, mensajeRechazo, registrar } from '../lib/colaOffline'
import { aplicarReemplazos, filasPermanentes, filaDeAgregar, filaDeQuitar, filaDeReemplazo, filaDeRestaurar, unirReemplazosPendientes } from '../lib/reemplazos'
import { useConexion } from '../lib/useConexion'
import { useCola } from '../lib/useCola'
import { fechaCortaDeTimestamp } from '../lib/records'
import { TARJETA } from '../lib/estilos'
import PlanNutricionalCard from '../components/PlanNutricionalCard'
import ListaComidas from '../components/ListaComidas'
import NotaDatosGuardados from '../components/NotaDatosGuardados'
import CaloriasSemana from '../components/CaloriasSemana'

// Cuánto cubre el menú de hoy de un objetivo. Sin objetivo (vacío o 0) no se dibuja.
function Barra({ nombre, total, meta, unidad }) {
  if (!(Number(meta) > 0)) return null
  const pct = Math.min(Math.round((total / meta) * 100), 100)
  const num = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })
  return (
    <div>
      <div className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">{nombre}</span>
        <span className="text-suave">{num(total)} / {num(meta)} {unidad}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-hundido" role="progressbar" aria-label={nombre} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full rounded-full bg-primario" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export default function Nutricion() {
  const { perfil } = useAuth()
  const { hoy } = useOutletContext() // día local del atleta (lo calcula PantallaAtleta)
  const [plan, setPlan] = useState(null)
  const [mediciones, setMediciones] = useState([])
  const [comidas, setComidas] = useState([])
  const [filasReemplazos, setFilasReemplazos] = useState([]) // reemplazos vigentes: servidor + pendientes + recién hechos
  const [errorReemplazo, setErrorReemplazo] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [guardadoEn, setGuardadoEn] = useState(null) // si se ve una copia guardada (sin conexión)
  const conectado = useConexion() // al volver el internet se recarga con datos frescos
  const { subidos } = useCola(perfil.id) // al terminar de subir elecciones pendientes se recarga (quita la marca «pendiente»)

  useEffect(() => {
    let cancelado = false
    // Con internet se lee de Supabase y se guarda copia (plan, comidas y mediciones); sin él se usa la copia.
    cargarConCache(perfil.id, 'nutricion', async () => {
      const [p, m, c, ce] = await Promise.all([
        supabase.from('nutrition_plans')
          .select('id, calorias_objetivo, proteina_g, carbohidratos_g, grasas_g, objetivo_calorico, vigente_desde, notas, objetivo_fisico, intensidad, tipo_dieta, dias_entrena, dias_trabaja, reduccion_dias_libres_pct')
          .eq('user_id', perfil.id).is('vigente_hasta', null).maybeSingle(),
        supabase.from('metrics')
          .select('id, fecha, peso_corporal_kg, perimetro_cintura_cm, calorias_consumidas, estado_calorico, notas')
          .eq('user_id', perfil.id).order('fecha', { ascending: false }).limit(30),
        cargarComidas(perfil.id),
        // Reemplazos que cubren HOY: los de solo ese día y los de «en adelante» ya iniciados (migración 41).
        // Si falla (p. ej. la tabla aún no existe) NO tumba la pantalla: simplemente no hay reemplazos.
        supabase.from('meal_swaps')
          .select('id, accion, ajuste_id, comida, alimento_original, food_original_id, food_id, alimento, estado, cantidad_g, calorias, proteina_g, carbohidratos_g, grasas_g, fecha_desde, fecha_hasta, creado_en')
          .eq('user_id', perfil.id).lte('fecha_desde', hoy)
          .or(`fecha_hasta.is.null,fecha_hasta.gte.${hoy}`)
          .order('creado_en', { ascending: false }).limit(200),
      ])
      const errorBD = p.error ?? m.error ?? c.errorBD
      if (errorBD) return { error: errorBD }
      return { plan: p.data, mediciones: m.data, comidas: c.comidas, reemplazos: ce.error ? [] : ce.data }
    }).then(async (r) => {
      // Lo cambiado sin internet (cola) se suma a lo del servidor o de la copia guardada.
      const cola = r.error ? [] : await leerCola(perfil.id)
      if (cancelado) return
      if (r.error) {
        setError(r.error.sinCache
          ? 'Sin conexión. Abre Nutrición una vez con internet para poder verla sin señal.'
          : 'No se pudo cargar tu información de nutrición.')
      } else {
        setPlan(r.plan); setMediciones(r.mediciones); setComidas(r.comidas)
        setFilasReemplazos(unirReemplazosPendientes(r.reemplazos ?? [], cola))
        setGuardadoEn(r.desdeCache ? r.guardadoEn : null)
        setError('')
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [perfil.id, conectado, hoy, subidos])

  // Cada cambio del atleta es una fila de `meal_swaps`: se muestra al instante y se guarda (o queda en la cola si no hay señal).
  // Si la base la rechaza o no hay dónde guardarla, se deshace y se avisa.
  async function guardarFila(fila) {
    setErrorReemplazo('')
    setFilasReemplazos((filas) => [...filas, { ...fila, pendiente: true }])
    const r = await registrar({ userId: perfil.id, tipo: 'reemplazo', fecha: hoy, payload: fila })
    if (r.estado === 'subido') {
      setFilasReemplazos((filas) => filas.map((f) => (f.id === fila.id ? { ...f, pendiente: false } : f)))
    } else if (r.estado === 'rechazado' || r.estado === 'sin_almacen') {
      setFilasReemplazos((filas) => filas.filter((f) => f.id !== fila.id)) // no quedó guardado: se deshace
      setErrorReemplazo(r.estado === 'rechazado' ? mensajeRechazo({ tipo: 'reemplazo' }, r.error) : 'No se pudo guardar tu cambio en este dispositivo. Inténtalo de nuevo.')
    } // 'en_cola': sigue marcado como pendiente hasta que suba
  }

  // El atleta cambia un alimento (reemplazo, pasar a cocido o volver al original). `cambio` = { nuevo (fila de foods | null), gramos, alcance }.
  const guardarReemplazo = (comida, alimento, { nuevo, gramos, alcance }) =>
    guardarFila(filaDeReemplazo({ userId: perfil.id, comida, alimento, nuevo, gramos, alcance, hoy }))
  // Agrega un alimento extra a una comida. `cambio` = { nuevo (fila de foods), gramos, alcance }.
  const agregarAlimento = (comida, { nuevo, gramos, alcance }) =>
    guardarFila(filaDeAgregar({ userId: perfil.id, comida, nuevo, gramos, alcance, hoy }))
  // Quita un alimento del menú o un extra suyo. `cambio` = { alcance }.
  const quitarAlimento = (comida, alimento, { alcance }) =>
    guardarFila(filaDeQuitar({ userId: perfil.id, comida, alimento, alcance, hoy }))
  // «Volver a poner» un alimento del menú que había quitado.
  const restaurarAlimento = (comida, quitado) =>
    guardarFila(filaDeRestaurar({ userId: perfil.id, comida, quitado, hoy }))

  // El menú del entrenador ajustado al objetivo de HOY (en un día libre con reducción, menos carbohidratos) y, encima,
  // los reemplazos de HOY ya aplicados (los totales salen de aquí).
  const menuHoy = useMemo(() => menuDelDia(comidas, plan, hoy), [comidas, plan, hoy])
  const comidasHoy = useMemo(() => aplicarReemplazos(menuHoy, filasReemplazos, hoy), [menuHoy, filasReemplazos, hoy])
  // Cómo quedan las comidas mañana (solo lo de «de hoy en adelante») con el menú del día más exigente de la semana:
  // un cambio permanente también debe caber ahí.
  const comidasPerm = useMemo(
    () => aplicarReemplazos(menuMasEstricto(comidas, plan), filasPermanentes(filasReemplazos), hoy),
    [comidas, plan, filasReemplazos, hoy],
  )

  if (cargando) return <p className="text-suave">Cargando...</p>
  if (error) return <p role="alert" className="text-alerta">{error}</p>

  // Estado vacío: el entrenador todavía no definió nada.
  if (!plan && comidas.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Nutrición</h2>
        <NotaDatosGuardados guardadoEn={guardadoEn} />
        <div className={TARJETA}>
          <p className="font-semibold">Aún no hay plan</p>
          <p className="mt-1 text-sm text-suave">
            Tu entrenador todavía no te ha definido un plan nutricional ni tus comidas del día.
          </p>
        </div>
      </div>
    )
  }

  const { promedioKcal7, diasKcal7 } = resumirMediciones(mediciones)
  const adherencia = plan ? textoAdherencia(promedioKcal7, tablaSemana(plan).promedioKcal) : null
  const actualizado = ultimaActualizacion(comidas)
  // Total del día de las comidas (suma de los macros guardados con cada alimento del catálogo)
  const totalComidas = hayMacros(comidasHoy)
    ? totalesAsignados(comidasHoy.flatMap((c) => c.alimentos))
    : null
  const num = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })
  // Objetivo de HOY (según el tipo de día del plan) y lo que falta o sobra con las comidas de hoy.
  const objetivoHoy = plan && Number.isFinite(Number(plan.calorias_objetivo)) ? objetivoDeFecha(plan, hoy) : null
  const falta = diferenciaConObjetivo(totalComidas, objetivoHoy)
  const macrosQueFaltan = falta
    ? [['Proteína', falta.proteina], ['Carbohidratos', falta.carbohidratos], ['Grasas', falta.grasas]].filter(([, g]) => g >= 1)
    : []

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold md:text-2xl">Nutrición</h2>
      <NotaDatosGuardados guardadoEn={guardadoEn} />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start lg:gap-6">
      <section aria-labelledby="titulo-comidas" className={`flex flex-col gap-3 ${plan ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
        <div>
          <h3 id="titulo-comidas" className="text-lg font-bold">Tus comidas del día</h3>
          {comidas.length > 0 && (
            <p className="text-sm text-suave">
              {resumenComidas(comidas)} · actualizado el {fechaCortaDeTimestamp(actualizado)}
            </p>
          )}
        </div>
        {totalComidas && (
          <div className={TARJETA}>
            <p className="text-sm text-suave">Total de tus comidas del día</p>
            <p className="text-2xl font-bold">
              {num(totalComidas.calorias)} <span className="text-base font-normal text-suave">kcal</span>
            </p>
            {objetivoHoy ? (
              <div className="mt-2 flex flex-col gap-2">
                <Barra nombre="Calorías" total={totalComidas.calorias} meta={objetivoHoy.kcal} unidad="kcal" />
                <Barra nombre="Proteína" total={totalComidas.proteina} meta={objetivoHoy.proteina} unidad="g" />
                <Barra nombre="Carbohidratos" total={totalComidas.carbohidratos} meta={objetivoHoy.carbohidratos} unidad="g" />
                <Barra nombre="Grasas" total={totalComidas.grasas} meta={objetivoHoy.grasas} unidad="g" />
              </div>
            ) : (
              <p className="text-sm text-suave">
                Proteína {num(totalComidas.proteina)} g · Carbohidratos {num(totalComidas.carbohidratos)} g · Grasas {num(totalComidas.grasas)} g
              </p>
            )}
            {falta && (
              <div role="status" className="mt-2 rounded-xl bg-hundido p-3 text-sm">
                {Math.abs(falta.calorias) < 5 ? (
                  <p className="font-semibold text-exito">Estás en tu objetivo de hoy ({num(objetivoHoy.kcal)} kcal).</p>
                ) : falta.calorias > 0 ? (
                  <>
                    <p><span className="font-semibold">Te faltan {num(falta.calorias)} kcal</span> para tu objetivo de hoy ({num(objetivoHoy.kcal)} kcal).</p>
                    {macrosQueFaltan.length > 0 && (
                      <p className="text-suave">Te faltan: {macrosQueFaltan.map(([n, g]) => `${n} ${num(g)} g`).join(' · ')}.</p>
                    )}
                    <p className="text-suave">Si quitas o agregas un alimento, los demás de esa comida se ajustan solos para mantener sus calorías. Si comes más, anótalo en el check-in de mañana.</p>
                  </>
                ) : (
                  <p><span className="font-semibold text-alerta">Te pasas {num(-falta.calorias)} kcal</span> de tu objetivo de hoy ({num(objetivoHoy.kcal)} kcal). Baja la cantidad de un alimento o quítalo.</p>
                )}
              </div>
            )}
            {totalComidas.sinMacros > 0 && (
              <p className="text-xs text-suave">No incluye {totalComidas.sinMacros} {totalComidas.sinMacros === 1 ? 'alimento' : 'alimentos'} sin macros calculados.</p>
            )}
          </div>
        )}
        {comidas.length === 0 ? (
          <div className={TARJETA}>
            <p className="text-sm text-suave">Tu entrenador aún no ha armado tus comidas del día.</p>
          </div>
        ) : (
          <ListaComidas comidas={comidasHoy} comidasPerm={comidasPerm} conectado={conectado} onReemplazar={guardarReemplazo}
            onAgregar={agregarAlimento} onQuitar={quitarAlimento} onRestaurar={restaurarAlimento}
            contexto={{ totalDia: totalComidas, objetivo: objetivoHoy }} />
        )}
        {errorReemplazo && <p role="alert" className="text-sm text-alerta">{errorReemplazo}</p>}
      </section>

      {plan && (
        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <PlanNutricionalCard plan={plan} titulo="Tu objetivo diario" hoy={hoy} />

          <div className={TARJETA}>
            <p className="font-semibold">Tus últimos 7 días</p>
            {promedioKcal7 === null ? (
              <p className="mt-1 text-sm text-suave">Aún no hay calorías registradas en los últimos 7 días.</p>
            ) : (
              <>
                <p className="mt-1">
                  Promedio: <span className="font-bold">{promedioKcal7.toLocaleString('es-CO')} kcal</span>
                  {adherencia && <span className="text-suave"> · {adherencia}</span>}
                </p>
                <p className="text-xs text-suave">
                  Basado en {diasKcal7} {diasKcal7 === 1 ? 'día' : 'días'} con registro. Las calorías las carga tu entrenador.
                </p>
              </>
            )}
          </div>
        </div>
      )}
      </div>

      {/* Calorías por día, total y déficit/superávit semanal (con lo que anotó en sus check-ins) */}
      <CaloriasSemana atletaId={perfil.id} conCopia />
    </div>
  )
}
