// =====================================================================
// EditorRutina — aquí el entrenador ARMA la rutina de un atleta.
//   Rutina  ->  Días  ->  Ejercicios (series, reps, descanso)
//
// Patrón de la pantalla: cada acción (agregar, guardar, quitar...) hace UN cambio
// en Supabase y después RECARGA la rutina completa. Es simple y siempre muestra
// lo que de verdad quedó guardado en la base de datos.
// =====================================================================
import { Suspense, lazy, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import SelectorEjercicio from './SelectorEjercicio'
import { adaptarCambio } from '../lib/cambioHalterofilia'
import ConfigurarEjercicioNuevo from './ConfigurarEjercicioNuevo'
import SelectorMotor from './SelectorMotor'
import ConfigFuerza from './ConfigFuerza'
import BasicosRapidos from './BasicosRapidos'
import Plegable from '../components/Plegable'
import VolumenMuscular from './VolumenMuscular'
const PlanSemanas = lazy(() => import('./PlanSemanas'))
const PlanCompetencia = lazy(() => import('./PlanCompetencia'))
import ObjetivosVolumen from './ObjetivosVolumen'
import BloqueCardio from './BloqueCardio'
import SelectorOpcion from '../components/SelectorOpcion'
import { useDatosCardio } from '../lib/cargarDatosCardio'
import { aNumero } from '../lib/numeros'
import { GRUPOS_RANGOS_REPS, claveRango, claveRangoDe, etiquetaRango, rangoDeClave } from '../lib/rangosReps'
import { BLOQUES, bloqueDe, textoBloques } from '../lib/bloques'
import { SECCIONES, seccionDe, seccionDeFila } from '../lib/secciones'
import { motorSugerido } from '../lib/motores/metaMotor'
import { MOTORES, completarPorMotor, motoresDisponibles } from '../lib/motores/valoresPorMotor'
import { configFuerza, seriesMaxEsquema } from '../lib/motores/fuerza'
import { filasFuerzaDeRutina, frecuenciaFuerzaPorFila } from '../lib/motores/frecuenciaFuerza'
import { saltoDeImplemento, textoSaltoSugerido } from '../lib/implementos'
import { REPS_FIJAS_RAPIDAS, leerPorcentajeRm, resumenCargaPorcentaje } from '../lib/porcentajeRm'
import { textoEstadoRutina } from '../lib/opciones'
import ListaOrdenable from './ListaOrdenable'
import { esVariantePausa, filaConPausa } from '../lib/variantes'
import { MAX_LARGO_NOMBRE_OPCION, OPCIONES, conteoOpcion, etiquetaOpcion, filasDeOpcion, textoConteo, usaOpciones } from '../lib/opcionesRutina'
import { SALTOS_PESO, formatearKg } from '../lib/progresion'
import { CAMPO, BOTON, BOTON_SEC, TARJETA, CONTENIDO_ADMIN, CONTENIDO_ADMIN_AMPLIO } from '../lib/estilos'
import { DESCANSOS_RAPIDOS, textoDescanso, textoPrescripcion } from '../lib/rutinas'
import { SISTEMAS_PROGRESION_ISOMETRICO, TIEMPOS_RAPIDOS, textoTiempo, validarTiempo } from '../lib/isometricos'
import { MAX_LARGO_NOMBRE_DIA, NOMBRES_DIA_PREDEFINIDOS, esNombreGenerico, nombreConNumero, nombreParaCopia, sugerirTituloDia } from '../lib/nombresDia'

const porOrden = (a, b) => a.orden - b.orden
const MOTORES_TEXTO = { ...Object.fromEntries(MOTORES.map((m) => [m.valor, m.titulo.toLowerCase()])), carga: 'por peso' }

// ¿Falló una escritura? Hay error, o no se devolvió ninguna fila (RLS bloqueó el cambio en silencio).
const fallo = (res) => res.error || !res.data || res.data.length === 0

// Botón de selección (esquema o salto de peso). aria-pressed avisa a los lectores de pantalla si está marcado.
const claseToggle = (activo) =>
  `min-h-11 rounded-xl border text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`

// ---------------------------------------------------------------------
// Una fila de ejercicio dentro de un día
// ---------------------------------------------------------------------
// `mover` (opcional) trae los botones de subir/bajar: { puedeSubir, puedeBajar, ocupado, subir, bajar }.
// Todas las filas nacen plegadas (también la recién agregada): se abren con «Editar».
// `seleccion` (opcional): modo «Seleccionar varios» del día { activa, marcado, alternar }. Con el modo activo, la casilla
// reemplaza a las flechas ↑/↓ y la tarjeta se resalta si está marcada.
// `ordenable` (opcional): modo «Ordenar arrastrando» del día { refLi, estilo, arrastrando, asa } (ver lib/useOrdenArrastrable.js):
// dibuja el asa para arrastrar en lugar de las flechas. `plegarSenal`: el día lo sube en 1 para plegar la tarjeta.
function FilaEjercicio({ fila, listaNegra, aplicar, hibrido, frecuencia = null, mover = null, seleccion = null, ordenable = null, plegarSenal = 0, planCompetencia = null }) {
  const [f, setF] = useState({
    series: String(fila.series),
    repsMin: String(fila.reps_min ?? ''),
    repsMax: String(fila.reps_max ?? ''),
    bloque: bloqueDe(fila), // 'halterofilia' o 'musculacion' (solo cuenta en rutinas híbridas)
    descanso: String(fila.descanso_seg ?? ''),
    notas: fila.notas ?? '',
    // Isométricos (migración 46): tiempo por serie y peso opcional (el peso de partida va en peso_sugerido_kg).
    tiempo: String(fila.tiempo_seg ?? ''),
    pesoIso: String(fila.peso_sugerido_kg ?? ''),
    // Motor de progresión de este ejercicio
    progresion: fila.progresion_tipo ?? 'ninguna',
    seriesMin: String(fila.escalera?.series_min ?? ''),
    salto: Number(fila.incremento_kg) || 2.5,
    pesoInicial: String(fila.peso_inicial_kg ?? ''),
    // Halterofilia (migración 29): % del RM y RM de referencia del atleta en este ejercicio.
    porcentaje: String(fila.porcentaje_rm ?? ''),
    rmRef: String(fila.rm_referencia_kg ?? ''),
    // Fuerza (migración 62): esquema del ciclo y semana en la que empieza (null en la base = estándar, semana 1).
    fuerzaEsquema: configFuerza(fila).esquema,
    fuerzaSemana: String(configFuerza(fila).semanaInicial),
  })
  const [error, setError] = useState('')
  // «Foto» de lo último guardado (al abrir la pantalla = lo que ya hay en la base de datos).
  // Mientras el formulario sea igual a la foto, el botón queda en «Guardado» y bloqueado.
  const [fotoGuardada, setFotoGuardada] = useState(() => JSON.stringify(f))
  const [guardando, setGuardando] = useState(false)
  const [reemplazando, setReemplazando] = useState(false) // ¿está abierto el selector para reemplazar el ejercicio?
  const [cambiando, setCambiando] = useState(false) // ¿se está reemplazando ahora mismo?
  const [cambiandoVariante, setCambiandoVariante] = useState(false) // ¿se está cambiando entre normal y con pausa?
  // Sube en 1 cada vez que el ejercicio se guarda bien: la tarjeta se pliega sola (ver `cerrarSenal` en Plegable).
  const [cierres, setCierres] = useState(0)
  const hayCambios = JSON.stringify(f) !== fotoGuardada
  const cambiar = (campo, valor) => { setF((a) => ({ ...a, [campo]: valor })); setError('') }

  // Modo del ejercicio según lo que hay en pantalla (cambia al instante al elegir bloque o progresión).
  // Halterofilia = bloque de halterofilia (rutina híbrida) O ejercicio de tipo «halterofilia» (también en rutinas normales).
  // Isométrico (migración 46): se mide en segundos. Solo lleva series, tiempo, peso opcional, descanso y progresión por peso.
  const esIso = fila.exercises?.es_isometrico === true || fila.tiempo_seg != null
  const esHalter = !esIso && ((hibrido && f.bloque === 'halterofilia') || fila.exercises?.tipo_ejercicio === 'halterofilia')
  // Halterofilia: repeticiones FIJAS (mín. = máx.). Si la fila trae un rango antiguo, se avisa y no se pisa.
  const textoRepsFijas = f.repsMin === f.repsMax ? f.repsMin : ''
  const repsFijas = aNumero(textoRepsFijas)
  const hayRangoAntiguo = (f.repsMin !== '' || f.repsMax !== '') && f.repsMin !== f.repsMax
  const fijarReps = (texto) => { setF((a) => ({ ...a, repsMin: texto, repsMax: texto })); setError('') }
  const resumenPorcentaje = esHalter ? resumenCargaPorcentaje(f.porcentaje, f.rmRef) : ''
  const sugerido = esIso ? 'carga' : motorSugerido(fila.exercises?.tipo_ejercicio, esHalter)
  const esFuerza = !esIso && f.progresion === 'fuerza'
  const opcionesMotor = motoresDisponibles({ esIsometrico: esIso, esHalterofilia: esHalter })
  // Lo primero es el motor: al elegirlo se rellena solo lo que está vacío (series, reps, descanso, esquema).
  const elegirMotor = (motor) => {
    setF((a) => ({ ...a, progresion: motor, ...completarPorMotor(motor, a) }))
    setError('')
  }

  const aviso = fila.exercises.restringido
    ? 'Ejercicio restringido'
    : listaNegra.has(fila.exercise_id) ? 'En la lista negra de este atleta' : null

  // Valida y envía. Devuelve true solo si TODO quedó guardado (si no, muestra el error y devuelve undefined).
  async function enviar() {
    if (esIso) return enviarIsometrico()
    const esquemaFuerza = f.progresion === 'fuerza' ? f.fuerzaEsquema : null
    // Fuerza: las series y repeticiones las pone el esquema (series = el máximo del esquema; sin rango de reps).
    const series = esquemaFuerza ? seriesMaxEsquema(esquemaFuerza) : aNumero(f.series)
    const repsMin = esquemaFuerza ? null : aNumero(f.repsMin)
    const repsMax = esquemaFuerza ? null : aNumero(f.repsMax)
    const descanso = aNumero(f.descanso)
    const pesoInicial = aNumero(f.pesoInicial)

    if ([series, repsMin, repsMax, descanso, pesoInicial].some(Number.isNaN)) return setError('Revisa los números.')
    if (series === null || !Number.isInteger(series) || series < 1 || series > 20) {
      return setError('Las series deben ser un número entero entre 1 y 20.')
    }
    for (const reps of [repsMin, repsMax]) {
      if (reps !== null && (!Number.isInteger(reps) || reps < 1 || reps > 100)) {
        return setError('Las repeticiones deben ser enteros entre 1 y 100.')
      }
    }
    if (repsMin !== null && repsMax !== null && repsMax < repsMin) {
      return setError('Las reps máximas no pueden ser menores que las mínimas.')
    }
    if (descanso !== null && (!Number.isInteger(descanso) || descanso < 0 || descanso > 900)) {
      return setError('El descanso debe ser un entero entre 0 y 900 segundos.')
    }
    if (pesoInicial !== null && (pesoInicial < 0 || pesoInicial > 1000)) {
      return setError('El peso inicial debe estar entre 0 y 1.000 kg.')
    }

    // Halterofilia: porcentaje del RM y RM de referencia (fuera de ese bloque no se guardan).
    const trabajo = esHalter ? leerPorcentajeRm(f.porcentaje, f.rmRef) : { porcentaje: null, rm: null }
    if (trabajo.error) return setError(trabajo.error)
    if (f.progresion === 'halterofilia' && trabajo.porcentaje === null) {
      return setError('El motor de halterofilia necesita el % del RM (en un ejercicio de halterofilia).')
    }
    if (f.progresion === 'hipertrofia' && (repsMin === null || repsMax === null || repsMax <= repsMin)) {
      return setError('El motor de hipertrofia necesita reps mínimas y máximas, con el máximo mayor que el mínimo.')
    }
    if (trabajo.porcentaje !== null && !['ninguna', 'halterofilia'].includes(f.progresion)) {
      return setError('El porcentaje del RM no se combina con la progresión automática: elige «Sin progresión automática» o quita el porcentaje.')
    }

    const seriesMin = f.progresion === 'triple' && f.seriesMin.trim() ? Number(f.seriesMin) : null
    if (f.progresion === 'triple' && (repsMin === null || repsMax === null || repsMax <= repsMin)) {
      return setError('Define reps mínimas y máximas, con el máximo mayor que el mínimo.')
    }
    if (seriesMin !== null && !(Number.isInteger(seriesMin) && seriesMin >= 1 && seriesMin < series)) {
      return setError('Las series mínimas deben ser un entero menor que las series (que son el máximo).')
    }

    // 1) Datos básicos del ejercicio. Va primero porque set_progresion revisa las reps ya guardadas.
    const base = await supabase.from('routine_exercises')
      .update({
        series, reps_min: repsMin, reps_max: repsMax, rpe_objetivo: null, pide_rpe: false, // la app ya no usa RPE; la pausa ya no se guarda aquí (migración 56: es un ejercicio aparte)
        bloque: hibrido ? f.bloque : 'musculacion',
        porcentaje_rm: trabajo.porcentaje, ...(esHalter ? { rm_referencia_kg: trabajo.rm } : {}), // en fuerza se conserva el RM puesto al asignar
        descanso_seg: descanso, notas: f.notas.trim() || null,
      })
      .eq('id', fila.id).select('id')
    if (fallo(base)) return setError('No se pudo guardar el ejercicio. Inténtalo de nuevo.')

    // 2) Progresión: la función de la base de datos la valida y la guarda (solo admin).
    const { error: errorProg } = await supabase.rpc('set_progresion', {
      p_routine_exercise_id: fila.id,
      p_tipo: f.progresion,
      p_escalera: seriesMin === null ? null : { series_min: seriesMin },
      p_incremento_kg: f.salto,
      p_peso_inicial_kg: f.progresion === 'ninguna' ? null : pesoInicial,
    })
    if (errorProg) {
      // Los mensajes de la función ya vienen redactados en español (código P0001 o 42501).
      const redactado = errorProg.code === 'P0001' || errorProg.code === '42501'
      return setError(redactado ? errorProg.message : 'No se pudo guardar la progresión. Inténtalo de nuevo.')
    }

    // 3) Fuerza (migración 62): esquema y semana inicial, compartidos por todos los días del ejercicio.
    //    Solo se llama si cambiaron (o si acaba de pasar a fuerza); al dejar fuerza se limpia la configuración.
    if (esquemaFuerza) {
      const antes = configFuerza(fila)
      const cambio = fila.progresion_tipo !== 'fuerza' || antes.esquema !== f.fuerzaEsquema || String(antes.semanaInicial) !== String(f.fuerzaSemana)
      if (cambio) {
        const { error: errorCfg } = await supabase.rpc('set_config_fuerza', {
          p_routine_exercise_id: fila.id, p_esquema: f.fuerzaEsquema, p_semana_inicial: Number(f.fuerzaSemana),
        })
        if (errorCfg) {
          const redactado = errorCfg.code === 'P0001' || errorCfg.code === '42501'
          return setError(redactado ? errorCfg.message : 'Se guardó el ejercicio, pero no el esquema de fuerza. Inténtalo de nuevo.')
        }
      }
    } else if (fila.fuerza_esquema != null || fila.fuerza_semana_inicial != null) {
      await supabase.rpc('set_config_fuerza', { p_routine_exercise_id: fila.id, p_esquema: null, p_semana_inicial: null })
    }

    // Todo salió bien: se reutiliza "aplicar" solo para mostrar el aviso y recargar la rutina.
    return aplicar(Promise.resolve({ data: [{ id: fila.id }], error: null }), 'Ejercicio guardado.')
  }

  // Isométrico: series, tiempo, peso opcional, descanso y progresión por peso (o ninguna). Sin reps, RPE ni % del RM.
  // La base (trigger de la migración 46) también impone estas reglas y limpia lo que no aplica.
  async function enviarIsometrico() {
    const series = aNumero(f.series)
    const descanso = aNumero(f.descanso)
    const peso = aNumero(f.pesoIso)
    if ([series, descanso, peso].some(Number.isNaN)) return setError('Revisa los números.')
    if (series === null || !Number.isInteger(series) || series < 1 || series > 20) {
      return setError('Las series deben ser un número entero entre 1 y 20.')
    }
    const t = validarTiempo(aNumero(f.tiempo))
    if (t.error) return setError(t.error)
    if (peso !== null && (peso < 0 || peso > 1000)) return setError('El peso debe estar entre 0 y 1.000 kg (vacío = peso corporal).')
    if (descanso !== null && (!Number.isInteger(descanso) || descanso < 0 || descanso > 900)) {
      return setError('El descanso debe ser un entero entre 0 y 900 segundos.')
    }
    if (!SISTEMAS_PROGRESION_ISOMETRICO.some((s) => s.valor === f.progresion)) {
      return setError('Un ejercicio isométrico solo admite progresión por peso o ninguna.')
    }

    // 1) Datos básicos (el trigger de la base deja en vacío reps, RPE, % del RM y pausa).
    const base = await supabase.from('routine_exercises')
      .update({
        series, tiempo_seg: t.tiempo, peso_sugerido_kg: peso,
        bloque: hibrido ? f.bloque : 'musculacion',
        descanso_seg: descanso, notas: f.notas.trim() || null,
      })
      .eq('id', fila.id).select('id')
    if (fallo(base)) return setError('No se pudo guardar el ejercicio. Inténtalo de nuevo.')

    // 2) Progresión por peso: el peso de partida ya va en «Peso» (peso_sugerido_kg), por eso no se manda peso inicial.
    const { error: errorProg } = await supabase.rpc('set_progresion', {
      p_routine_exercise_id: fila.id,
      p_tipo: f.progresion,
      p_incremento_kg: f.salto,
      p_peso_inicial_kg: null,
    })
    if (errorProg) {
      const redactado = errorProg.code === 'P0001' || errorProg.code === '42501'
      return setError(redactado ? errorProg.message : 'No se pudo guardar la progresión. Inténtalo de nuevo.')
    }
    return aplicar(Promise.resolve({ data: [{ id: fila.id }], error: null }), 'Ejercicio guardado.')
  }

  // Botón «Guardar»: se bloquea mientras guarda y, al terminar, hasta que haya un cambio nuevo.
  // La foto se toma ANTES de enviar: si el entrenador sigue escribiendo mientras se guarda,
  // ese cambio nuevo vuelve a habilitar el botón.
  async function guardar() {
    if (guardando || !hayCambios) return
    const foto = JSON.stringify(f)
    setGuardando(true)
    let ok = false
    try {
      ok = await enviar()
    } catch {
      setError('No se pudo guardar el ejercicio. Inténtalo de nuevo.')
    } finally {
      setGuardando(false) // pase lo que pase, el botón se libera
    }
    if (ok) {
      setFotoGuardada(foto)
      setCierres((c) => c + 1) // si falló, queda abierto para reintentar sin perder lo escrito
    }
  }

  function quitar() {
    if (!window.confirm(`¿Quitar ${fila.exercises.nombre} de este día?`)) return
    aplicar(supabase.from('routine_exercises').delete().eq('id', fila.id).select('id'), 'Ejercicio quitado.')
  }

  // Reemplazar: cambia el ejercicio de ESTA fila sin borrarla (migración 38). La función de la base de datos
  // conserva el orden, el bloque, las series, reps, descanso, notas y la progresión, y reinicia lo que era
  // propio del ejercicio anterior (peso inicial, RM de referencia y, fuera de halterofilia, el % del RM).
  async function reemplazar(nuevo) {
    if (cambiando) return
    const adaptado = adaptarCambio(fila, fila.exercises, nuevo, { metodo: planCompetencia?.metodo, marcas: planCompetencia?.marcas })
    const detalle = adaptado
      ? `Se conservan el orden, el bloque y las notas. La prescripción se adapta al ejercicio nuevo: ${adaptado.series}×${adaptado.reps_min} al ${adaptado.porcentaje_rm} % del RM`
        + `${adaptado.escalera ? ' (y el plan por semanas)' : ''}. Se reinicia el peso inicial.`
      : 'Se conservan el orden, el bloque, las series, las repeticiones, el descanso y las notas. '
        + 'Se reinician el peso inicial, el RM de referencia y el % del RM (salvo en halterofilia), porque eran del ejercicio anterior.'
    if (!window.confirm(`¿Reemplazar «${fila.exercises.nombre}» por «${nuevo.nombre}»?\n\n${detalle}`)) return
    setCambiando(true)
    const { error: errorBD } = await supabase.rpc('reemplazar_ejercicio_rutina', {
      p_routine_exercise_id: fila.id,
      p_exercise_id: nuevo.id,
    })
    // La función conserva la prescripción anterior: en halterofilia se ajusta enseguida al ejercicio nuevo.
    let sinAdaptar = false
    if (!errorBD && adaptado) {
      sinAdaptar = fallo(await supabase.from('routine_exercises').update(adaptado).eq('id', fila.id).select('id'))
    }
    setCambiando(false)
    if (errorBD) {
      // Los mensajes de la función ya vienen redactados en español (código P0001 o 42501).
      const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
      return setError(redactado ? errorBD.message : 'No se pudo reemplazar el ejercicio. Inténtalo de nuevo.')
    }
    setReemplazando(false)
    // Se reutiliza "aplicar" solo para mostrar el aviso y recargar la rutina (la fila se vuelve a montar con el ejercicio nuevo).
    aplicar(
      Promise.resolve({ data: [{ id: fila.id }], error: null }),
      sinAdaptar
        ? `Ejercicio reemplazado por ${nuevo.nombre}, pero NO se pudo adaptar la carga: corrige series, repeticiones y % antes de que el atleta entrene.`
        : `Ejercicio reemplazado por ${nuevo.nombre}. Revisa su peso inicial y su RM si los usabas.`,
    )
  }

  // Devuelve a la versión normal una fila con la antigua pausa (RPC `cambiar_variante_pausa`, migración 56).
  async function quitarPausa() {
    if (cambiandoVariante) return
    const detalle = esVariantePausa(fila.exercises)
      ? 'Vuelve al ejercicio normal. Se reinician el peso inicial, el RM de referencia y el % del RM.'
      : 'Solo se apaga la marca de pausa. Las series ya hechas no cambian.'
    if (!window.confirm(`¿Quitar la pausa de «${fila.exercises.nombre}»?\n\n${detalle}`)) return
    setCambiandoVariante(true)
    const { error: errorBD } = await supabase.rpc('cambiar_variante_pausa', { p_routine_exercise_id: fila.id, p_con_pausa: false })
    setCambiandoVariante(false)
    if (errorBD) {
      // Los mensajes de la función ya vienen redactados en español (código P0001 o 42501).
      const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
      return setError(redactado ? errorBD.message : 'No se pudo quitar la pausa. Inténtalo de nuevo.')
    }
    // Se reutiliza "aplicar" solo para mostrar el aviso y recargar la rutina.
    aplicar(Promise.resolve({ data: [{ id: fila.id }], error: null }), 'Pausa quitada.')
  }

  const conPausa = filaConPausa(fila)
  const bloqueaVariante = hayCambios || guardando || cambiando || reemplazando || cambiandoVariante

  const mini = 'text-xs text-suave'
  return (
    <li ref={ordenable?.refLi} style={ordenable?.estilo}
      className={`relative rounded-xl border ${seleccion?.activa && seleccion.marcado ? 'border-primario' : 'border-borde'} bg-hundido p-3 ${ordenable?.arrastrando ? 'z-20 shadow-lg ring-2 ring-primario' : ''}`}>
      {/* Compacto por defecto: nombre + resumen de lo guardado. Al abrir se edita todo. */}
      <Plegable
        titulo={fila.exercises.nombre}
        cerrarSenal={cierres + plegarSenal}
        resumen={[
          fila.exercises.grupo_muscular || 'Sin grupo',
          hibrido && (bloqueDe(fila) === 'halterofilia' ? 'Halterofilia' : 'Musculación'),
          textoPrescripcion(fila, null, { resumen: true }),
        ].filter(Boolean).join(' · ')}
        aviso={[aviso && `Atención: ${aviso}`, hayCambios && 'Cambios sin guardar'].filter(Boolean).join(' · ') || null}
        acciones={seleccion?.activa ? (
          <button type="button" role="checkbox" aria-checked={seleccion.marcado} aria-label={`Seleccionar ${fila.exercises.nombre}`}
            onClick={seleccion.alternar} className={`${claseToggle(seleccion.marcado)} min-w-11 px-0`}>
            {seleccion.marcado ? '✓' : ''}
          </button>
        ) : ordenable ? (
          <button type="button" {...ordenable.asa} aria-label={`Arrastrar ${fila.exercises.nombre} para cambiar su orden. Con el teclado, usa las flechas arriba y abajo.`}
            className={`${BOTON_SEC} min-w-11 px-0 ${ordenable.arrastrando ? 'cursor-grabbing' : 'cursor-grab'}`}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="mx-auto"><path d="M4 8h16M4 12h16M4 16h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" /></svg>
          </button>
        ) : mover && (
          <div className="flex shrink-0 gap-1">
            <button type="button" aria-label={`Subir ${fila.exercises.nombre}`} disabled={!mover.puedeSubir || mover.ocupado} onClick={mover.subir} className={`${BOTON_SEC} min-w-11 px-0`}>↑</button>
            <button type="button" aria-label={`Bajar ${fila.exercises.nombre}`} disabled={!mover.puedeBajar || mover.ocupado} onClick={mover.bajar} className={`${BOTON_SEC} min-w-11 px-0`}>↓</button>
          </div>
        )}
      >

      {/* Rutina híbrida: en qué bloque de la sesión va este ejercicio */}
      {hibrido && (
        <div className="mt-2">
          <p className="text-xs text-suave">Bloque de la sesión</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {BLOQUES.map((b) => (
              <button key={b.valor} type="button" aria-pressed={f.bloque === b.valor} onClick={() => cambiar('bloque', b.valor)} className={claseToggle(f.bloque === b.valor)}>
                {b.titulo}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-suave">Pulsa Guardar para aplicar el cambio de bloque.</p>
        </div>
      )}

      {/* Lo primero es el sistema de progresión: según el motor elegido se muestran (y se rellenan) los demás campos. */}
      <div className="mt-3">
        <SelectorMotor opciones={opcionesMotor} valor={f.progresion} onCambio={elegirMotor} sugerido={sugerido} />
      </div>

      {esIso ? (
        /* Isométrico: series, tiempo por serie y peso opcional. Sin repeticiones ni pausa. */
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-primario p-3">
          <p className="text-sm font-semibold">Ejercicio isométrico (se mide en segundos)</p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={mini} htmlFor={`s-${fila.id}`}>Series</label>
              <input id={`s-${fila.id}`} inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label className={mini} htmlFor={`t-${fila.id}`}>Tiempo por serie (s)</label>
              <input id={`t-${fila.id}`} inputMode="numeric" value={f.tiempo} onChange={(e) => cambiar('tiempo', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label className={mini} htmlFor={`pe-${fila.id}`}>Peso (kg, opcional)</label>
              <input id={`pe-${fila.id}`} inputMode="decimal" value={f.pesoIso} onChange={(e) => cambiar('pesoIso', e.target.value)} className={CAMPO} />
            </div>
          </div>
          <div role="group" aria-label="Tiempos rápidos" className="grid grid-cols-4 gap-2">
            {TIEMPOS_RAPIDOS.map((seg) => (
              <button key={seg} type="button" aria-pressed={aNumero(f.tiempo) === seg} onClick={() => cambiar('tiempo', String(seg))} className={claseToggle(aNumero(f.tiempo) === seg)}>
                {textoTiempo(seg)}
              </button>
            ))}
          </div>
          <p className="text-xs text-suave">
            Solo series y tiempo, sin repeticiones. Deja el peso vacío si se hace con peso corporal; el atleta puede anotar otro peso en cada serie.
          </p>
        </div>
      ) : esHalter ? (
        /* Halterofilia: repeticiones fijas por serie, series/rondas y porcentaje del RM, sin rangos de musculación. */
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-primario p-3">
          <p className="text-sm font-semibold">Trabajo de halterofilia</p>

          <div role="group" aria-label="Repeticiones fijas por serie">
            <p className={mini}>Repeticiones por serie (fijas)</p>
            <div className="mt-1 grid grid-cols-6 gap-2">
              {REPS_FIJAS_RAPIDAS.map((n) => (
                <button key={n} type="button" aria-pressed={repsFijas === n} onClick={() => fijarReps(String(n))} className={claseToggle(repsFijas === n)}>
                  {n}
                </button>
              ))}
            </div>
            <label className={`${mini} mt-2 block`} htmlFor={`rf-${fila.id}`}>Otra cantidad de repeticiones</label>
            <input id={`rf-${fila.id}`} inputMode="numeric" value={textoRepsFijas} onChange={(e) => fijarReps(e.target.value)} className={CAMPO} />
            {hayRangoAntiguo && (
              <p role="status" className="mt-1 text-xs text-alerta">
                Este ejercicio tiene un rango guardado ({f.repsMin || '—'}–{f.repsMax || '—'}). Elige las repeticiones fijas para reemplazarlo.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mini} htmlFor={`s-${fila.id}`}>Series / rondas</label>
              <input id={`s-${fila.id}`} inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label className={mini} htmlFor={`pr-${fila.id}`}>% del RM (opcional)</label>
              <input id={`pr-${fila.id}`} inputMode="decimal" placeholder="Ej: 75" value={f.porcentaje} onChange={(e) => cambiar('porcentaje', e.target.value)} className={CAMPO} />
            </div>
          </div>
          <div>
            <label className={mini} htmlFor={`rm-${fila.id}`}>RM de este atleta en el ejercicio (kg, opcional)</label>
            <input id={`rm-${fila.id}`} inputMode="decimal" value={f.rmRef} onChange={(e) => cambiar('rmRef', e.target.value)} className={CAMPO} />
          </div>
          <p className="text-xs text-suave">
            {resumenPorcentaje || 'Ej: 5 series × 2 reps al 75 %. Con el RM escrito, el atleta ve también los kilos. El RM es propio de cada atleta y no se copia con la rutina.'}
          </p>
        </div>
      ) : esFuerza ? (
        <div className="mt-3">
          <ConfigFuerza
            esquema={f.fuerzaEsquema} semana={f.fuerzaSemana} frecuencia={frecuencia}
            onEsquema={(v) => cambiar('fuerzaEsquema', v)} onSemana={(v) => cambiar('fuerzaSemana', v)}
          />
          <p className="mt-1 text-xs text-suave">Pulsa Guardar para aplicar el esquema. Si cambia, el ciclo cuenta desde hoy y se aplica a todos los días de este ejercicio.</p>
        </div>
      ) : (
        <div className="mt-3">
          <label className={mini} htmlFor={`rr-${fila.id}`}>Rango de repeticiones de referencia</label>
          <select
            id={`rr-${fila.id}`}
            value={claveRangoDe(aNumero(f.repsMin), aNumero(f.repsMax))}
            onChange={(e) => {
              const r = rangoDeClave(e.target.value)
              if (r) { cambiar('repsMin', String(r.min)); cambiar('repsMax', String(r.max)) }
            }}
            className={CAMPO}
          >
            <option value="">Personalizado (escribe abajo)</option>
            {GRUPOS_RANGOS_REPS.map((g) => (
              <optgroup key={g.grupo} label={g.grupo}>
                {g.rangos.map((r) => <option key={claveRango(r.min, r.max)} value={claveRango(r.min, r.max)}>{etiquetaRango(r)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        {!esIso && !esHalter && !esFuerza && (
          <div>
            <label className={mini} htmlFor={`s-${fila.id}`}>Series</label>
            <input id={`s-${fila.id}`} inputMode="numeric" value={f.series} onChange={(e) => cambiar('series', e.target.value)} className={CAMPO} />
          </div>
        )}
        {!esIso && !esHalter && !esFuerza && (
          <>
            <div>
              <label className={mini} htmlFor={`rmin-${fila.id}`}>Reps mín.</label>
              <input id={`rmin-${fila.id}`} inputMode="numeric" value={f.repsMin} onChange={(e) => cambiar('repsMin', e.target.value)} className={CAMPO} />
            </div>
            <div>
              <label className={mini} htmlFor={`rmax-${fila.id}`}>Reps máx.</label>
              <input id={`rmax-${fila.id}`} inputMode="numeric" value={f.repsMax} onChange={(e) => cambiar('repsMax', e.target.value)} className={CAMPO} />
            </div>
          </>
        )}
        <div className="col-span-3">
          <label className={mini} htmlFor={`d-${fila.id}`}>Descanso (segundos)</label>
          {/* Opciones rápidas: rellenan el campo de abajo, que sigue editable para otros valores (0–900 s). */}
          <div role="group" aria-label="Descansos rápidos" className="mb-2 grid grid-cols-4 gap-2">
            {DESCANSOS_RAPIDOS.map((seg) => {
              const elegido = aNumero(f.descanso) === seg
              return (
                <button
                  key={seg}
                  type="button"
                  aria-pressed={elegido}
                  onClick={() => cambiar('descanso', String(seg))}
                  className={`min-h-11 rounded-xl border px-1 text-sm font-semibold ${
                    elegido ? 'border-primario bg-primario text-sobre-primario' : 'border-borde text-suave'
                  }`}
                >
                  {textoDescanso(seg)}
                </button>
              )
            })}
          </div>
          <input id={`d-${fila.id}`} inputMode="numeric" value={f.descanso} onChange={(e) => cambiar('descanso', e.target.value)} className={CAMPO} />
        </div>
      </div>
      {!esIso && !esHalter && !esFuerza && (
        <p className="mt-1 text-xs text-suave">
          Si las repeticiones son fijas, repite el mismo número en mín. y máx.
        </p>
      )}

      {/* La variante «con pausa» ya no se ofrece. Las filas que aún la tengan se pueden devolver a la normal. */}
      {!esIso && conPausa && (
        <div className="mt-3">
          <p className="text-xs text-suave">Este ejercicio usa la pausa en el máximo estiramiento, una opción que ya no se ofrece.</p>
          <button type="button" disabled={bloqueaVariante} onClick={quitarPausa} className={`${BOTON_SEC} mt-1`}>
            {cambiandoVariante ? 'Quitando pausa...' : 'Quitar pausa'}
          </button>
        </div>
      )}

      {/* Ajustes del motor elegido arriba: peso de partida y salto de carga. */}
      {f.progresion !== 'ninguna' && (
      <div className="mt-3 flex flex-col gap-2 rounded-xl border border-borde p-3">
        {f.progresion === 'hipertrofia' && (
          <p className="text-xs text-suave">Sube peso al llegar al máximo del rango en todas las series; baja un 10 % tras 2 sesiones bajo el mínimo o 3 sin avanzar.</p>
        )}
        {f.progresion === 'triple' && (
          <div>
            <label className={mini} htmlFor={`smin-${fila.id}`}>Series mínimas (las «Series» de arriba son el máximo)</label>
            <input id={`smin-${fila.id}`} inputMode="numeric" value={f.seriesMin} onChange={(e) => cambiar('seriesMin', e.target.value)} className={CAMPO} />
            <p className="mt-1 text-xs text-suave">Vacío = máximo menos 2. Con 2 sesiones bajo la meta, baja un escalón.</p>
          </div>
        )}
        {f.progresion === 'halterofilia' && (
          <p className="text-xs text-suave">Usa el % del RM de arriba. El atleta anota los fallos; con 3 o más, la siguiente carga baja un 5 %.</p>
        )}
        {esIso && f.progresion === 'carga' && (
          <p className="text-xs text-suave">
            Series y tiempo se mantienen fijos. Cuando el atleta completa el tiempo en todas las series, la meta del día sube el peso;
            si no, repite el mismo peso. Parte del peso que escribiste arriba (vacío = peso corporal).
          </p>
        )}

        {(f.progresion === 'hipertrofia' || f.progresion === 'triple' || esFuerza) && !esIso && (
          <div>
            <label className={mini} htmlFor={`pi-${fila.id}`}>Peso inicial de este atleta (kg, opcional)</label>
            <input id={`pi-${fila.id}`} inputMode="decimal" value={f.pesoInicial} onChange={(e) => cambiar('pesoInicial', e.target.value)} className={CAMPO} />
            <p className="mt-1 text-xs text-suave">
              {esFuerza ? 'Solo se usa hasta que el atleta tenga un récord: de ahí en adelante el peso sale del Training Max. ' : 'Se usa solo la primera vez. '}
              No se copia al copiar la rutina a otro atleta.
            </p>
          </div>
        )}

        <div>
          <p className={mini}>{esIso ? 'Al completar el tiempo en todas las series, subir:' : 'Incremento de carga:'}</p>
          {textoSaltoSugerido(fila.exercises?.implemento) && (
            <p className="text-xs text-suave">{textoSaltoSugerido(fila.exercises.implemento)}. Puedes elegir otro.</p>
          )}
          <div className="mt-1 grid grid-cols-2 gap-2">
            {SALTOS_PESO.map((kg) => (
              <button key={kg} type="button" aria-pressed={f.salto === kg} onClick={() => cambiar('salto', kg)} className={claseToggle(f.salto === kg)}>
                {formatearKg(kg)} kg
              </button>
            ))}
          </div>
        </div>
      </div>
      )}

      <label className={`${mini} mt-2 block`} htmlFor={`n-${fila.id}`}>Notas</label>
      <input id={`n-${fila.id}`} value={f.notas} onChange={(e) => cambiar('notas', e.target.value)} className={CAMPO} />

      {error && <p role="alert" className="mt-2 text-sm text-alerta">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={guardar} disabled={!hayCambios || guardando} className={BOTON}>
          {guardando ? 'Guardando...' : hayCambios ? 'Guardar' : 'Guardado'}
        </button>
        <button type="button" onClick={() => { setReemplazando(true); setError('') }} disabled={hayCambios || guardando || cambiando || reemplazando} className={BOTON_SEC}>
          {cambiando ? 'Reemplazando...' : 'Reemplazar'}
        </button>
        <button type="button" onClick={quitar} className={`${BOTON_SEC} text-alerta`}>Quitar</button>
      </div>
      {hayCambios && <p className="mt-1 text-xs text-suave">Guarda los cambios de este ejercicio antes de reemplazarlo o cambiar su variante.</p>}
      {reemplazando && (
        <div className="mt-3">
          <SelectorEjercicio
            titulo={`Reemplazar ${fila.exercises.nombre}`}
            textoBoton="Usar este"
            pregunta="¿Usarlo de todos modos?"
            grupoInicial={fila.exercises.grupo_muscular || ''}
            excluirId={fila.exercise_id}
            seccion={seccionDe(fila.exercises)}
            esIsometrico={esIso}
            listaNegra={listaNegra}
            onElegir={reemplazar}
            onCerrar={() => setReemplazando(false)}
          />
        </div>
      )}
      </Plegable>
    </li>
  )
}

// ---------------------------------------------------------------------
// Un día de la rutina con sus ejercicios
// ---------------------------------------------------------------------
// Desplegable de nombres preestablecidos: al elegir uno, `alElegir` recibe el texto (sin "Día N").
function SelectorNombreDia({ id, alElegir }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-suave">Nombre predefinido (opcional)</label>
      {/* value fijo en "": después de elegir, el desplegable vuelve a «Elige...» y el campo de abajo queda editable */}
      <select id={id} value="" onChange={(e) => { if (e.target.value) alElegir(e.target.value) }} className={CAMPO}>
        <option value="">Elige un nombre...</option>
        {NOMBRES_DIA_PREDEFINIDOS.map((g) => (
          <optgroup key={g.grupo} label={g.grupo}>
            {g.nombres.map((n) => <option key={n} value={n}>{n}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

// "Día 5 · algo" o "Día 5" -> 5 (para conservar el número que el entrenador ya tenía)
const numeroDeNombre = (nombre) => {
  const m = /^\s*d[ií]a\s*(\d+)/i.exec(nombre ?? '')
  return m ? Number(m[1]) : null
}

// ---------------------------------------------------------------------
// Un día de la rutina con sus ejercicios (compacto por defecto)
// ---------------------------------------------------------------------
// `mover` (opcional): botones ↑/↓ del día { puedeSubir, puedeBajar, ocupado, subir, bajar }.
// `alDuplicar`: pide al editor crear una copia de este día al final de la rutina (devuelve una promesa).
function DiaRutina({ dia, numero, objetivo, listaNegra, aplicar, hibrido, rutina, mover = null, alDuplicar, datosCardio, cargandoDatosCardio }) {
  const [nombre, setNombre] = useState(dia.nombre)
  const [notas, setNotas] = useState(dia.notas ?? '')
  // Bloque en el que se está eligiendo un ejercicio nuevo ('musculacion' o 'halterofilia'); null = cerrado
  const [eligiendo, setEligiendo] = useState(null)
  // Ejercicio elegido que aún no se agrega: antes se pregunta su motor de progresión (ConfigurarEjercicioNuevo).
  const [pendiente, setPendiente] = useState(null) // { ejercicio, bloque } | null
  const [agregando, setAgregando] = useState(false)
  const [errorAlta, setErrorAlta] = useState('')

  // Opciones A/B (migración 43): con opciones activas, el día se edita de una opción a la vez (pestañas A/B).
  // Sin opciones todo es la opción A y el día se ve como siempre. `opcion` es la que se muestra y se edita.
  const conOpciones = usaOpciones(rutina)
  const [opcionActiva, setOpcionActiva] = useState('A')
  const opcion = conOpciones ? opcionActiva : 'A'
  const ejerciciosOpcion = filasDeOpcion(dia.routine_exercises, opcion)
  const cardioOpcion = filasDeOpcion(dia.routine_cardio, opcion)
  const [copiando, setCopiando] = useState(false)

  // Modo «Seleccionar varios»: se marcan ejercicios del día (de la opción que se ve) y se quitan todos juntos.
  const [modoSeleccion, setModoSeleccion] = useState(false)
  const [marcados, setMarcados] = useState(() => new Set())
  const [quitandoVarios, setQuitandoVarios] = useState(false)
  // Mover o copiar lo marcado a otro día de la misma rutina (RPC `mover_ejercicios_a_dia`, migración 59).
  const [accionDestino, setAccionDestino] = useState(null) // null | 'mover' | 'copiar'
  const [diaDestino, setDiaDestino] = useState('')
  const [enviandoADia, setEnviandoADia] = useState(false)
  const [errorLote, setErrorLote] = useState('')
  const otrosDias = (rutina.routine_days ?? []).filter((d) => d.id !== dia.id)
  // Modo «Ordenar arrastrando» (RPC `reordenar_ejercicios_dia`, migración 59). Los dos modos no se mezclan.
  const [modoOrden, setModoOrden] = useState(false)
  const [errorOrden, setErrorOrden] = useState('')
  const [plegarSenal, setPlegarSenal] = useState(0)

  // El orden crece sobre TODAS las filas del día (A y B): nunca se repite al agregar en una u otra opción.
  const siguienteOrden = dia.routine_exercises.reduce((max, e) => Math.max(max, e.orden), 0) + 1
  // Fuerza en varios días (migración 62): papel de cada fila (pesado, medio, ligero) según los días de la rutina donde está el ejercicio.
  const filasFuerza = filasFuerzaDeRutina(rutina)
  const frecuencias = frecuenciaFuerzaPorFila(filasFuerza)

  // Título sugerido según los ejercicios de la opción A del día (halterofilia / fuerza / hipertrofia).
  const textoSugerido = sugerirTituloDia(filasDeOpcion(dia.routine_exercises, 'A'), { hibrido })
  const respaldo = sugerirTituloDia([], { objetivo }) // sin ejercicios: el objetivo de la rutina (solo como botón)
  const conNumero = (texto, actual = nombre) => nombreConNumero(numeroDeNombre(actual) ?? numero, texto)

  // Modo automático: el nombre sigue a la sugerencia mientras sea genérico ("Día 2") o ya sea la
  // sugerencia. En cuanto el entrenador escribe o elige un nombre predefinido, se apaga y no se toca más.
  // Nada se guarda hasta pulsar «Guardar día».
  const [automatico, setAutomatico] = useState(
    () => esNombreGenerico(dia.nombre) || (Boolean(textoSugerido) && dia.nombre === conNumero(textoSugerido, dia.nombre)),
  )
  useEffect(() => {
    if (!automatico || !textoSugerido) return
    setNombre((actual) => nombreConNumero(numeroDeNombre(actual) ?? numero, textoSugerido))
  }, [automatico, textoSugerido, numero])
  const escribirNombre = (valor) => { setNombre(valor); setAutomatico(false) }

  // «Guardar día» queda bloqueado mientras no haya cambios: al guardar, la rutina se recarga y `dia`
  // trae lo nuevo, así que `sinGuardar` vuelve a false solo; vuelve a true en cuanto se edita algo.
  const sinGuardar = nombre.trim() !== dia.nombre || (notas.trim() || null) !== (dia.notas ?? null)
  const propuesta = textoSugerido ? conNumero(textoSugerido) : (respaldo ? conNumero(respaldo) : '')
  const [guardandoDia, setGuardandoDia] = useState(false)
  const [moviendo, setMoviendo] = useState(false)
  const [duplicando, setDuplicando] = useState(false)
  // Sube en 1 cada vez que el día se guarda bien: el cuadro del día se pliega (ver `cerrarSenal` en Plegable).
  const [cierres, setCierres] = useState(0)

  async function guardarDia() {
    if (!nombre.trim() || !sinGuardar || guardandoDia) return
    setGuardandoDia(true)
    let ok = false
    try {
      ok = await aplicar(
        supabase.from('routine_days').update({ nombre: nombre.trim(), notas: notas.trim() || null }).eq('id', dia.id).select('id'),
        'Día guardado.'
      )
    } finally {
      setGuardandoDia(false) // pase lo que pase, el botón se libera
    }
    if (ok) setCierres((c) => c + 1) // si falló, queda abierto para reintentar sin perder lo escrito
  }

  // Sube o baja un ejercicio intercambiando su `orden` con el vecino de la lista que se ve en pantalla
  // (en rutina híbrida, el vecino del mismo bloque). Son dos cambios seguidos, no uno solo atómico.
  async function moverEjercicio(lista, indice, delta) {
    const a = lista[indice]
    const b = lista[indice + delta]
    if (!a || !b || moviendo) return
    setMoviendo(true)
    const resultados = await Promise.all([
      supabase.from('routine_exercises').update({ orden: b.orden }).eq('id', a.id).select('id'),
      supabase.from('routine_exercises').update({ orden: a.orden }).eq('id', b.id).select('id'),
    ])
    const bien = resultados.every((r) => !fallo(r))
    // Siempre se recarga la rutina (así se ve lo que de verdad quedó guardado) y, si algo falló, se avisa
    // DESPUÉS de recargar (recargar limpia el aviso anterior). Sin mensaje de éxito: el cambio ya se ve en la lista.
    await aplicar(Promise.resolve({ data: [{ id: a.id }], error: null }), null)
    if (!bien) await aplicar(Promise.resolve({ data: null, error: true }), null)
    setMoviendo(false)
  }

  // Guarda el orden nuevo de una lista de ejercicios (la de la opción/bloque que se ve): UNA sola operación atómica en la
  // base de datos. Los ejercicios de la otra opción A/B o del otro bloque conservan su sitio. Devuelve true/false para que
  // la lista vuelva al orden anterior si falló.
  async function guardarOrden(ids) {
    setErrorOrden('')
    const { error: errorBD } = await supabase.rpc('reordenar_ejercicios_dia', { p_day_id: dia.id, p_ids: ids })
    if (errorBD) {
      const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
      setErrorOrden(redactado ? errorBD.message : 'No se pudo guardar el nuevo orden. Inténtalo de nuevo.')
      return false
    }
    // Se reutiliza "aplicar" solo para recargar la rutina (sin aviso: el cambio ya se ve en la lista).
    aplicar(Promise.resolve({ data: [{ id: ids[0] }], error: null }), null)
    return true
  }

  // Mueve o copia los marcados al día elegido (misma rutina). Llegan al final de ese día, con su opción, bloque y prescripción.
  async function enviarADia() {
    if (!accionDestino || !diaDestino || marcadosAqui.length === 0 || enviandoADia) return
    const copiar = accionDestino === 'copiar'
    const ids = marcadosAqui.map((e) => e.id)
    const nombreDestino = otrosDias.find((d) => d.id === diaDestino)?.nombre ?? 'el otro día'
    setEnviandoADia(true)
    setErrorLote('')
    let ok = false
    try {
      const { data, error: errorBD } = await supabase.rpc('mover_ejercicios_a_dia', { p_ids: ids, p_day_destino: diaDestino, p_copiar: copiar })
      if (errorBD) {
        const redactado = errorBD.code === 'P0001' || errorBD.code === '42501'
        setErrorLote(redactado ? errorBD.message : `No se pudo ${copiar ? 'copiar' : 'mover'} los ejercicios. Inténtalo de nuevo.`)
      } else {
        const n = data ?? ids.length
        const verbo = copiar ? (n === 1 ? 'copiado' : 'copiados') : (n === 1 ? 'movido' : 'movidos')
        // Se reutiliza "aplicar" solo para mostrar el aviso y recargar la rutina.
        ok = await aplicar(Promise.resolve({ data: [{ id: ids[0] }], error: null }),
          `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'} ${verbo} a «${nombreDestino}». Quedaron al final de ese día.`)
      }
    } finally {
      setEnviandoADia(false)
    }
    if (ok) salirSeleccion()
  }

  // Duplica lo que está GUARDADO del día (no los cambios sin guardar), por eso se bloquea mientras haya cambios.
  async function duplicarDia() {
    if (sinGuardar || duplicando) return
    setDuplicando(true)
    await alDuplicar()
    setDuplicando(false)
  }

  function quitarDia() {
    if (!window.confirm(`¿Eliminar "${dia.nombre}" y todos sus ejercicios?`)) return
    aplicar(supabase.from('routine_days').delete().eq('id', dia.id).select('id'), 'Día eliminado.')
  }

  // Agrega el ejercicio ya configurado (el motor se eligió primero). Pasos: 1) crear la fila con lo que el motor necesita,
  // 2) guardar la progresión con la RPC `set_progresion`, 3) en fuerza, el esquema con `set_config_fuerza`.
  // Si falla un paso posterior, la fila ya existe: se recarga la rutina y se avisa para terminar de ajustarla en su tarjeta.
  async function agregarEjercicio(ejercicio, bloque, config) {
    if (agregando) return
    setAgregando(true)
    setErrorAlta('')
    try {
      const nueva = {
        day_id: dia.id, exercise_id: ejercicio.id, orden: siguienteOrden, series: config.series, bloque, opcion, pide_rpe: false,
        descanso_seg: config.descanso,
        // Salto de carga sugerido según el implemento (polea/máquina 5 kg, el resto 2,5 kg); se puede cambiar a mano.
        incremento_kg: saltoDeImplemento(config.implemento ?? ejercicio.implemento),
      }
      if (config.tiempo != null) nueva.tiempo_seg = config.tiempo
      if (config.repsMin !== undefined) { nueva.reps_min = config.repsMin; nueva.reps_max = config.repsMax }
      if (config.motor === 'halterofilia') { nueva.porcentaje_rm = config.porcentaje; nueva.rm_referencia_kg = config.rm }
      const alta = await supabase.from('routine_exercises').insert(nueva).select('id')
      if (fallo(alta)) return setErrorAlta('No se pudo agregar el ejercicio. Inténtalo de nuevo.')
      const id = alta.data[0].id

      let pendienteDeAjuste = ''
      if (config.motor !== 'ninguna') {
        const { error: errorProg } = await supabase.rpc('set_progresion', {
          p_routine_exercise_id: id, p_tipo: config.motor, p_incremento_kg: nueva.incremento_kg, p_peso_inicial_kg: null,
        })
        if (errorProg) pendienteDeAjuste = errorProg.code === 'P0001' || errorProg.code === '42501' ? errorProg.message : 'No se pudo guardar la progresión.'
      }
      if (!pendienteDeAjuste && config.motor === 'fuerza') {
        const { error: errorCfg } = await supabase.rpc('set_config_fuerza', {
          p_routine_exercise_id: id, p_esquema: config.fuerzaEsquema, p_semana_inicial: config.fuerzaSemana,
        })
        if (errorCfg) pendienteDeAjuste = errorCfg.code === 'P0001' || errorCfg.code === '42501' ? errorCfg.message : 'No se pudo guardar el esquema de fuerza.'
      }
      setPendiente(null)
      setEligiendo(null)
      await aplicar(
        Promise.resolve({ data: [{ id }], error: null }),
        pendienteDeAjuste
          ? `${ejercicio.nombre} se agregó, pero falta ajustar su progresión: ${pendienteDeAjuste} Ábrelo y pulsa Guardar.`
          : `${ejercicio.nombre} agregado con el motor ${MOTORES_TEXTO[config.motor] ?? config.motor}. Puedes ajustarlo en su tarjeta.`,
      )
    } catch {
      setErrorAlta('No se pudo agregar el ejercicio. Inténtalo de nuevo.')
    } finally {
      setAgregando(false)
    }
  }

  function cambiarOpcion(nueva) {
    setOpcionActiva(nueva)
    setEligiendo(null) // el selector de ejercicio abierto era de la otra opción
    setPendiente(null)
    setMarcados(new Set()) // lo marcado era de la otra opción
  }

  const marcadosAqui = ejerciciosOpcion.filter((e) => marcados.has(e.id)) // solo lo que se ve ahora
  const todosMarcados = ejerciciosOpcion.length > 0 && marcadosAqui.length === ejerciciosOpcion.length
  const salirSeleccion = () => { setModoSeleccion(false); setMarcados(new Set()); setAccionDestino(null); setErrorLote('') }
  const entrarSeleccion = () => { setModoOrden(false); setErrorOrden(''); setModoSeleccion(true) }
  const entrarOrden = () => { salirSeleccion(); setErrorOrden(''); setPlegarSenal((n) => n + 1); setModoOrden(true) }
  const alternarMarca = (id) => setMarcados((actual) => {
    const nuevo = new Set(actual)
    if (nuevo.has(id)) nuevo.delete(id)
    else nuevo.add(id)
    return nuevo
  })
  const marcarTodos = () => setMarcados(todosMarcados ? new Set() : new Set(ejerciciosOpcion.map((e) => e.id)))

  // Quita todos los marcados en UNA sola instrucción (todo o nada). Las series que el atleta ya registró NO se
  // borran: quedan en su historial sin ligarse a la rutina (`routine_logs.routine_exercise_id` es `on delete set null`).
  async function quitarSeleccionados() {
    if (marcadosAqui.length === 0 || quitandoVarios) return
    const lista = marcadosAqui.slice(0, 8).map((e) => `• ${e.exercises.nombre}`).join('\n')
    const resto = marcadosAqui.length > 8 ? `\n… y ${marcadosAqui.length - 8} más` : ''
    if (!window.confirm(
      `¿Quitar ${marcadosAqui.length} ${marcadosAqui.length === 1 ? 'ejercicio' : 'ejercicios'} de «${dia.nombre}»?\n\n${lista}${resto}\n\n`
      + 'Las series que el atleta ya registró se conservan en su historial.',
    )) return
    setQuitandoVarios(true)
    const ids = marcadosAqui.map((e) => e.id)
    let ok = false
    try {
      const res = await supabase.from('routine_exercises').delete().in('id', ids).select('id')
      if (res.error) {
        await aplicar(Promise.resolve({ data: null, error: res.error }), null) // muestra el error y no recarga
      } else {
        const quitados = res.data?.length ?? 0
        const texto = quitados === ids.length
          ? (quitados === 1 ? 'Ejercicio quitado.' : `${quitados} ejercicios quitados.`)
          : `Se quitaron ${quitados} de ${ids.length}: los demás ya no estaban en la rutina.`
        // Se reutiliza "aplicar" solo para mostrar el aviso y recargar la rutina.
        ok = await aplicar(Promise.resolve({ data: [{ id: ids[0] }], error: null }), texto)
      }
    } finally {
      setQuitandoVarios(false)
    }
    if (ok) salirSeleccion()
  }

  // Copia la opción A del día en la B (RPC de la migración 43; solo si la B está vacía). Después el entrenador
  // reemplaza uno a uno los ejercicios que no se puedan hacer en la otra ubicación.
  async function copiarAEnB() {
    if (copiando) return
    setCopiando(true)
    await aplicar(
      supabase.rpc('copiar_opcion_a_en_b', { p_day_id: dia.id }),
      'Opción A copiada en la B. Usa «Reemplazar» en cada ejercicio que no se pueda hacer allí.',
    )
    setCopiando(false)
  }
  const conteoA = conteoOpcion(dia, 'A')
  const conteoB = conteoOpcion(dia, 'B')
  const puedeCopiarAEnB = conOpciones && opcion === 'B' && conteoB.ejercicios + conteoB.cardio === 0 && conteoA.ejercicios + conteoA.cardio > 0

  const cantidad = dia.routine_exercises.length // total del día (A + B): un día vacío nace abierto
  const cantidadOpcion = ejerciciosOpcion.length
  const cantidadCardio = (dia.routine_cardio ?? []).length
  const resumenDia = conOpciones
    ? OPCIONES.map((o) => `${etiquetaOpcion(rutina, o)}: ${textoConteo(conteoOpcion(dia, o))}`).join(' | ')
    : [
      `${cantidad} ${cantidad === 1 ? 'ejercicio' : 'ejercicios'}`,
      hibrido && cantidad > 0 && textoBloques(dia.routine_exercises),
      cantidadCardio > 0 && `${cantidadCardio} ${cantidadCardio === 1 ? 'bloque de cardio' : 'bloques de cardio'}`,
    ].filter(Boolean).join(' · ')

  return (
    <div className={TARJETA}>
      {/* Un día nuevo (sin ejercicios) nace abierto; los que ya tienen ejercicios, plegados. */}
      <Plegable
        titulo={dia.nombre}
        resumen={resumenDia}
        aviso={sinGuardar ? 'Cambios del día sin guardar' : null}
        abiertoInicial={cantidad === 0}
        cerrarSenal={cierres}
        etiquetaAbrir="Abrir"
        acciones={mover && (
          <div className="flex shrink-0 gap-1">
            <button type="button" aria-label={`Subir ${dia.nombre}`} disabled={!mover.puedeSubir || mover.ocupado} onClick={mover.subir} className={`${BOTON_SEC} min-w-11 px-0`}>↑</button>
            <button type="button" aria-label={`Bajar ${dia.nombre}`} disabled={!mover.puedeBajar || mover.ocupado} onClick={mover.bajar} className={`${BOTON_SEC} min-w-11 px-0`}>↓</button>
          </div>
        )}
      >
        <label htmlFor={`dia-${dia.id}`} className="text-sm text-suave">Nombre del día</label>
        <SelectorNombreDia id={`pre-${dia.id}`} alElegir={(texto) => escribirNombre(conNumero(texto))} />
        <input id={`dia-${dia.id}`} value={nombre} maxLength={MAX_LARGO_NOMBRE_DIA} onChange={(e) => escribirNombre(e.target.value)} className={CAMPO} />
        {propuesta && propuesta !== nombre && (
          <button type="button" onClick={() => { setNombre(propuesta); setAutomatico(Boolean(textoSugerido)) }} className={`${BOTON_SEC} text-left`}>
            Usar sugerencia: {propuesta}
          </button>
        )}
        <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Notas del día (opcional)" aria-label="Notas del día" className={CAMPO} />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={guardarDia} disabled={!sinGuardar || guardandoDia || !nombre.trim()} className={BOTON_SEC}>
            {guardandoDia ? 'Guardando...' : sinGuardar ? 'Guardar día' : 'Día guardado'}
          </button>
          <button type="button" onClick={duplicarDia} disabled={sinGuardar || duplicando} className={BOTON_SEC}>
            {duplicando ? 'Duplicando...' : 'Duplicar día'}
          </button>
          <button type="button" onClick={quitarDia} className={`${BOTON_SEC} text-alerta`}>Eliminar día</button>
        </div>
        {sinGuardar && <p className="text-xs text-suave">Guarda el día para poder duplicarlo.</p>}

        {/* Opciones A/B: pestañas para editar una opción a la vez. El atleta verá las dos y elegirá cuál trabaja. */}
        {conOpciones && (
          <div className="flex flex-col gap-2">
            <SelectorOpcion
              rutina={rutina}
              opciones={OPCIONES}
              valor={opcion}
              onCambio={cambiarOpcion}
              detalles={Object.fromEntries(OPCIONES.map((o) => [o, textoConteo(conteoOpcion(dia, o))]))}
              etiquetaGrupo="Opción que estás editando"
            />
            {puedeCopiarAEnB && (
              <button type="button" onClick={copiarAEnB} disabled={copiando} className={BOTON_SEC}>
                {copiando ? 'Copiando...' : 'Copiar la opción A en la B'}
              </button>
            )}
            <p className="text-xs text-suave">Lo que agregues aquí se guarda en la {etiquetaOpcion(rutina, opcion)}.</p>
          </div>
        )}

        {hibrido && cantidadOpcion > 0 && (
          <p className="text-sm text-suave">En la sesión: {textoBloques(ejerciciosOpcion)}.</p>
        )}

        {/* Con 2 o más ejercicios: seleccionar varios (quitar, mover o copiar) u ordenarlos arrastrando. */}
        {cantidadOpcion >= 2 && !modoSeleccion && !modoOrden && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={entrarSeleccion} className={BOTON_SEC}>Seleccionar varios</button>
            <button type="button" onClick={entrarOrden} className={BOTON_SEC}>Ordenar arrastrando</button>
          </div>
        )}
        {modoSeleccion && (
          <p className="text-sm text-suave">Marca los ejercicios y elige qué hacer con ellos: quitarlos, o moverlos o copiarlos a otro día.</p>
        )}
        {modoOrden && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-suave">
              Arrastra el asa (las tres rayas) de cada ejercicio hacia arriba o hacia abajo; el orden se guarda al soltar.
              Con el teclado: enfoca el asa y usa las flechas ↑/↓.
            </p>
            {errorOrden && <p role="alert" className="text-sm text-alerta">{errorOrden}</p>}
            <button type="button" onClick={() => { setModoOrden(false); setErrorOrden('') }} className={BOTON}>Listo</button>
          </div>
        )}

        {/* Rutina normal: una sola lista. Híbrida: un bloque de halterofilia y otro de musculación. */}
        {/* Pliometría y estiramientos van aparte (lib/secciones.js); se guardan con el bloque de musculación. */}
        {[
          { valor: 'pliometria', seccion: 'pliometria', titulo: SECCIONES[1].titulo },
          ...(hibrido ? BLOQUES : [{ valor: 'musculacion', titulo: null }]).map((x) => ({ ...x, seccion: 'principal' })),
          { valor: 'estiramientos', seccion: 'estiramientos', titulo: SECCIONES[2].titulo },
        ].map((b) => {
          const aparte = b.seccion !== 'principal'
          const bloque = aparte ? 'musculacion' : b.valor
          const filas = ejerciciosOpcion.filter((f) => seccionDeFila(f) === b.seccion && (aparte || !hibrido || bloqueDe(f) === b.valor))
          return (
            <div key={b.valor} className="flex flex-col gap-3">
              {aparte && <h4 className="border-l-4 border-borde pl-3 font-bold">{b.titulo} ({filas.length})</h4>}
              {hibrido && !aparte && (
                <h4 className={`border-l-4 pl-3 font-bold ${b.valor === 'halterofilia' ? 'border-primario' : 'border-enlace'}`}>
                  Bloque de {b.titulo.toLowerCase()} ({filas.length})
                </h4>
              )}
              {filas.length === 0 && !aparte && (
                <p className="text-sm text-suave">
                  {hibrido
                    ? `Sin ejercicios de ${b.titulo.toLowerCase()} en ${conOpciones ? `la ${etiquetaOpcion(rutina, opcion)}` : 'este día'}.`
                    : conOpciones ? `La ${etiquetaOpcion(rutina, opcion)} aún no tiene ejercicios.` : 'Este día aún no tiene ejercicios.'}
                </p>
              )}
              {/* La clave incluye exercise_id: al reemplazar un ejercicio, la fila se vuelve a montar con sus datos nuevos. */}
              <ListaOrdenable
                filas={filas}
                activo={modoOrden}
                alSoltar={guardarOrden}
                renderFila={(fila, i, ordenable) => (
                  <FilaEjercicio
                    key={`${fila.id}:${fila.exercise_id}:${fila.fuerza_esquema ?? ''}:${fila.fuerza_semana_inicial ?? ''}`}
                    fila={fila}
                    planCompetencia={rutina.plan_competencia}
                    listaNegra={listaNegra}
                    aplicar={aplicar}
                    hibrido={hibrido}
                    frecuencia={frecuencias.get(fila.id) ?? null}
                    seleccion={{ activa: modoSeleccion, marcado: marcados.has(fila.id), alternar: () => alternarMarca(fila.id) }}
                    ordenable={ordenable}
                    plegarSenal={plegarSenal}
                    mover={{
                      puedeSubir: i > 0,
                      puedeBajar: i < filas.length - 1,
                      ocupado: moviendo,
                      subir: () => moverEjercicio(filas, i, -1),
                      bajar: () => moverEjercicio(filas, i, 1),
                    }}
                  />
                )}
              />
              {eligiendo === b.valor && pendiente?.bloque === bloque ? (
                <ConfigurarEjercicioNuevo
                  key={pendiente.ejercicio.id}
                  ejercicio={pendiente.ejercicio}
                  bloque={bloque}
                  hibrido={hibrido}
                  opcion={opcion}
                  hermanasFuerza={filasFuerza.filter((x) => x.exercise_id === pendiente.ejercicio.id && (x.opcion ?? 'A') === opcion)}
                  orden={siguienteOrden}
                  diaOrden={dia.orden}
                  enviando={agregando}
                  error={errorAlta}
                  onConfirmar={(config) => agregarEjercicio(pendiente.ejercicio, bloque, config)}
                  onCancelar={() => { setPendiente(null); setErrorAlta('') }}
                />
              ) : eligiendo === b.valor ? (
                <>
                  {/* Atajo de básicos (fuerza, hipertrofia, resistencia): van al bloque de musculación. */}
                  {b.valor === 'musculacion' && <BasicosRapidos listaNegra={listaNegra} onElegir={(e) => { setErrorAlta(''); setPendiente({ ejercicio: e, bloque }) }} />}
                  <SelectorEjercicio seccion={b.seccion} listaNegra={listaNegra} onElegir={(e) => { setErrorAlta(''); setPendiente({ ejercicio: e, bloque }) }} onCerrar={() => setEligiendo(null)} />
                </>
              ) : (
                <button type="button" onClick={() => { setPendiente(null); setEligiendo(b.valor) }} className={aparte ? BOTON_SEC : BOTON}>
                  {aparte ? `Agregar a ${b.titulo.toLowerCase()}` : hibrido ? `Agregar ejercicio de ${b.titulo.toLowerCase()}` : 'Agregar ejercicio'}
                </button>
              )}
            </div>
          )
        })}

        {modoSeleccion && (
          <div role="region" aria-label="Acciones sobre los ejercicios marcados"
            className="sticky bottom-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-borde bg-superficie p-3 shadow-lg">
            <p className="mr-auto text-sm font-semibold" aria-live="polite">
              {marcadosAqui.length} de {ejerciciosOpcion.length} {ejerciciosOpcion.length === 1 ? 'seleccionado' : 'seleccionados'}
            </p>
            <button type="button" onClick={marcarTodos} disabled={quitandoVarios || ejerciciosOpcion.length === 0} className={BOTON_SEC}>
              {todosMarcados ? 'Ninguno' : 'Todos'}
            </button>
            {otrosDias.length > 0 && (
              <>
                <button type="button" onClick={() => { setDiaDestino(otrosDias[0].id); setErrorLote(''); setAccionDestino('mover') }}
                  disabled={marcadosAqui.length === 0 || quitandoVarios || enviandoADia} className={BOTON_SEC}>Mover a...</button>
                <button type="button" onClick={() => { setDiaDestino(otrosDias[0].id); setErrorLote(''); setAccionDestino('copiar') }}
                  disabled={marcadosAqui.length === 0 || quitandoVarios || enviandoADia} className={BOTON_SEC}>Copiar a...</button>
              </>
            )}
            <button type="button" onClick={quitarSeleccionados} disabled={marcadosAqui.length === 0 || quitandoVarios || enviandoADia} className={`${BOTON_SEC} text-alerta`}>
              {quitandoVarios ? 'Quitando...' : 'Quitar seleccionados'}
            </button>
            <button type="button" onClick={salirSeleccion} disabled={quitandoVarios || enviandoADia} className={BOTON_SEC}>Cancelar</button>
            {accionDestino && marcadosAqui.length > 0 && (
              <div className="flex w-full flex-col gap-2 border-t border-borde pt-3">
                <label htmlFor={`destino-${dia.id}`} className="text-sm text-suave">
                  {accionDestino === 'mover' ? 'Mover' : 'Copiar'} {marcadosAqui.length} {marcadosAqui.length === 1 ? 'ejercicio' : 'ejercicios'} a:
                </label>
                <select id={`destino-${dia.id}`} value={diaDestino} onChange={(e) => setDiaDestino(e.target.value)} className={CAMPO}>
                  {otrosDias.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
                <p className="text-xs text-suave">
                  Llegan al final de ese día, con su opción, bloque, series y repeticiones.
                  {accionDestino === 'mover'
                    ? ' Las series que el atleta ya registró siguen ligadas a cada ejercicio.'
                    : ' La copia empieza sin series registradas.'}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={enviarADia} disabled={enviandoADia || !diaDestino} className={BOTON}>
                    {enviandoADia ? 'Un momento...' : accionDestino === 'mover' ? 'Mover aquí' : 'Copiar aquí'}
                  </button>
                  <button type="button" onClick={() => setAccionDestino(null)} disabled={enviandoADia} className={BOTON_SEC}>Volver</button>
                </div>
              </div>
            )}
            {errorLote && <p role="alert" className="w-full text-sm text-alerta">{errorLote}</p>}
          </div>
        )}

        {/* El cardio va aparte de los ejercicios (tabla propia): no cuenta para series, récords ni volumen. */}
        <BloqueCardio key={opcion} dia={{ ...dia, routine_cardio: cardioOpcion }} opcion={opcion} aplicar={aplicar} datos={datosCardio} cargandoDatos={cargandoDatosCardio} />
      </Plegable>
    </div>
  )
}

// ---------------------------------------------------------------------
// Modo híbrido: activa los bloques de halterofilia y musculación en cada día
// ---------------------------------------------------------------------
function ModoHibrido({ rutina, aplicar }) {
  const hibrido = Boolean(rutina.modo_hibrido)
  const enHalterofilia = rutina.routine_days
    .flatMap((d) => d.routine_exercises)
    .filter((e) => bloqueDe(e) === 'halterofilia').length

  function cambiar(valor) {
    if (valor === hibrido) return
    if (!valor && enHalterofilia > 0 &&
        !window.confirm(`Los ${enHalterofilia} ejercicios de halterofilia pasarán al bloque de musculación. Los que no sean de tipo halterofilia en la biblioteca perderán su porcentaje del RM y su RM de referencia. ¿Continuar?`)) return
    aplicar(
      supabase.from('routines').update({ modo_hibrido: valor }).eq('id', rutina.id).select('id'),
      valor ? 'Modo híbrido activado: ahora puedes armar el bloque de halterofilia en cada día.' : 'Modo híbrido desactivado.'
    )
  }

  return (
    <div className={`${TARJETA} flex flex-col gap-2`}>
      <p className="font-semibold">Rutina híbrida (halterofilia + musculación)</p>
      <p className="text-sm text-suave">
        Si la activas, cada día tiene un bloque de halterofilia y otro de musculación (por ejemplo, 2 ejercicios de
        halterofilia + 5 de musculación). El atleta los ve juntos en su sesión, con cada ejercicio identificado.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={hibrido} onClick={() => cambiar(true)} className={claseToggle(hibrido)}>Activada</button>
        <button type="button" aria-pressed={!hibrido} onClick={() => cambiar(false)} className={claseToggle(!hibrido)}>Desactivada</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Opciones A y B: cada día puede tener dos variantes (p. ej. A = gimnasio, B = casa) y el atleta elige
// cuál trabaja. Desactivarlas con contenido en la B exige quitar antes esa opción (lo impone la base de datos).
// ---------------------------------------------------------------------
function OpcionesAB({ rutina, aplicar }) {
  const activas = usaOpciones(rutina)
  const [nombreA, setNombreA] = useState(rutina.opcion_a_nombre ?? '')
  const [nombreB, setNombreB] = useState(rutina.opcion_b_nombre ?? '')
  const [guardando, setGuardando] = useState(false)

  // Cuánto hay en la opción B de toda la rutina (ejercicios + bloques de cardio)
  const enB = rutina.routine_days.reduce((n, d) => {
    const c = conteoOpcion(d, 'B')
    return n + c.ejercicios + c.cardio
  }, 0)
  const hayCambios = (nombreA.trim() || null) !== (rutina.opcion_a_nombre ?? null)
    || (nombreB.trim() || null) !== (rutina.opcion_b_nombre ?? null)

  async function cambiar(valor) {
    if (valor === activas || guardando) return
    setGuardando(true)
    if (!valor && enB > 0) {
      const ok = window.confirm(
        `Se quitará toda la opción B de la rutina (${enB} ${enB === 1 ? 'elemento' : 'elementos'} entre ejercicios y cardio, en todos los días). `
        + 'Lo que el atleta ya registró con ellos se conserva en su historial. No se puede deshacer. ¿Continuar?',
      )
      if (!ok) { setGuardando(false); return }
      const quitar = await supabase.rpc('quitar_opcion_b_rutina', { p_routine_id: rutina.id })
      if (quitar.error) {
        await aplicar(Promise.resolve({ data: null, error: quitar.error }), null)
        setGuardando(false)
        return
      }
    }
    await aplicar(
      supabase.from('routines').update({ usa_opciones: valor }).eq('id', rutina.id).select('id'),
      valor ? 'Opciones A/B activadas: en cada día puedes armar la opción B.' : 'Opciones A/B desactivadas.',
    )
    setGuardando(false)
  }

  async function guardarNombres(evento) {
    evento.preventDefault()
    if (!hayCambios || guardando) return
    setGuardando(true)
    await aplicar(
      supabase.from('routines')
        .update({ opcion_a_nombre: nombreA.trim() || null, opcion_b_nombre: nombreB.trim() || null })
        .eq('id', rutina.id).select('id'),
      'Nombres de las opciones guardados.',
    )
    setGuardando(false)
  }

  return (
    <div className={`${TARJETA} flex flex-col gap-2`}>
      <p className="font-semibold">Opciones A y B (por ejemplo gimnasio y casa)</p>
      <p className="text-sm text-suave">
        Si las activas, cada día puede tener una opción A y una B. El atleta ve las dos y elige cuál trabaja ese día;
        cualquiera de las dos completa el día. El volumen semanal cuenta solo la opción A.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={activas} disabled={guardando} onClick={() => cambiar(true)} className={claseToggle(activas)}>Activadas</button>
        <button type="button" aria-pressed={!activas} disabled={guardando} onClick={() => cambiar(false)} className={claseToggle(!activas)}>Desactivadas</button>
      </div>
      {activas && (
        <form onSubmit={guardarNombres} className="flex flex-col gap-2">
          <label htmlFor="opcion-a-nombre" className="text-sm text-suave">Nombre de la opción A (opcional)</label>
          <input id="opcion-a-nombre" value={nombreA} maxLength={MAX_LARGO_NOMBRE_OPCION} onChange={(e) => setNombreA(e.target.value)} placeholder="Ej: Gimnasio" className={CAMPO} />
          <label htmlFor="opcion-b-nombre" className="text-sm text-suave">Nombre de la opción B (opcional)</label>
          <input id="opcion-b-nombre" value={nombreB} maxLength={MAX_LARGO_NOMBRE_OPCION} onChange={(e) => setNombreB(e.target.value)} placeholder="Ej: Casa (bandas y mancuernas)" className={CAMPO} />
          <button type="submit" disabled={!hayCambios || guardando} className={BOTON_SEC}>
            {guardando ? 'Guardando...' : hayCambios ? 'Guardar nombres' : 'Nombres guardados'}
          </button>
        </form>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Datos generales de la rutina (nombre, objetivo, notas)
// ---------------------------------------------------------------------
function FormDatos({ rutina, aplicar }) {
  const [nombre, setNombre] = useState(rutina.nombre)
  const [objetivo, setObjetivo] = useState(rutina.objetivo ?? '')
  const [notas, setNotas] = useState(rutina.notas ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Tras guardar, la rutina se recarga y `rutina` trae lo nuevo: `hayCambios` vuelve a false solo.
  const hayCambios = nombre.trim() !== rutina.nombre
    || (objetivo.trim() || null) !== (rutina.objetivo ?? null)
    || (notas.trim() || null) !== (rutina.notas ?? null)

  async function guardar(evento) {
    evento.preventDefault()
    if (!hayCambios || guardando) return
    if (!nombre.trim()) return setError('La rutina necesita un nombre.')
    setError('')
    setGuardando(true)
    await aplicar(
      supabase.from('routines')
        .update({ nombre: nombre.trim(), objetivo: objetivo.trim() || null, notas: notas.trim() || null })
        .eq('id', rutina.id).select('id'),
      'Datos de la rutina guardados.'
    )
    setGuardando(false)
  }

  return (
    <form onSubmit={guardar} className={`${TARJETA} flex flex-col gap-3`}>
      <label htmlFor="r-nombre" className="text-sm text-suave">Nombre</label>
      <input id="r-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className={CAMPO} />
      <label htmlFor="r-objetivo" className="text-sm text-suave">Objetivo (opcional)</label>
      <input id="r-objetivo" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} placeholder="Ej: fuerza máxima" className={CAMPO} />
      <label htmlFor="r-notas" className="text-sm text-suave">Notas (opcional)</label>
      <textarea id="r-notas" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} className="w-full rounded-xl border border-borde-campo bg-fondo p-3" />
      {error && <p role="alert" className="text-alerta">{error}</p>}
      <button type="submit" disabled={!hayCambios || guardando} className={BOTON_SEC}>
        {guardando ? 'Guardando...' : hayCambios ? 'Guardar datos' : 'Datos guardados'}
      </button>
    </form>
  )
}

// ---------------------------------------------------------------------
// Pantalla principal del editor
// ---------------------------------------------------------------------
export default function EditorRutina() {
  const { rutinaId } = useParams()
  const navigate = useNavigate()

  const [rutina, setRutina] = useState(null)
  const [listaNegra, setListaNegra] = useState(new Set())
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState(null)
  const [version, setVersion] = useState(0)
  const [nuevoDia, setNuevoDia] = useState('')
  const [moviendoDia, setMoviendoDia] = useState(false)
  // Peso, edad y sexo del atleta para estimar las calorías del cardio (se leen cuando ya se conoce el atleta).
  const { datos: datosCardio, cargando: cargandoDatosCardio } = useDatosCardio(rutina?.user_id)

  const recargar = () => setVersion((v) => v + 1)

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      // Una sola consulta trae la rutina con sus días, ejercicios y el nombre de cada ejercicio.
      const { data, error } = await supabase
        .from('routines')
        .select(`
          id, user_id, nombre, objetivo, notas, estado, origen, modo_hibrido, plan_competencia, bloque_inicio, usa_opciones, opcion_a_nombre, opcion_b_nombre,
          routine_days (
            id, orden, nombre, notas,
            routine_exercises (
              id, orden, bloque, opcion, exercise_id, series, reps_min, reps_max, rpe_objetivo, pide_rpe, descanso_seg, notas,
              progresion_tipo, escalera, fuerza_esquema, fuerza_semana_inicial, incremento_kg, peso_inicial_kg, porcentaje_rm, rm_referencia_kg, pausa_estiramiento,
              tiempo_seg, peso_sugerido_kg,
              exercises ( nombre, grupo_muscular, tipo_ejercicio, restringido, implemento, es_isometrico, variante_de_id )
            ),
            routine_cardio ( id, orden, opcion, modalidad, nombre, minutos, fc_min, fc_max, inclinacion_pct, velocidad_kmh, intervalo_trabajo_seg, intervalo_suave_seg, intervalo_rondas, notas )
          )
        `)
        .eq('id', rutinaId)
        .maybeSingle()
      if (cancelado) return
      if (error) { setError('No se pudo cargar la rutina.'); setCargando(false); return }
      if (!data) { setRutina(null); setError(''); setCargando(false); return }

      // La base de datos no garantiza el orden de las listas anidadas: lo ordenamos aquí.
      data.routine_days.sort(porOrden)
      data.routine_days.forEach((d) => { d.routine_exercises.sort(porOrden); d.routine_cardio.sort(porOrden) })

      const lista = await supabase.from('athlete_exercise_blacklist').select('exercise_id').eq('user_id', data.user_id)
      if (cancelado) return
      setRutina(data)
      setListaNegra(new Set((lista.data ?? []).map((x) => x.exercise_id)))
      setError('')
      setCargando(false)
    }
    cargar()
    return () => { cancelado = true }
  }, [rutinaId, version])

  // Ejecuta una operación de escritura, avisa del resultado y recarga si salió bien.
  async function aplicar(operacion, textoOk) {
    setMensaje(null)
    const res = await operacion
    if (fallo(res)) {
      setMensaje({ tipo: 'error', texto: 'No se pudo guardar el cambio. Inténtalo de nuevo.' })
      return false
    }
    if (textoOk) setMensaje({ tipo: 'ok', texto: textoOk })
    recargar()
    return true
  }

  async function activar() {
    setMensaje(null)
    // La función de la base de datos archiva la rutina activa anterior y activa esta.
    const { error } = await supabase.rpc('activate_routine', { p_routine_id: rutina.id })
    if (error) setMensaje({ tipo: 'error', texto: error.message })
    else { setMensaje({ tipo: 'ok', texto: 'Rutina activada: el atleta ya puede verla.' }); recargar() }
  }

  function cambiarEstado(estado, texto) {
    aplicar(supabase.from('routines').update({ estado }).eq('id', rutina.id).select('id'), texto)
  }

  function agregarDia(evento) {
    evento.preventDefault()
    if (!nuevoDia.trim()) return
    const orden = rutina.routine_days.reduce((max, d) => Math.max(max, d.orden), 0) + 1
    aplicar(
      supabase.from('routine_days').insert({ routine_id: rutina.id, orden, nombre: nuevoDia.trim() }).select('id'),
      'Día agregado.'
    ).then((ok) => { if (ok) setNuevoDia('') })
  }

  // Copia un día (con todos sus ejercicios y su configuración) al FINAL de la rutina, de forma atómica (RPC, migración 34).
  // El original y los demás días no se tocan. Se copia lo guardado en la base de datos.
  async function duplicarDia(dia) {
    setMensaje(null)
    const nombre = nombreParaCopia(dia.nombre, rutina.routine_days.length + 1)
    const res = await supabase.rpc('duplicate_routine_day', { p_day_id: dia.id, p_nombre: nombre })
    if (res.error || !res.data) {
      const propio = res.error && ['P0001', '42501'].includes(res.error.code)
      return setMensaje({ tipo: 'error', texto: propio ? res.error.message : 'No se pudo duplicar el día. Inténtalo de nuevo.' })
    }
    setMensaje({ tipo: 'ok', texto: `Día duplicado como «${nombre}». Quedó al final de la lista: puedes editarlo o moverlo con ↑/↓.` })
    recargar()
  }

  // Sube o baja un día. Se renumeran los días 1..n según el orden nuevo (solo se tocan los que cambian), así
  // funciona aunque hubiera órdenes repetidos o con huecos. Son varios cambios seguidos, no uno solo atómico.
  async function moverDia(indice, delta) {
    const lista = rutina.routine_days
    if (!lista[indice] || !lista[indice + delta] || moviendoDia) return
    setMoviendoDia(true)
    const nueva = [...lista]
    ;[nueva[indice], nueva[indice + delta]] = [nueva[indice + delta], nueva[indice]]
    const cambios = nueva.map((d, i) => ({ d, orden: i + 1 })).filter(({ d, orden }) => d.orden !== orden)
    const resultados = await Promise.all(
      cambios.map(({ d, orden }) => supabase.from('routine_days').update({ orden }).eq('id', d.id).select('id')),
    )
    const bien = resultados.every((r) => !fallo(r))
    // Igual que con los ejercicios: se recarga siempre y el aviso de error va DESPUÉS de recargar.
    await aplicar(Promise.resolve({ data: [{ id: lista[indice].id }], error: null }), null)
    if (!bien) await aplicar(Promise.resolve({ data: null, error: true }), null)
    setMoviendoDia(false)
  }

  async function eliminar() {
    if (!window.confirm('¿Eliminar esta rutina completa? No se puede deshacer.')) return
    const res = await supabase.from('routines').delete().eq('id', rutina.id).select('id')
    if (fallo(res)) return setMensaje({ tipo: 'error', texto: 'No se pudo eliminar la rutina.' })
    navigate(`/admin/atletas/${rutina.user_id}?pestana=entrenamiento`)
  }

  if (cargando) {
    return <MarcoAdmin><Encabezado titulo="Rutina" /><main className={`${CONTENIDO_ADMIN} text-suave`}>Cargando rutina...</main></MarcoAdmin>
  }
  if (error || !rutina) {
    return (
      <MarcoAdmin>
        <Encabezado titulo="Rutina" volverA="/admin" textoVolver="Atletas" />
        <main className={`${CONTENIDO_ADMIN} text-alerta`}>{error || 'No encontramos esta rutina.'}</main>
      </MarcoAdmin>
    )
  }

  const colorMensaje = mensaje?.tipo === 'error' ? 'text-alerta' : 'text-enlace'

  return (
    <MarcoAdmin>
      <Encabezado titulo={rutina.nombre} volverA={`/admin/atletas/${rutina.user_id}?pestana=entrenamiento`} textoVolver="Atleta" />
      <main className={CONTENIDO_ADMIN_AMPLIO}>
        {/* Aviso fijo arriba: así se ve aunque estés editando más abajo en la página. */}
        {mensaje && (
          <p role={mensaje.tipo === 'error' ? 'alert' : 'status'}
             className={`sticky top-2 z-10 mb-4 rounded-xl border border-borde bg-superficie p-3 ${colorMensaje}`}>
            {mensaje.texto}
          </p>
        )}

        {/* Celular y tablet: una columna en el orden de siempre (config → días → volumen/copiar) usando `order`.
            Desde xl (1280 px): configuración a la izquierda, días al centro y, a la derecha, el volumen siempre a la vista. */}
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,19rem)_minmax(0,1fr)_minmax(0,21rem)] xl:items-start xl:gap-6">
          <div className="order-2 flex min-w-0 flex-col gap-4 xl:col-start-2 xl:row-start-1">
            <h3 className="text-lg font-bold">Días y ejercicios</h3>
            {rutina.routine_days.length === 0 && <p className="text-suave">Empieza agregando el primer día.</p>}
            {rutina.routine_days.map((dia, i) => (
              <DiaRutina
                key={dia.id}
                dia={dia}
                numero={i + 1}
                objetivo={rutina.objetivo}
                listaNegra={listaNegra}
                aplicar={aplicar}
                hibrido={Boolean(rutina.modo_hibrido)}
                rutina={rutina}
                alDuplicar={() => duplicarDia(dia)}
                datosCardio={datosCardio}
                cargandoDatosCardio={cargandoDatosCardio}
                mover={{
                  puedeSubir: i > 0,
                  puedeBajar: i < rutina.routine_days.length - 1,
                  ocupado: moviendoDia,
                  subir: () => moverDia(i, -1),
                  bajar: () => moverDia(i, 1),
                }}
              />
            ))}

            <form onSubmit={agregarDia} className={`${TARJETA} flex flex-col gap-3`}>
              <label htmlFor="nuevo-dia" className="text-sm text-suave">Agregar día</label>
              <SelectorNombreDia id="nuevo-dia-predefinido" alElegir={(texto) => setNuevoDia(nombreConNumero(rutina.routine_days.length + 1, texto))} />
              <input id="nuevo-dia" value={nuevoDia} maxLength={MAX_LARGO_NOMBRE_DIA} onChange={(e) => setNuevoDia(e.target.value)} placeholder="Ej: Día 1 · Pierna" className={CAMPO} />
              <p className="text-xs text-suave">Cuando agregues ejercicios, el nombre se sugiere solo según su enfoque (podrás editarlo).</p>
              <button type="submit" className={BOTON}>Agregar día</button>
            </form>

          </div>

          <aside aria-label="Configuración de la rutina" className="order-1 flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-start-1 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto xl:pr-1">
              <div className={`${TARJETA} flex flex-col gap-3`}>
                <p>
                  Estado: <span className="font-semibold">{textoEstadoRutina(rutina.estado)}</span>
                  {rutina.origen === 'ia' && <span className="text-suave"> · propuesta por la IA</span>}
                </p>
                <p className="text-sm text-suave">
                  {rutina.estado === 'activa'
                    ? 'El atleta ve esta rutina.'
                    : 'El atleta NO ve esta rutina hasta que la actives.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {rutina.estado !== 'activa' && <button type="button" onClick={activar} className={BOTON}>Activar rutina</button>}
                  {rutina.estado === 'activa' && (
                    <>
                      <button type="button" onClick={() => cambiarEstado('archivada', 'Rutina archivada.')} className={BOTON_SEC}>Archivar</button>
                      <button type="button" onClick={() => cambiarEstado('borrador', 'La rutina volvió a borrador.')} className={BOTON_SEC}>Volver a borrador</button>
                    </>
                  )}
                  {rutina.estado === 'archivada' && (
                    <button type="button" onClick={() => cambiarEstado('borrador', 'La rutina volvió a borrador.')} className={BOTON_SEC}>Volver a borrador</button>
                  )}
                </div>
              </div>

              <FormDatos rutina={rutina} aplicar={aplicar} />

              <ModoHibrido rutina={rutina} aplicar={aplicar} />

              <OpcionesAB rutina={rutina} aplicar={aplicar} />

              <ObjetivosVolumen rutina={rutina} />
          </aside>

          <aside aria-label="Volumen de la rutina" className="order-3 flex min-w-0 flex-col gap-4 xl:col-start-3 xl:row-start-1 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto xl:pr-1">
              {/* Se recalcula solo cada vez que cambias algo en la rutina (version) */}
              <VolumenMuscular rutinaId={rutina.id} version={version} titulo={usaOpciones(rutina) ? 'Volumen semanal de esta rutina (opción A)' : 'Volumen semanal de esta rutina'} />

              {rutina.routine_days.some((d) => d.routine_exercises.some((f) => ['fuerza', 'halterofilia'].includes(f.progresion_tipo))) && (
                <Plegable titulo="Plan por semanas" resumen="Porcentajes, series y repeticiones por semana (fuerza y halterofilia)">
                  <Suspense fallback={<p role="status" className="text-sm text-suave">Cargando plan…</p>}>
                    <PlanSemanas key={`${rutina.id}-${version}`} rutina={rutina} aplicar={aplicar} />
                  </Suspense>
                </Plegable>
              )}

              {rutina.routine_days.some((d) => d.routine_exercises.some((f) => ['fuerza', 'halterofilia'].includes(f.progresion_tipo))) && (
                <Plegable titulo="Metodología y competencia" resumen="Estilo, condiciones y porcentajes por semana">
                  <Suspense fallback={<p role="status" className="text-sm text-suave">Cargando plan…</p>}>
                    <PlanCompetencia key={`${rutina.id}-${version}`} rutina={rutina} aplicar={aplicar} />
                  </Suspense>
                </Plegable>
              )}

              <div className={`${TARJETA} flex flex-col gap-3`}>
                <p className="text-sm text-suave">Para mandar esta rutina a otro atleta, guárdala como rutina base desde «Rutinas base» y asígnala.</p>
                <button type="button" onClick={eliminar} className={`${BOTON_SEC} text-alerta`}>Eliminar esta rutina</button>
              </div>
          </aside>
        </div>
      </main>
    </MarcoAdmin>
  )
}
