// =====================================================================
// AsistenteRutina — creación guiada de una rutina BASE para un atleta (solo entrenador, pensado para escritorio).
//
// Paso a paso: a la izquierda una pregunta a la vez y al lado la vista previa EN VIVO que calcula
// `generarRutina` (lib/generadorRutina.js, puro). Sin atleta se arma una base (7 pasos); con atleta se le
// asigna una base (AsignarBase: datos guardados, competencia, revisar). Nada se guarda hasta pulsar
// «Crear rutina»: la RPC `crear_rutina_guiada` (migración 42) crea todo en BORRADOR y se abre el editor.
// Nivel, articulaciones y cardio se precargan y se guardan por atleta (migración 57); si eso falla,
// el asistente sigue funcionando.
// =====================================================================
import { useEffect, useMemo, useState, lazy, Suspense } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { BOTON, CAMPO, BOTON_SEC, TARJETA, CONTENIDO_ADMIN } from '../lib/estilos'
import { aNumero } from '../lib/numeros'
import { MODALIDADES } from '../lib/cardio'
import { IMPACTOS_CARDIO, MAX_DIAS_CARDIO, MOMENTOS_CARDIO, OBJETIVOS_CARDIO } from '../lib/planCardio'
import { edadEnFecha } from '../lib/cumpleanos'
import { fechaLocalISO, inicioSemanaISO, sumarDiasISO } from '../lib/fechas'
import { cargaMediaEn, zonasDeLesiones } from '../lib/restricciones'
import { umbralesDe } from '../lib/umbralesVolumen'
import { aplicarRm, ejerciciosConRm } from '../lib/rmFuerza'
import { FUERZA_BASE, LEVANTAMIENTOS, MAX_DIAS, MAX_EJERCICIOS_DIA, MAX_EJERCICIOS_HALT, MAX_INCLUIDOS, MAX_SERIES_OBJETIVO, MIN_DIAS, MIN_EJERCICIOS_DIA, SERIES_SEMANALES, TIPOS_DIA, generarRutina, tiposPorDefecto } from '../lib/generadorRutina'
import { IMPLEMENTOS } from '../lib/implementos'
import SelectorEjercicio from './SelectorEjercicio'
import PerfilEjercicios from './PerfilEjercicios'
import CardioPropuesta from './CardioPropuesta'
import { paraPlantilla } from '../lib/plantillas'
import { aplicarRangos, bibliotecaDePerfil } from '../lib/perfilEjercicios'
import { textoTiempo } from '../lib/isometricos'
import FilaPropuesta from './FilaPropuesta'
import EjerciciosHalterofilia from './EjerciciosHalterofilia'
import { aplicarAjustes, claveExtra } from '../lib/ajustesAsistente'
import { adaptarPlanSemanas, prescripcionHalterofilia } from '../lib/cambioHalterofilia'
import { contarEjercicios, filasFijadas, idsADescartar, reubicarFijados } from '../lib/regenerarPropuesta'
import { MOTORES } from '../lib/motores/valoresPorMotor'
import { calcularVolumen } from '../lib/volumen'
const ProyeccionRutina = lazy(() => import('../components/ProyeccionRutina'))
const PlanSemanas = lazy(() => import('./PlanSemanas'))
import PlantillasRutina from './PlantillasRutina'
import AsignarBase from './AsignarBase'
import GuiaMetodos from './GuiaMetodos'
import { CONDICIONES_POR_DEFECTO, METODOS, generarPlanMetodo } from '../lib/metodologias'
import { Pasos, BotonesPaso } from './Pasos'
import { CATEGORIAS, categoriaPlan, proyectarPlan } from '../lib/planCompetencia'
import { marcasDeRecords } from '../lib/marcasCompetencia'
import { prepararDias } from '../lib/proyeccion'
import { planParaGuardar, validarPlanLargo } from '../lib/planLargo'
import { usarPlantilla } from '../lib/plantillas'
import { useAuth } from '../auth/AuthProvider'
import { alternativas } from '../lib/alternativas'
import { cargarArticulaciones, conArticulaciones } from '../lib/articulacionesEjercicio'
import { COLUMNAS_PREFERENCIAS, formularioDePreferencias } from '../lib/preferenciasAsistente'
import { OPCIONES, etiquetaOpcion } from '../lib/opcionesRutina'

const claseToggle = (activo) =>
  `min-h-11 rounded-xl border px-3 text-sm font-semibold ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`
const PRIORIDADES = [
  { valor: 'fuerza', etiqueta: 'Fuerza' },
  { valor: 'hipertrofia', etiqueta: 'Hipertrofia' },
  { valor: 'equilibrado', etiqueta: 'Híbrido' },
  { valor: 'halterofilia', etiqueta: 'Halterofilia' },
]
const ENFASIS = [
  { valor: 'arranque', etiqueta: 'Arranque' },
  { valor: 'envion', etiqueta: 'Envión' },
  { valor: 'ambos', etiqueta: 'Ambos' },
]

const PASOS_BASE = ['Base', 'Semana', 'Enfoque', 'Volumen', 'Equipo', 'Extras', 'Revisar']

// Supabase devuelve como máximo 1000 filas por consulta: se pide por páginas.
async function traerTodo(construir) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await construir().range(desde, desde + 999)
    if (error) throw error
    filas.push(...data)
    if (data.length < 1000) return filas
  }
}

// Texto del campo -> número (o null si está vacío / no es válido). El generador ignora marcas no válidas.
// Plan por músculo: { codigo: { modo, min: 'texto', max: 'texto' } } -> { codigo: { min, max } } solo con rangos válidos.
const rangoValido = (o) => {
  const min = aNumero(o?.min)
  const max = aNumero(o?.max)
  const ok = Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max >= min && max <= MAX_SERIES_OBJETIVO
  return ok ? { min, max } : null
}
const objetivosDe = (campos) => Object.fromEntries(Object.entries(campos ?? {})
  .map(([codigo, o]) => [codigo, rangoValido(o)]).filter(([, r]) => r))
const marca = (texto) => { const n = aNumero(texto); return n === null || Number.isNaN(n) ? null : n }

function Seccion({ titulo, ayuda, children }) {
  return (
    <section className={`${TARJETA} flex flex-col gap-3`}>
      <div>
        <h2 className="font-bold">{titulo}</h2>
        {ayuda && <p className="text-sm text-suave">{ayuda}</p>}
      </div>
      {children}
    </section>
  )
}

function Interruptor({ activo, onCambio, etiqueta }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={etiqueta}>
      <button type="button" aria-pressed={activo} onClick={() => onCambio(true)} className={claseToggle(activo)}>Sí</button>
      <button type="button" aria-pressed={!activo} onClick={() => onCambio(false)} className={claseToggle(!activo)}>No</button>
    </div>
  )
}

function CampoMarca({ id, etiqueta, valor, onCambio }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-suave">{etiqueta}</label>
      <input id={id} inputMode="decimal" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder="kg (opcional)" className={CAMPO} />
    </div>
  )
}

function textoFila(fila, nombres) {
  const reps = fila.tiempo_seg != null ? textoTiempo(fila.tiempo_seg) : fila.reps_min === fila.reps_max ? `${fila.reps_min}` : `${fila.reps_min}–${fila.reps_max}`
  const carga = fila.porcentaje_rm != null
    ? ` · ${fila.porcentaje_rm} % del RM${fila.rm_referencia_kg ? ` (${fila.rm_referencia_kg} kg)` : ''}`
    : fila.peso_inicial_kg != null ? ` · ${fila.peso_inicial_kg} kg` : ''
  const descanso = fila.descanso_seg != null ? ` · ${fila.descanso_seg} s` : ''
  const motor = MOTORES.find((m) => m.valor === fila.progresion_tipo)?.titulo
  return `${nombres.get(fila.exercise_id) ?? 'Ejercicio'} — ${fila.series}×${reps}${carga}${descanso}${motor ? ` · ${motor}` : ''}`
}

// Respuestas del formulario -> entrada de `generarRutina`. `variacion` suma ejercicios que el generador no debe elegir
// (los que ya salieron sin fijar y los fijados, que se vuelven a poner a mano).
function entradaGenerador(f, datos, variacion) {
  return {
      nombre: f.nombre,
      diasSemana: f.diasSemana,
      tiposDia: f.tiposDia,
      prioridad: f.prioridad,
      musculosPrioritarios: [],
      objetivosSeries: objetivosDe(f.objetivos),
      cardio: f.cardioDias > 0 ? { dias: f.cardioDias, objetivo: f.cardioObjetivo, impacto: f.cardioImpacto, momento: f.cardioMomento, maquina: f.cardioModalidad, minutos: marca(f.cardioMinutos) } : null,
      edad: datos.atleta?.fecha_nacimiento ? edadEnFecha(datos.atleta.fecha_nacimiento, fechaLocalISO()) : null,
      halterofilia: f.haltActiva ? { activa: true, sesiones: f.haltSesiones, enfasis: f.haltEnfasis, ejercicios: f.haltEjercicios, pausa: { trasera: f.pausaTrasera, frontal: f.pausaFrontal }, metodo: f.metodo, marcas: { arranque: marca(f.marcaArranque), envion: marca(f.marcaEnvion) } } : null,
      fuerzaBase: f.baseActiva ? { activa: true, marcas: { sentadilla: marca(f.marcaSentadilla), banca: marca(f.marcaBanca), peso_muerto: marca(f.marcaPesoMuerto) } } : null,
      opciones: f.opcionesActiva ? { activa: true, nombreA: f.nombreA, nombreB: f.nombreB } : null,
      listaNegra: datos.listaNegra,
      inventario: datos.inventario,
      nivel: f.nivel,
      articulaciones: f.articulaciones ?? zonasDeLesiones(datos.lesiones),
      ejerciciosPorDia: f.porDia,
      implementos: f.implementos,
      ejerciciosIncluir: f.incluir,
      ejerciciosExcluir: [...f.excluir, ...variacion.descartados, ...variacion.fijados],
  }
}

export default function AsistenteRutina() {
  const { id: atletaId } = useParams()
  const { perfil } = useAuth()
  const modoBase = !atletaId // sin atleta: se arma una RUTINA BASE (plantilla) desde el Dashboard
  const [params] = useSearchParams()
  const plantillaId = params.get('plantilla') // asignar una base a este atleta: se precarga y se ajusta a él
  const editarId = modoBase ? params.get('editar') : null // editar una rutina base ya guardada
  const [mensajeBase, setMensajeBase] = useState('')
  const [guardandoBase, setGuardandoBase] = useState(false)
  const navigate = useNavigate()
  const [datos, setDatos] = useState(null) // { atleta, biblioteca, grupos, listaNegra }
  const [errorCarga, setErrorCarga] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')
  const [sinGuardar, setSinGuardar] = useState(null) // id de la rutina creada si las respuestas no se pudieron guardar

  const [f, setF] = useState({
    nombre: '', diasSemana: 4, tiposDia: null, prioridad: 'equilibrado', objetivos: {}, nivel: 'intermedio', articulaciones: null,
    haltActiva: false, haltSesiones: 2, haltEnfasis: 'ambos', haltEjercicios: null, pausaTrasera: false, pausaFrontal: false, metodo: 'estandar', marcaArranque: '', marcaEnvion: '',
    baseActiva: false, marcaSentadilla: '', marcaBanca: '', marcaPesoMuerto: '',
    cardioDias: 0, cardioModalidad: 'caminadora', cardioMinutos: '', cardioObjetivo: 'salud', cardioImpacto: 'bajo', cardioMomento: 'despues',
    opcionesActiva: false, nombreA: 'Gimnasio', nombreB: 'Casa',
    porDia: [], implementos: [], incluir: [], excluir: [],
  })
  const [planLargo, setPlanLargo] = useState(null) // plan por semanas (mesociclos y descargas), se aplica al crear
  const [paso, setPaso] = useState(0)
  const [comp, setComp] = useState({ compite: null, fecha: '', semana: 0, arranque: '', envion: '', metodo: 'estandar', usaMetodo: false, semanas: 8, condiciones: CONDICIONES_POR_DEFECTO })
  const [ajustes, setAjustes] = useState({}) // cambios a mano sobre la propuesta
  const [rms, setRms] = useState({}) // RM escritos al asignar: { exercise_id: texto }
  const [variacion, setVariacion] = useState({ descartados: [], fijados: [] }) // «Regenerar»: ejercicios que el generador evita
  const [plantilla, setPlantilla] = useState(null) // plantilla propia en uso (sustituye a la propuesta)
  const [selector, setSelector] = useState(null) // null | 'incluir' | 'excluir': qué lista está eligiendo ejercicio
  const [perfilEj, setPerfilEj] = useState(null) // perfil de ejercicios (solo rutina base)
  const poner = (campo, valor) => { setF((x) => ({ ...x, [campo]: valor })); setVariacion((v) => ({ ...v, descartados: [] })); setError('') }

  useEffect(() => {
    let cancelado = false
    async function cargar() {
      try {
        if (modoBase) {
          const [ejercicios, musculos, grupos] = await Promise.all([
            traerTodo(() => supabase.from('exercises').select('id, nombre, grupo_muscular, tipo_ejercicio, implemento, basico_de, restringido, eliminado, es_isometrico, variante_de_id, articulaciones_revisadas').order('nombre')).then((l) => l.map((e) => ({ ...e, restringido: e.restringido || e.eliminado }))),
            traerTodo(() => supabase.from('exercise_muscles').select('exercise_id, muscle, factor').order('exercise_id')),
            supabase.from('muscle_groups').select('codigo, nombre, orden').order('orden'),
          ])
          if (grupos.error) throw new Error('carga')
          const articulaciones = await cargarArticulaciones()
          const porEj = new Map()
          for (const m of musculos) porEj.set(m.exercise_id, [...(porEj.get(m.exercise_id) ?? []), { muscle: m.muscle, factor: Number(m.factor) }])
          if (!cancelado) setDatos({ estadoPreferencias: 'error', atleta: null, biblioteca: ejercicios.map((e) => ({ ...conArticulaciones(e, articulaciones), musculos: porEj.get(e.id) ?? [] })), grupos: grupos.data, listaNegra: [], inventario: [], lesiones: [] })
          return
        }
        const [atleta, ejercicios, musculos, grupos, negra, equipo, lesiones, preferencias, records] = await Promise.all([
          supabase.from('profiles').select('id, nombre_completo, email, fecha_nacimiento').eq('id', atletaId).maybeSingle(),
          traerTodo(() => supabase.from('exercises').select('id, nombre, grupo_muscular, tipo_ejercicio, implemento, basico_de, restringido, eliminado, es_isometrico, variante_de_id, articulaciones_revisadas').order('nombre')).then((l) => l.map((e) => ({ ...e, restringido: e.restringido || e.eliminado }))),
          traerTodo(() => supabase.from('exercise_muscles').select('exercise_id, muscle, factor').order('exercise_id')),
          supabase.from('muscle_groups').select('codigo, nombre, orden').order('orden'),
          supabase.from('athlete_exercise_blacklist').select('exercise_id').eq('user_id', atletaId),
          supabase.from('athlete_equipment').select('ubicacion, equipo, peso_max_kg').eq('user_id', atletaId),
          supabase.from('athlete_injuries').select('zona, fecha_fin').eq('user_id', atletaId).is('fecha_fin', null),
          // Opcional: si falla (p. ej. falta la migración 57) se sigue con los valores por defecto.
          supabase.from('athlete_assistant_prefs').select(COLUMNAS_PREFERENCIAS).eq('user_id', atletaId).maybeSingle(),
          // Opcional: solo precarga las marcas de arranque y envión.
          supabase.from('v_athlete_prs').select('ejercicio, peso_kg, repeticiones, e1rm_kg, fecha_pr, con_pausa').eq('user_id', atletaId),
        ])
        if (atleta.error || grupos.error || negra.error || equipo.error || lesiones.error || !atleta.data) throw new Error('carga')
        const articulaciones = await cargarArticulaciones()
        const porEjercicio = new Map()
        for (const m of musculos) {
          const lista = porEjercicio.get(m.exercise_id) ?? []
          lista.push({ muscle: m.muscle, factor: Number(m.factor) })
          porEjercicio.set(m.exercise_id, lista)
        }
        if (cancelado) return
        const marcas = records.error ? null : marcasDeRecords(records.data)
        setComp((x) => ({ ...x, arranque: marcas?.arranque ? String(marcas.arranque.kg) : '', envion: marcas?.envion ? String(marcas.envion.kg) : '' }))
        if (!preferencias.error) setF((x) => ({ ...x, ...formularioDePreferencias(preferencias.data, lesiones.data) }))
        setDatos({
          estadoPreferencias: preferencias.error ? 'error' : preferencias.data ? 'cargadas' : 'vacias',
          atleta: atleta.data,
          biblioteca: ejercicios.map((e) => ({ ...conArticulaciones(e, articulaciones), musculos: porEjercicio.get(e.id) ?? [] })),
          grupos: grupos.data,
          listaNegra: negra.data.map((x) => x.exercise_id),
          inventario: equipo.data,
          lesiones: lesiones.data,
          marcas,
        })
      } catch {
        if (!cancelado) setErrorCarga('No se pudo cargar la biblioteca de ejercicios o el atleta.')
      }
    }
    cargar()
    return () => { cancelado = true }
  }, [atletaId, modoBase])

  // Asignar una base: se precarga la plantilla elegida y la vista previa ya la ajusta a este atleta.
  useEffect(() => {
    const id = editarId ?? (modoBase ? null : plantillaId)
    if (!id || !datos) return
    let cancelado = false
    supabase.from('routine_templates').select('id, nombre, rutina').eq('id', id).maybeSingle().then(({ data, error: e }) => {
      if (cancelado) return
      if (e || !data) return setError('No se encontró la rutina base elegida.')
      setPlantilla(data)
      if (data.rutina?.metodo) setComp((x) => ({ ...x, metodo: data.rutina.metodo }))
    })
    return () => { cancelado = true }
  }, [plantillaId, editarId, datos, modoBase])

  // Con perfil, el generador, los añadidos y las alternativas solo ven sus ejercicios (y sus repeticiones).
  const conPerfil = modoBase && Boolean(perfilEj?.ejercicios.length)
  const biblioteca = useMemo(() => (conPerfil ? bibliotecaDePerfil(datos?.biblioteca ?? [], perfilEj.ejercicios) : datos?.biblioteca ?? []), [datos, conPerfil, perfilEj])
  const soloIds = conPerfil ? new Set(biblioteca.map((e) => e.id)) : null

  const resultado = useMemo(() => {
    if (!datos) return null
    const r = generarRutina({ ...entradaGenerador(f, datos, variacion), soloPerfil: conPerfil }, biblioteca, datos.grupos)
    return conPerfil ? { ...r, rutina: aplicarRangos(r.rutina, biblioteca) } : r
  }, [datos, f, variacion, biblioteca, conPerfil])

  const nombres = useMemo(() => new Map((datos?.biblioteca ?? []).map((e) => [e.id, e.nombre])), [datos])
  const zonas = f.articulaciones ?? (datos ? zonasDeLesiones(datos.lesiones) : [])
  // De dónde sale la propuesta: el asistente o una plantilla propia.
  const propuesta = (() => {
    if (!resultado) return null
    if (!plantilla) return resultado
    const usada = usarPlantilla(plantilla.rutina, datos.biblioteca, { listaNegra: datos.listaNegra, zonas, inventario: datos.inventario })
    return { rutina: { ...usada.rutina, nombre: f.nombre.trim() || plantilla.nombre }, avisos: usada.avisos }
  })()

  // La propuesta con los cambios del entrenador: esto es lo que se ve y lo que se guarda.
  const ajustada = (() => {
    if (!propuesta) return null
    const ajustado = aplicarAjustes(propuesta.rutina, ajustes, plantilla ? datos.biblioteca : biblioteca,
      { metodo: f.metodo, marcas: { arranque: marca(f.marcaArranque), envion: marca(f.marcaEnvion) } })
    const { claves } = ajustado
    const kilos = modoBase ? {} : Object.fromEntries(Object.entries(rms).map(([id, t]) => [id, marca(t)]))
    const rutina = aplicarRm(ajustado.rutina, kilos)
    const errores = [...ajustado.errores, ...ejerciciosConRm(ajustado.rutina, nombres)
      .filter((e) => (rms[e.id] ?? '').trim() && !(kilos[e.id] >= 1 && kilos[e.id] <= 1000))
      .map((e) => `RM de ${e.nombre}: escribe un número entre 1 y 1000.`)]
    const volumen = calcularVolumen({
      dias: rutina.dias.map((d) => ({ routine_exercises: d.ejercicios })),
      musculos: datos.biblioteca.flatMap((e) => e.musculos.map((m) => ({ exercise_id: e.id, ...m }))),
      grupos: datos.grupos,
    }).filas
    return { rutina, errores, volumen, claves, calibrar: ajustado.calibrar }
  })()

  const usar = (p) => { setPlantilla(p); setAjustes({}); setVariacion({ descartados: [], fijados: [] }); setError('') }
  const quitarPlantilla = () => { setPlantilla(null); setAjustes({}); setVariacion({ descartados: [], fijados: [] }); setError('') }

  // Cambiar de perfil o su lista arma otra propuesta; el nombre o las repeticiones no mueven ejercicios.
  function cambiarPerfil(nuevo) {
    const lista = (p) => (p?.ejercicios ?? []).map((x) => x.exercise_id).join()
    if (lista(nuevo) !== lista(perfilEj)) {
      if (Object.keys(ajustes).length > 0 && !window.confirm('Se perderán los cambios que hiciste a mano en los ejercicios. ¿Continuar?')) return
      setAjustes({})
      setVariacion({ descartados: [], fijados: [] })
    }
    setPerfilEj(nuevo)
  }

  // Cambiar los días o su tipo arma otra propuesta: los ajustes van por posición, así que se descartan.
  function cambiarDias(cambio) {
    if (Object.keys(ajustes).length > 0 && !window.confirm('Se perderán los cambios que hiciste a mano en los ejercicios. ¿Continuar?')) return
    setAjustes({})
    setVariacion({ descartados: [], fijados: [] })
    Object.entries(cambio).forEach(([campo, valor]) => poner(campo, valor))
  }
  const tiposDia = f.tiposDia ?? tiposPorDefecto(f.diasSemana)
  const ponerTipo = (i, valor) => cambiarDias({ tiposDia: tiposDia.map((t, k) => (k === i ? valor : t)) })
  const moverDia = (i, delta) => {
    const nuevo = [...tiposDia]
    ;[nuevo[i], nuevo[i + delta]] = [nuevo[i + delta], nuevo[i]]
    // La cantidad de ejercicios viaja con el día.
    const porDia = nuevo.map((_, k) => f.porDia[k] ?? null)
    ;[porDia[i], porDia[i + delta]] = [porDia[i + delta], porDia[i]]
    cambiarDias({ tiposDia: nuevo, porDia })
  }
  const ponerCantidad = (i, n) => cambiarDias({ porDia: tiposDia.map((_, k) => (k === i ? n : f.porDia[k] ?? null)) })
  const cambiarFila = (clave, cambio) => { setAjustes((x) => ({ ...x, [clave]: { ...x[clave], ...cambio } })); setError('') }
  const [agregando, setAgregando] = useState(null) // `${día}|${opción}` mientras se elige un ejercicio para añadir
  const quitarFila = (clave) => {
    setAjustes((x) => {
      const extra = (x.__extra ?? []).some((e) => e.clave === clave)
      return extra ? { ...x, __extra: x.__extra.filter((e) => e.clave !== clave) } : { ...x, __quitar: { ...x.__quitar, [clave]: true } }
    })
    setError('')
  }
  const restaurarDia = (i) => { setAjustes((x) => ({ ...x, __quitar: Object.fromEntries(Object.entries(x.__quitar ?? {}).filter(([c]) => !c.startsWith(`${i}|`))) })); setError('') }
  const moverFila = (i, clave, vecina) => {
    setAjustes((x) => {
      const orden = [...(ajustada?.claves[i] ?? [])]
      const a = orden.indexOf(clave), b = orden.indexOf(vecina)
      if (a < 0 || b < 0) return x
      ;[orden[a], orden[b]] = [orden[b], orden[a]]
      return { ...x, __orden: { ...x.__orden, [i]: orden } }
    })
  }
  const anadirFila = (i, op, ej) => {
    setAjustes((x) => ({ ...x, __extra: [...(x.__extra ?? []), { clave: claveExtra(i, op, ej.id, x.__extra ?? []), dia: i, opcion: op, exercise_id: ej.id }] }))
    setAgregando(null); setError('')
  }
  const fijarFila = (clave) => setAjustes((x) => ({ ...x, [clave]: { ...x[clave], fijado: !x[clave]?.fijado } }))
  const hayFijados = Object.values(ajustes).some((a) => a?.fijado === true)
  const [avisoRegenerar, setAvisoRegenerar] = useState('')
  // Genera otra propuesta para todo lo no fijado; lo fijado se conserva con sus ajustes (descanso, motor, peso...).
  function regenerar() {
    if (!ajustada || !datos || plantilla) return
    const vista = { rutina: ajustada.rutina, claves: ajustada.claves, ajustes }
    const fijadas = filasFijadas(vista)
    const fijados = [...new Set(fijadas.map((x) => x.ajuste.exercise_id))]
    const nuevos = idsADescartar({ ...vista, incluir: f.incluir })
    let descartados = [...new Set([...variacion.descartados, ...nuevos])]
    const generar = (d) => generarRutina(entradaGenerador(f, datos, { descartados: d, fijados }), datos.biblioteca, datos.grupos)
    let nueva = generar(descartados)
    let aviso = ''
    // Si ya casi no quedan alternativas, la propuesta saldría con huecos: se empieza de nuevo solo con lo que se ve ahora.
    if (contarEjercicios(nueva.rutina) < contarEjercicios(propuesta.rutina)) {
      descartados = nuevos
      nueva = generar(descartados)
      aviso = 'Ya casi no quedan alternativas distintas: algunos ejercicios pueden repetirse de propuestas anteriores.'
    }
    const { ajustes: nuevosAjustes, sinUbicar } = reubicarFijados({ nueva: nueva.rutina, fijadas, ajustesPrevios: ajustes, biblioteca: datos.biblioteca })
    if (sinUbicar.length) aviso = `${aviso} ${sinUbicar.length} ejercicio(s) fijado(s) no se pudieron conservar porque su día ya no existe.`.trim()
    setVariacion({ descartados, fijados })
    setAjustes(nuevosAjustes)
    setAvisoRegenerar(aviso)
    setError('')
  }
  // Cuántos OTROS días (de la misma opción) tienen este ejercicio.
  const repeticionesDe = (x, rutinaActual) => rutinaActual.dias.filter((d) => d.ejercicios.some((o) => o.exercise_id === x.exercise_id && (o.opcion ?? 'A') === (x.opcion ?? 'A'))).length - 1
  // En halterofilia, al cambiar de ejercicio se descartan las series/reps/descanso escritos para el anterior
  // y se adapta su plan por semanas (lib/cambioHalterofilia.js).
  function alReemplazar(x, previo, cambio) {
    if (!cambio.exercise_id || x.porcentaje_rm == null) return cambio
    const porId = (id) => datos.biblioteca.find((e) => e.id === id)
    const nuevo = porId(cambio.exercise_id)
    if (nuevo?.tipo_ejercicio !== 'halterofilia') return cambio
    return {
      ...cambio, series: undefined, reps_min: undefined, reps_max: undefined, descanso: undefined,
      plan: adaptarPlanSemanas(previo?.plan, prescripcionHalterofilia(porId(x.exercise_id), f.metodo), prescripcionHalterofilia(nuevo, f.metodo)),
    }
  }
  // Reemplaza este ejercicio por otro en todos los días donde aparece (halterofilia se adapta al nuevo; el resto conserva series, reps y descanso).
  function reemplazarEnTodos(x, vista, nuevoId) {
    setAjustes((previos) => {
      const siguientes = { ...previos }
      vista.rutina.dias.forEach((d, i) => d.ejercicios.forEach((o, k) => {
        if (o.exercise_id !== x.exercise_id || (o.opcion ?? 'A') !== (x.opcion ?? 'A')) return
        const clave = vista.claves[i][k]
        siguientes[clave] = { ...siguientes[clave], ...alReemplazar(o, siguientes[clave], { exercise_id: nuevoId, peso: '', porcentaje: '' }) }
      }))
      return siguientes
    })
    setError('')
  }
  // Lista negra DE ESTE ATLETA (athlete_exercise_blacklist, la misma de su ficha): no se le vuelve a ofrecer.
  async function noOfrecerAlAtleta(ejercicioId) {
    const { error: errorBD } = await supabase.from('athlete_exercise_blacklist')
      .insert({ user_id: atletaId, exercise_id: ejercicioId, motivo: 'Descartado desde el asistente de rutinas', creado_por: perfil.id })
    if (errorBD && errorBD.code !== '23505') return setError('No se pudo agregar a la lista negra del atleta.')
    setDatos((d) => ({ ...d, listaNegra: [...new Set([...d.listaNegra, ejercicioId])] }))
    setError('')
  }
  const deshacerFila = (clave) => { setAjustes((x) => { const copia = { ...x }; delete copia[clave]; return copia }); setError('') }

  const nombreGrupo = (codigo) => datos?.grupos.find((g) => g.codigo === codigo)?.nombre ?? codigo

  // Mantener y crecer rellenan el rango con las referencias del nivel; luego se puede editar a mano.
  function ponerObjetivo(codigo, cambio) {
    setF((x) => ({ ...x, objetivos: { ...x.objetivos, [codigo]: { modo: 'manual', min: '', max: '', ...x.objetivos[codigo], ...cambio } } }))
    setError('')
  }
  function elegirModo(codigo, modo, umbrales) {
    if (modo === 'auto') return setF((x) => { const copia = { ...x.objetivos }; delete copia[codigo]; return { ...x, objetivos: copia } })
    const [min, max] = modo === 'mantener' ? [umbrales.mv, umbrales.mev] : [umbrales.mev, umbrales.mav]
    ponerObjetivo(codigo, { modo, min: String(min), max: String(max) })
  }


  function alternarImplemento(valor) {
    setF((x) => ({ ...x, implementos: x.implementos.includes(valor) ? x.implementos.filter((v) => v !== valor) : [...x.implementos, valor] }))
    setError('')
  }

  // Un ejercicio está en una sola lista: al pasarlo a «incluir» sale de «excluir» y al revés.
  function elegirEspecifico(modo, ejercicio) {
    const otro = modo === 'incluir' ? 'excluir' : 'incluir'
    setF((x) => {
      if (x[modo].includes(ejercicio.id)) return x
      if (modo === 'incluir' && x.incluir.length >= MAX_INCLUIDOS) return x
      return { ...x, [modo]: [...x[modo], ejercicio.id], [otro]: x[otro].filter((i) => i !== ejercicio.id) }
    })
    setSelector(null)
    setError('')
  }
  const quitarEspecifico = (modo, id) => setF((x) => ({ ...x, [modo]: x[modo].filter((i) => i !== id) }))

  // Plan de competencia: mismas funciones que el editor (lib/planCompetencia.js).
  const filasPlan = ajustada
    ? prepararDias(ajustada.rutina.dias.map((d, i) => ({
      id: `d${i}`,
      routine_exercises: d.ejercicios.map((x, k) => ({ ...x, id: ajustada.claves[i][k], orden: k, exercises: { nombre: nombres.get(x.exercise_id) ?? 'Ejercicio' } })),
    })), 'routine_exercises').flatMap((d, i) => d.routine_exercises.map((x) => ({ ...x, diaOrden: i }))).filter((x) => (x.opcion ?? 'A') === 'A')
    : []
  const gobernable = filasPlan.some((x) => x.progresion_tipo === 'halterofilia' || categoriaPlan(x) === 'sentadilla')
  const conPlan = gobernable && ((comp.compite && comp.fecha) || (comp.compite === false && comp.usaMetodo))
  const propuestaPlan = conPlan
    ? generarPlanMetodo({ metodo: comp.metodo, inicio: sumarDiasISO(inicioSemanaISO(), comp.semana * 7), competencia: comp.compite ? comp.fecha : '', semanas: comp.semanas, condiciones: comp.condiciones })
    : null
  const planCompetencia = propuestaPlan?.plan
    ? { ...propuestaPlan.plan, creado: fechaLocalISO(), ejercicios: {}, marcas: { arranque: marca(comp.arranque) > 0 ? marca(comp.arranque) : null, envion: marca(comp.envion) > 0 ? marca(comp.envion) : null } }
    : null
  // Un solo plan con fechas: si compite, el plan de duración no se aplica.
  const usaMetodo = comp.compite === false && comp.usaMetodo && gobernable
  const planDuracion = comp.compite === false && !usaMetodo ? planLargo : null
  const puedeCrear = !modoBase && Boolean(ajustada) && ajustada.errores.length === 0 && !creando && !sinGuardar
    && comp.compite !== null && (!(comp.compite || usaMetodo) || Boolean(planCompetencia))
    && !(planDuracion && validarPlanLargo(planDuracion).length > 0)

  async function guardarBase() {
    setGuardandoBase(true)
    setError('')
    setMensajeBase('')
    const { data, error: e } = await supabase.from('routine_templates')
      .update({ rutina: paraPlantilla(ajustada.rutina) }).eq('id', editarId).select('id')
    setGuardandoBase(false)
    if (e || !data?.length) return setError('No se pudo guardar la rutina base.')
    setMensajeBase('Rutina base guardada. Las rutinas ya asignadas no cambian.')
  }

  async function crear() {
    if (!puedeCrear) return
    setCreando(true)
    setError('')
    const { data, error: errorRpc } = await supabase.rpc('crear_rutina_guiada', { p_user: atletaId, p_rutina: ajustada.rutina })
    if (errorRpc || !data) {
      setCreando(false)
      return setError(`No se pudo crear la rutina${errorRpc?.message ? `: ${errorRpc.message}` : '.'}`)
    }
    const fallos = []
    if (planCompetencia) {
      const guardado = await supabase.from('routines').update({ plan_competencia: planCompetencia }).eq('id', data).select('id')
      if (guardado.error || !guardado.data?.length) fallos.push('el plan de competencia (la rutina sí se creó: genéralo en el editor)')
    }
    if (planDuracion) {
      // Plan largo: la RPC crea mesociclos y descargas y guarda también el vínculo con la base (todo o nada).
      const aplicado = await supabase.rpc('aplicar_plan_largo', { p_user: atletaId, p_routine: data, p_template: plantilla?.id ?? null, p_plan: planParaGuardar(planDuracion) })
      if (aplicado.error) fallos.push(`el plan largo (${aplicado.error.code === 'P0001' ? aplicado.error.message : 'error al aplicarlo'}); la rutina sí se creó: crea los ciclos a mano en la ficha`)
    } else if (plantilla) {
      const vinculo = await supabase.from('routine_assignments').insert({ template_id: plantilla.id, user_id: atletaId, routine_id: data }).select('id')
      if (vinculo.error || !vinculo.data?.length) fallos.push('el vínculo con la rutina base (la rutina sí se creó; no aparecerá en la lista de asignados)')
    }
    // Calibración (tabla `calibracion_ejercicios`, migración 68): por atleta y ejercicio.
    if (ajustada.calibrar.length > 0) {
      const cal = await supabase.from('calibracion_ejercicios')
        .upsert(ajustada.calibrar.map((id) => ({ user_id: atletaId, exercise_id: id })))
        .select('exercise_id')
      if (cal.error || (cal.data?.length ?? 0) < ajustada.calibrar.length) fallos.push('la calibración (actívala en «Cargas y progresión»)')
    }
    // Al asignar una base no se tocan las respuestas guardadas del atleta (no se contestó el formulario).
    if (fallos.length > 0) {
      setCreando(false)
      return setSinGuardar({ id: data, fallos })
    }
    navigate(`/admin/rutinas/${data}`) // se abre el editor para ajustar la base
  }

  const volverA = '/admin/bases'
  const textoVolverA = 'Rutinas base'
  // Con atleta, esta pantalla solo sirve para ASIGNARLE una rutina base (desde «Rutinas base»): sin base, se vuelve allí.
  if (!modoBase && !plantillaId) return <Navigate to="/admin/bases" replace />
  if (errorCarga) {
    return <MarcoAdmin><Encabezado titulo="Asistente de rutina" volverA={volverA} textoVolver={textoVolverA} /><main className={`${CONTENIDO_ADMIN} text-alerta`}>{errorCarga}</main></MarcoAdmin>
  }
  if (!datos || (editarId && !plantilla && !error)) {
    return <MarcoAdmin><Encabezado titulo="Asistente de rutina" volverA={volverA} textoVolver={textoVolverA} /><main className={`${CONTENIDO_ADMIN} text-suave`}>Cargando biblioteca...</main></MarcoAdmin>
  }

  if (!modoBase && !plantilla) {
    return <MarcoAdmin><Encabezado titulo="Asignar rutina base" volverA="/admin/bases" textoVolver="Rutinas base" /><main className={`${CONTENIDO_ADMIN} ${error ? 'text-alerta' : 'text-suave'}`}>{error || 'Cargando la rutina base...'}</main></MarcoAdmin>
  }

  const { rutina, errores, volumen } = ajustada
  const { avisos } = propuesta
  const metaSeries = SERIES_SEMANALES[f.prioridad]
  const umbrales = umbralesDe(f.nivel)
  // Objetivo de partida de cada músculo cuando el entrenador no escribe uno (igual que el generador).
  const porDefecto = umbrales ? Math.min(metaSeries.base, umbrales.mav) : metaSeries.base
  const conOpciones = rutina.usa_opciones
  const puestos = new Set(rutina.dias.flatMap((d) => d.ejercicios.map((x) => x.exercise_id)))
  const sinEntrar = conPerfil && !plantilla ? biblioteca.filter((e) => !puestos.has(e.id)).map((e) => e.nombre) : []

  return (
    <MarcoAdmin>
      <Encabezado titulo={editarId ? 'Editar rutina base' : modoBase ? 'Nueva rutina base' : `Asignar «${plantilla.nombre}» · ${datos.atleta.nombre_completo || datos.atleta.email}`} volverA={volverA} textoVolver={textoVolverA} />
      <main className={`${CONTENIDO_ADMIN} grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:max-w-[100rem] xl:grid-cols-[minmax(0,21rem)_minmax(0,1fr)_minmax(0,21rem)]`}>
        {/* ------------------ Zona 1: respuestas ------------------ */}
        {!modoBase && (
          <AsignarBase paso={paso} onPaso={setPaso} atletaId={atletaId} datos={datos} rutina={rutina} nombreBase={plantilla.nombre}
            rms={rms} onRm={(id, v) => { setRms((x) => ({ ...x, [id]: v })); setError('') }} conRm={ejerciciosConRm(rutina, nombres)}
            comp={comp} onComp={(c) => { setComp((x) => ({ ...x, ...c })); setError('') }} avisosPlan={propuestaPlan?.avisos ?? []} plan={planCompetencia} errorPlan={propuestaPlan?.error} gobernable={gobernable}
            curvas={planCompetencia && { datos: proyectarPlan(planCompetencia, filasPlan), categorias: CATEGORIAS.filter((c) => filasPlan.some((x) => categoriaPlan(x, planCompetencia) === c.clave)) }}
            planLargo={planLargo} onPlanLargo={setPlanLargo} objetivoPlanLargo={{ fuerza: 'fuerza', halterofilia: 'halterofilia' }[f.prioridad] ?? 'hipertrofia'}
            onCrear={crear} puedeCrear={puedeCrear} textoCrear={creando ? 'Creando...' : sinGuardar ? 'Rutina creada' : 'Crear rutina'} />
        )}
        {editarId && (
          <div className={`${TARJETA} flex flex-col gap-3 lg:self-start`}>
            {plantilla ? (
              <>
                <p className="text-sm text-suave">Estás editando «{plantilla.nombre}». Cambia ejercicios y cardio en la vista previa y guarda. Se guarda sin pesos, RM ni pulsaciones.</p>
                <button type="button" onClick={guardarBase} disabled={guardandoBase || errores.length > 0} className={BOTON}>{guardandoBase ? 'Guardando...' : 'Guardar cambios'}</button>
              </>
            ) : <p className="text-sm text-alerta">No se pudo cargar la rutina base.</p>}
            {mensajeBase && <p role="status" className="text-sm text-suave">{mensajeBase}</p>}
            {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
          </div>
        )}
        {modoBase && !editarId && <div className="flex flex-col gap-4">
          <Pasos pasos={PASOS_BASE} actual={paso} onCambio={setPaso} />
          {plantilla && <p role="status" className="text-sm text-suave">Estás usando la plantilla «{plantilla.nombre}»: las respuestas no cambian sus ejercicios, solo el nombre.</p>}
          {paso === 0 && <Seccion titulo="Base" ayuda="Se crea en borrador y la ajustas después en el editor.">
            {!plantilla && <PerfilEjercicios valor={perfilEj} onCambiar={cambiarPerfil} nombres={nombres} />}
            <label htmlFor="asist-nombre" className="text-sm text-suave">Nombre (opcional)</label>
            <input id="asist-nombre" value={f.nombre} maxLength={80} onChange={(e) => poner('nombre', e.target.value)} placeholder={rutina.nombre} className={CAMPO} />
            <p className="text-sm text-suave">Días de entrenamiento por semana</p>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Días por semana">
              {Array.from({ length: MAX_DIAS - MIN_DIAS + 1 }, (_, i) => MIN_DIAS + i).map((n) => (
                <button key={n} type="button" aria-pressed={f.diasSemana === n} onClick={() => cambiarDias({ diasSemana: n, tiposDia: null, porDia: [] })} className={claseToggle(f.diasSemana === n)}>{n}</button>
              ))}
            </div>
            <p className="text-sm text-suave">Objetivo</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Objetivo">
              {PRIORIDADES.map((p) => (
                <button key={p.valor} type="button" aria-pressed={f.prioridad === p.valor} onClick={() => { poner('prioridad', p.valor); if (p.valor === 'halterofilia') poner('haltActiva', true) }} className={claseToggle(f.prioridad === p.valor)}>{p.etiqueta}</button>
              ))}
            </div>
          </Seccion>}

          {paso === 1 && !plantilla && (
            <Seccion titulo="Orden de los días" ayuda="Elige qué se entrena cada día y súbelo o bájalo. La propuesta cambia al instante.">
              <ol className="flex flex-col gap-2">
                {tiposDia.map((tipo, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-sm font-semibold">Día {i + 1}</span>
                    <select aria-label={`Tipo del día ${i + 1}`} value={tipo} onChange={(e) => ponerTipo(i, e.target.value)} className={`${CAMPO} min-w-0 flex-1`}>
                      {TIPOS_DIA.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
                    </select>
                    <button type="button" onClick={() => moverDia(i, -1)} disabled={i === 0} aria-label={`Subir el día ${i + 1}`} className={BOTON_SEC}>↑</button>
                    <button type="button" onClick={() => moverDia(i, 1)} disabled={i === tiposDia.length - 1} aria-label={`Bajar el día ${i + 1}`} className={BOTON_SEC}>↓</button>
                  </li>
                ))}
              </ol>
            </Seccion>
          )}


          {paso === 3 && <Seccion titulo="Series por grupo muscular" ayuda={`Elige cómo quieres cada músculo. Auto = ${porDefecto} series por semana (según el objetivo). Mantener y Crecer fijan un rango (referencia de tu nivel) que puedes editar. El asistente completa o recorta para quedar dentro del rango.`}>
            <ul className="flex flex-col gap-3">
              {datos.grupos.map((g) => {
                const o = f.objetivos[g.codigo]
                const modo = o?.modo ?? 'auto'
                const invalido = o && !rangoValido(o)
                return (
                  <li key={g.codigo} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm ${o ? 'font-semibold' : 'text-suave'}`}>{g.nombre}</span>
                      <div className="grid grid-cols-3 gap-1" role="group" aria-label={`Objetivo de ${g.nombre}`}>
                        {[['auto', 'Auto'], ['mantener', 'Mantener'], ['crecer', 'Crecer']].map(([valor, etiqueta]) => (
                          <button key={valor} type="button" aria-pressed={modo === valor}
                            onClick={() => elegirModo(g.codigo, valor, umbrales)} className={`${claseToggle(modo === valor)} !px-2`}>{etiqueta}</button>
                        ))}
                      </div>
                    </div>
                    {o && (
                      <div className="flex items-center gap-2 text-sm text-suave">
                        <label htmlFor={`min-${g.codigo}`}>De</label>
                        <input id={`min-${g.codigo}`} inputMode="numeric" value={o.min} aria-invalid={invalido}
                          onChange={(e) => ponerObjetivo(g.codigo, { min: e.target.value })} className={`${CAMPO} !w-16 text-center ${invalido ? 'border-alerta' : ''}`} />
                        <label htmlFor={`max-${g.codigo}`}>a</label>
                        <input id={`max-${g.codigo}`} inputMode="numeric" value={o.max} aria-invalid={invalido}
                          onChange={(e) => ponerObjetivo(g.codigo, { max: e.target.value })} className={`${CAMPO} !w-16 text-center ${invalido ? 'border-alerta' : ''}`} />
                        <span>series por semana</span>
                      </div>
                    )}
                    {invalido && <p role="alert" className="text-xs text-alerta">Usa enteros de 0 a {MAX_SERIES_OBJETIVO}, con el primero menor o igual al segundo.</p>}
                  </li>
                )
              })}
            </ul>
            {Object.keys(f.objetivos).length > 0 && (
              <button type="button" onClick={() => setF((x) => ({ ...x, objetivos: {} }))} className="min-h-11 self-start text-sm font-semibold text-enlace">Volver todo a Auto</button>
            )}
          </Seccion>}

          {paso === 1 && <Seccion titulo="Ejercicios por día" ayuda="Cuántos ejercicios de musculación genera cada día, sin contar halterofilia ni cardio (la halterofilia se elige en su sección). Auto usa la plantilla del día.">
            <ul className="flex flex-col gap-2">
              {tiposDia.map((tipo, i) => (
                <li key={i} className="flex items-center gap-2">
                  <label htmlFor={`cantidad-${i}`} className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">Día {i + 1}</span>
                    <span className="text-suave"> · {TIPOS_DIA.find((t) => t.valor === tipo)?.etiqueta}</span>
                  </label>
                  <select id={`cantidad-${i}`} value={f.porDia[i] ?? ''} onChange={(e) => ponerCantidad(i, e.target.value ? Number(e.target.value) : null)} className={`${CAMPO} !w-24 shrink-0`}>
                    <option value="">Auto</option>
                    {Array.from({ length: MAX_EJERCICIOS_DIA - MIN_EJERCICIOS_DIA + 1 }, (_, k) => MIN_EJERCICIOS_DIA + k).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </Seccion>}

          {paso === 4 && <Seccion titulo="Implementos disponibles" ayuda="Solo para la opción A (gimnasio). Sin marcar ninguno se usa el inventario de gimnasio del atleta (o todos si no tiene). Los ejercicios sin implemento clasificado no se eligen si filtras.">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Implementos disponibles">
              {IMPLEMENTOS.map((i) => (
                <button key={i.valor} type="button" aria-pressed={f.implementos.includes(i.valor)} onClick={() => alternarImplemento(i.valor)} className={claseToggle(f.implementos.includes(i.valor))}>{i.etiqueta}</button>
              ))}
            </div>
          </Seccion>}

          {paso === 4 && <Seccion titulo="Ejercicios específicos" ayuda={`Incluir (hasta ${MAX_INCLUIDOS}) fuerza un ejercicio en el primer día que trabaje su músculo (opción A). Excluir hace que nunca se elija. Los de halterofilia no aplican aquí; los isométricos se agregan con «Añadir ejercicio» en la vista previa.`}>
            {[
              { modo: 'incluir', titulo: 'Incluir', vacio: 'Ninguno: el asistente elige solo.', boton: 'Elegir ejercicio a incluir', tope: f.incluir.length >= MAX_INCLUIDOS },
              { modo: 'excluir', titulo: 'Excluir', vacio: 'Ninguno.', boton: 'Elegir ejercicio a excluir', tope: false },
            ].map((g) => (
              <div key={g.modo} className="flex flex-col gap-2">
                <p className="text-sm text-suave">{g.titulo}</p>
                {f[g.modo].length === 0 ? <p className="text-xs text-suave">{g.vacio}</p> : (
                  <ul className="flex flex-wrap gap-2">
                    {f[g.modo].map((id) => (
                      <li key={id} className="flex items-center gap-1 rounded-full bg-hundido py-1 pl-3 pr-1 text-sm">
                        {nombres.get(id) ?? 'Ejercicio'}
                        <button type="button" onClick={() => quitarEspecifico(g.modo, id)} aria-label={`Quitar ${nombres.get(id) ?? 'ejercicio'} de la lista de ${g.titulo.toLowerCase()}`} className="min-h-9 min-w-9 rounded-full text-suave hover:bg-elevada">×</button>
                      </li>
                    ))}
                  </ul>
                )}
                {selector === g.modo ? (
                  <SelectorEjercicio
                    listaNegra={new Set(datos.listaNegra)} esIsometrico={false} avisarRestringidos={false}
                    titulo={g.boton} textoBoton={g.titulo}
                    onElegir={(ej) => elegirEspecifico(g.modo, ej)} onCerrar={() => setSelector(null)}
                  />
                ) : (
                  <div><button type="button" onClick={() => setSelector(g.modo)} disabled={g.tope} className={BOTON_SEC}>{g.tope ? `Máximo ${MAX_INCLUIDOS}` : g.boton}</button></div>
                )}
              </div>
            ))}
          </Seccion>}

          {paso === 2 && <Seccion titulo="Halterofilia" ayuda="Activa el modo híbrido: bloque de halterofilia antes de la musculación, con % del RM.">
            <Interruptor activo={f.haltActiva} onCambio={(v) => poner('haltActiva', v)} etiqueta="Incluir halterofilia" />
            {f.haltActiva && (
              <>
                <p className="text-sm text-suave">Sesiones por semana</p>
                <div className="grid grid-cols-4 gap-2" role="group" aria-label="Sesiones de halterofilia">
                  {[1, 2, 3, 4].map((n) => (
                    <button key={n} type="button" disabled={n > f.diasSemana} aria-pressed={f.haltSesiones === n} onClick={() => poner('haltSesiones', n)} className={`${claseToggle(f.haltSesiones === n)} disabled:opacity-50`}>{n}</button>
                  ))}
                </div>
                <div>
                  <label htmlFor="asist-metodo" className="text-xs text-suave">Metodología</label>
                  <select id="asist-metodo" value={f.metodo} onChange={(e) => poner('metodo', e.target.value)} className={CAMPO}>
                    {METODOS.map((m) => <option key={m.clave} value={m.clave}>{m.etiqueta}</option>)}
                  </select>
                  <p className="mt-1 text-xs text-suave">Elige los ejercicios de cada sesión. Las semanas y tus condiciones se fijan al asignarla a un atleta.</p>
                </div>
                <div>
                  <label htmlFor="asist-halt-ejercicios" className="text-xs text-suave">Ejercicios de halterofilia por sesión</label>
                  <select id="asist-halt-ejercicios" value={f.haltEjercicios ?? ''} onChange={(e) => poner('haltEjercicios', e.target.value ? Number(e.target.value) : null)} className={CAMPO}>
                    <option value="">Auto (los de la metodología)</option>
                    {Array.from({ length: MAX_EJERCICIOS_HALT }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <p className="mt-1 text-xs text-suave">Incluye levantamientos, tirones y la sentadilla de la metodología. Se suman a los de musculación.</p>
                </div>
                {[['pausaTrasera', 'Sentadilla trasera'], ['pausaFrontal', 'Sentadilla frontal']].map(([campo, titulo]) => (
                  <div key={campo}>
                    <p className="text-sm text-suave">{titulo}</p>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label={titulo}>
                      {[[false, 'Sin pausa'], [true, 'Con pausa']].map(([valor, etiqueta]) => (
                        <button key={etiqueta} type="button" aria-pressed={f[campo] === valor} onClick={() => poner(campo, valor)} className={claseToggle(f[campo] === valor)}>{etiqueta}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <GuiaMetodos elegido={f.metodo} onElegir={(m) => poner('metodo', m)} />
                <p className="text-sm text-suave">Qué mejorar</p>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Énfasis">
                  {ENFASIS.map((x) => (
                    <button key={x.valor} type="button" aria-pressed={f.haltEnfasis === x.valor} onClick={() => poner('haltEnfasis', x.valor)} className={claseToggle(f.haltEnfasis === x.valor)}>{x.etiqueta}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <CampoMarca id="m-arranque" etiqueta={`RM ${LEVANTAMIENTOS.arranque.etiqueta.toLowerCase()}`} valor={f.marcaArranque} onCambio={(v) => poner('marcaArranque', v)} />
                  <CampoMarca id="m-envion" etiqueta={`RM ${LEVANTAMIENTOS.envion.etiqueta.toLowerCase()}`} valor={f.marcaEnvion} onCambio={(v) => poner('marcaEnvion', v)} />
                </div>
                {ajustada && (
                  <EjerciciosHalterofilia dias={ajustada.rutina.dias} claves={ajustada.claves} nombres={nombres} errores={ajustada.errores}
                    listaNegra={new Set(datos.listaNegra)} soloIds={soloIds}
                    onCambiar={(x, clave, id) => cambiarFila(clave, alReemplazar(x, ajustes[clave], { exercise_id: id, peso: '', porcentaje: '' }))} />
                )}
              </>
            )}
          </Seccion>}

          {paso === 2 && <Seccion titulo="Fuerza base" ayuda="Sentadilla, press de banca y peso muerto como ejercicios principales, con peso inicial según su marca.">
            <Interruptor activo={f.baseActiva} onCambio={(v) => poner('baseActiva', v)} etiqueta="Incluir fuerza base" />
            {f.baseActiva && (
              <div className="grid grid-cols-3 gap-2">
                <CampoMarca id="m-sentadilla" etiqueta={`RM ${FUERZA_BASE[0].etiqueta.toLowerCase()}`} valor={f.marcaSentadilla} onCambio={(v) => poner('marcaSentadilla', v)} />
                <CampoMarca id="m-banca" etiqueta="RM banca" valor={f.marcaBanca} onCambio={(v) => poner('marcaBanca', v)} />
                <CampoMarca id="m-pm" etiqueta="RM peso muerto" valor={f.marcaPesoMuerto} onCambio={(v) => poner('marcaPesoMuerto', v)} />
              </div>
            )}
          </Seccion>}

          {paso === 5 && <Seccion titulo="Cardio" ayuda="Va aparte de las pesas. Lo exigente nunca se pone antes de pierna pesada o halterofilia.">
            <p className="text-sm text-suave">Días con cardio</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Días con cardio">
              {Array.from({ length: MAX_DIAS_CARDIO + 1 }, (_, n) => n).map((n) => (
                <button key={n} type="button" aria-pressed={f.cardioDias === n} onClick={() => poner('cardioDias', n)} className={`${claseToggle(f.cardioDias === n)} min-w-11`}>{n}</button>
              ))}
            </div>
            {f.cardioDias > 0 && (
              <>
                {[
                  { campo: 'cardioObjetivo', titulo: 'Objetivo', opciones: OBJETIVOS_CARDIO },
                  { campo: 'cardioImpacto', titulo: 'Impacto', opciones: IMPACTOS_CARDIO },
                  { campo: 'cardioMomento', titulo: 'Cuándo', opciones: MOMENTOS_CARDIO },
                ].map((g) => (
                  <div key={g.campo} className="flex flex-col gap-2">
                    <p className="text-sm text-suave">{g.titulo}</p>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label={g.titulo}>
                      {g.opciones.map((o) => (
                        <button key={o.valor} type="button" aria-pressed={f[g.campo] === o.valor} onClick={() => poner(g.campo, o.valor)} className={claseToggle(f[g.campo] === o.valor)}>{o.etiqueta}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="asist-cardio-mod" className="text-xs text-suave">Máquina preferida</label>
                    <select id="asist-cardio-mod" value={f.cardioModalidad} onChange={(e) => poner('cardioModalidad', e.target.value)} className={CAMPO}>
                      {MODALIDADES.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="asist-cardio-min" className="text-xs text-suave">Minutos</label>
                    <input id="asist-cardio-min" inputMode="numeric" value={f.cardioMinutos} onChange={(e) => poner('cardioMinutos', e.target.value)}
                      placeholder={`${OBJETIVOS_CARDIO.find((o) => o.valor === f.cardioObjetivo)?.minutos} (según el objetivo)`} className={CAMPO} />
                  </div>
                </div>
              </>
            )}
          </Seccion>}

          {paso === 5 && <Seccion titulo="Opciones A y B" ayuda="Cada día con dos variantes (por ejemplo gimnasio y casa con mancuernas y bandas). El atleta elige cuál hace.">
            <Interruptor activo={f.opcionesActiva} onCambio={(v) => poner('opcionesActiva', v)} etiqueta="Crear opciones A y B" />
            {f.opcionesActiva && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="asist-na" className="text-xs text-suave">Nombre de la A</label>
                  <input id="asist-na" value={f.nombreA} maxLength={30} onChange={(e) => poner('nombreA', e.target.value)} className={CAMPO} />
                </div>
                <div>
                  <label htmlFor="asist-nb" className="text-xs text-suave">Nombre de la B</label>
                  <input id="asist-nb" value={f.nombreB} maxLength={30} onChange={(e) => poner('nombreB', e.target.value)} className={CAMPO} />
                </div>
              </div>
            )}
          </Seccion>}

          {paso === 6 && (
            <Seccion titulo="Revisar" ayuda="Si todo está bien, guárdala abajo de la vista previa en «Mis plantillas».">
              <ul className="flex flex-col gap-2 text-sm">
                {[
                  ['Base', 0, `${f.diasSemana} días · ${PRIORIDADES.find((p) => p.valor === f.prioridad)?.etiqueta}`],
                  ['Semana', 1, tiposDia.map((t, i) => `${TIPOS_DIA.find((x) => x.valor === t)?.etiqueta}${f.porDia[i] ? ` (${f.porDia[i]})` : ''}`).join(' · ')],
                  ['Enfoque', 2, [f.haltActiva && `Halterofilia ${Math.min(f.haltSesiones, f.diasSemana)} por semana (${METODOS.find((m) => m.clave === f.metodo)?.etiqueta})`, f.baseActiva && 'Fuerza base'].filter(Boolean).join(' · ') || 'Solo musculación'],
                  ['Volumen', 3, Object.keys(f.objetivos).length ? `${Object.keys(f.objetivos).length} músculo(s) con rango propio` : 'Automático'],
                  ['Equipo', 4, `${f.implementos.length ? `${f.implementos.length} implemento(s)` : 'Todos los implementos'} · ${f.incluir.length} incluido(s) · ${f.excluir.length} excluido(s)`],
                  ['Extras', 5, `${f.cardioDias ? `Cardio ${f.cardioDias} día(s)` : 'Sin cardio'} · ${f.opcionesActiva ? 'Opciones A y B' : 'Una sola opción'}`],
                ].map(([titulo, destino, texto]) => (
                  <li key={titulo} className="flex items-center justify-between gap-2 border-t border-borde pt-2">
                    <span className="min-w-0"><span className="font-semibold">{titulo}</span><span className="block text-suave">{texto}</span></span>
                    <button type="button" onClick={() => setPaso(destino)} aria-label={`Cambiar ${titulo}`} className="min-h-11 shrink-0 text-sm font-semibold text-enlace">Cambiar</button>
                  </li>
                ))}
              </ul>
            </Seccion>
          )}
          <BotonesPaso pasos={PASOS_BASE} actual={paso} onCambio={setPaso} />
        </div>}

        {/* ------------------ Zonas 2 y 3: vista previa y avisos ------------------ */}
        <div className="flex flex-col gap-4 lg:self-start">
          <section className={`${TARJETA} flex flex-col gap-3`} aria-label="Vista previa de la rutina">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold">{rutina.nombre}</h2>
                <p className="text-sm text-suave">{modoBase && !editarId && 'Rutina base (sin atleta): guárdala abajo en «Mis plantillas». '}{rutina.dias.length} días{rutina.modo_hibrido && ' · híbrida'}{conOpciones && ' · con opciones A/B'} · borrador</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!plantilla && !conPerfil && <button type="button" onClick={regenerar} className={BOTON_SEC}>{hayFijados ? 'Regenerar lo no fijado' : 'Regenerar propuesta'}</button>}
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-alerta">{error}</p>}
            {avisoRegenerar && <p role="status" className="text-sm text-suave">{avisoRegenerar}</p>}
            {errores.length > 0 && (
              <ul role="alert" className="text-sm text-alerta">{errores.map((x, i) => <li key={i}>{x}</li>)}</ul>
            )}
            <p className="text-sm text-suave">Toca «Ajustar» para cambiar series, repeticiones, descanso, progresión o reemplazar un ejercicio (conserva series, repeticiones y descanso). «Fijar» protege lo que te gusta al regenerar el resto.</p>
            {sinGuardar && (
              <div role="alert" className="flex flex-col gap-2">
                <p className="text-sm text-alerta">La rutina se creó, pero no se pudo guardar: {sinGuardar.fallos.join(' ni ')}.</p>
                <div><button type="button" onClick={() => navigate(`/admin/rutinas/${sinGuardar.id}`)} className={BOTON_SEC}>Abrir la rutina</button></div>
              </div>
            )}

            <ol className="flex flex-col gap-3">
              {rutina.dias.map((d, i) => (
                <li key={i} className="rounded-xl border border-borde p-3">
                  <p className="font-semibold">{d.nombre}</p>
                  {(conOpciones ? OPCIONES : ['A']).map((op) => {
                    // Las claves salen de la propuesta original, así no cambian al reemplazar.
                    const claves = ajustada.claves[i]
                    const quitados = Object.keys(ajustes.__quitar ?? {}).filter((c) => c.startsWith(`${i}|`)).length
                    const filas = d.ejercicios.map((x, k) => ({ x, clave: claves[k] })).filter(({ x }) => (x.opcion ?? 'A') === op)
                    const cardio = d.cardio.filter((c) => (c.opcion ?? 'A') === op)
                    return (
                      <div key={op} className="mt-2">
                        {conOpciones && <p className="text-xs font-semibold text-suave">{etiquetaOpcion(rutina, op)}</p>}
                        <ul className="mt-1 flex flex-col gap-1 text-sm">
                          {filas.map(({ x, clave }, pos) => (
                            <FilaPropuesta key={clave} esExtra={clave.includes('|extra|')}
                              puedeSubir={pos > 0} puedeBajar={pos < filas.length - 1}
                              onQuitar={() => quitarFila(clave)} onFijar={() => fijarFila(clave)} esHalterofilia={x.bloque === 'halterofilia' || datos.biblioteca.find((e) => e.id === x.exercise_id)?.tipo_ejercicio === 'halterofilia'} onMover={(dir) => moverFila(i, clave, filas[pos + dir].clave)} id={`aj-${clave}`} fila={x} texto={textoFila(x, nombres)} ajuste={ajustes[clave]}
                              listaNegra={new Set(datos.listaNegra)}
                              sugeridos={alternativas(x, biblioteca, { listaNegra: datos.listaNegra, zonas, inventario: datos.inventario, usados: filas.map((o) => o.x.exercise_id), grupos: datos.grupos })}
                              avisoArticular={(() => { const m = cargaMediaEn(datos.biblioteca.find((e) => e.id === x.exercise_id), zonas); return m.length ? `carga media en ${m.join(', ').toLowerCase()}` : '' })()}
                              onListaNegra={modoBase ? null : () => noOfrecerAlAtleta(x.exercise_id)} enListaNegra={datos.listaNegra.includes(x.exercise_id)}
                              repetidas={repeticionesDe(x, ajustada.rutina)} onReemplazarTodas={(ejId) => reemplazarEnTodos(x, ajustada, ejId)}
                              onCambiar={(c) => cambiarFila(clave, alReemplazar(x, ajustes[clave], c))} onDeshacer={() => deshacerFila(clave)} soloIds={soloIds} />
                          ))}
                          {filas.length === 0 && cardio.length === 0 && <li className="text-suave">Sin elementos.</li>}
                        </ul>
                        <CardioPropuesta idBase={`cp-${i}-${op}`} cardio={d.cardio} opcion={op}
                          onCambiar={(lista) => { setAjustes((x) => ({ ...x, __cardio: { ...x.__cardio, [i]: lista } })); setError('') }} />
                        {agregando === `${i}|${op}` ? (
                          <SelectorEjercicio
                            listaNegra={new Set(datos.listaNegra)} soloIds={soloIds} avisarRestringidos={false}
                            titulo="Añadir ejercicio" textoBoton="Añadir"
                            onElegir={(ej) => anadirFila(i, op, ej)} onCerrar={() => setAgregando(null)}
                          />
                        ) : (
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <button type="button" onClick={() => setAgregando(`${i}|${op}`)} className={BOTON_SEC}>Añadir ejercicio</button>
                            {op === 'A' && quitados > 0 && <button type="button" onClick={() => restaurarDia(i)} className="min-h-11 text-sm font-semibold text-enlace">Restaurar {quitados} quitado{quitados > 1 ? 's' : ''}</button>}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </li>
              ))}
            </ol>
          </section>

          {modoBase && !editarId && <PlantillasRutina rutina={rutina} hayErrores={errores.length > 0} activa={plantilla} onUsar={usar} onQuitar={quitarPlantilla} />}

          {sinEntrar.length > 0 && (
            <p role="status" className="rounded-xl border border-borde p-3 text-sm text-suave">
              Del perfil no entraron: {sinEntrar.join(', ')}. Usa «Añadir ejercicio» en el día que quieras (los isométricos y de halterofilia no siempre se eligen solos).
            </p>
          )}

          {avisos.length > 0 && (
            <section className={`${TARJETA} flex flex-col gap-1`} aria-label="Avisos">
              <h2 className="font-bold">Avisos</h2>
              <ul className="list-disc pl-5 text-sm text-alerta">
                {avisos.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </section>
          )}

          {!rutina.dias.some((d) => d.ejercicios.some((f) => ['fuerza', 'halterofilia'].includes(f.progresion_tipo))) && (
            <p className="rounded-xl border border-borde p-3 text-sm text-suave">
              ¿Buscas el «Plan por semanas»? Aparece cuando algún ejercicio usa la progresión de fuerza o halterofilia: en ese ejercicio toca «Ajustar» y cambia «Progresión».
            </p>
          )}

          {rutina.dias.some((d) => d.ejercicios.some((f) => ['fuerza', 'halterofilia'].includes(f.progresion_tipo))) && (
            <details className="rounded-xl border border-borde p-3">
              <summary className="min-h-11 cursor-pointer font-semibold">Plan por semanas (fuerza y halterofilia)</summary>
              <div className="mt-3">
                <Suspense fallback={<p role="status" className="text-sm text-suave">Cargando plan…</p>}>
                  <PlanSemanas
                    rutina={{
                      id: 'propuesta',
                      routine_days: rutina.dias.map((d, i) => ({
                        id: `d${i}`, nombre: d.nombre,
                        routine_exercises: d.ejercicios.map((f, k) => ({ ...f, id: ajustada.claves[i][k], exercises: { nombre: nombres.get(f.exercise_id) ?? 'Ejercicio' } })),
                      })),
                    }}
                    onLocal={({ planes, meta }) => setAjustes((x) => ({
                      ...x, ...(meta ? { __meta: meta } : {}),
                      ...Object.fromEntries(Object.entries(planes).map(([clave, plan]) => [clave, { ...x[clave], plan }])),
                    }))}
                  />
                </Suspense>
              </div>
            </details>
          )}
        </div>

        {/* ------------------ Volumen y proyección: a un lado y siempre a la vista en pantallas anchas ------------------ */}
        <div className={`flex flex-col gap-4 xl:sticky xl:top-4 xl:row-start-1 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto lg:col-start-2 xl:col-start-3`}>
          <section className={`${TARJETA} flex flex-col gap-2`} aria-label="Volumen semanal">
            <h2 className="font-bold">Series por músculo (opción A)</h2>
            <ul className="flex flex-col gap-1 text-sm">
              {volumen.map((v) => {
                const rango = rangoValido(f.objetivos[v.codigo])
                const min = rango?.min ?? porDefecto
                const max = rango?.max ?? porDefecto
                const estado = v.total === 0 && !(rango && max === 0) ? 'sin'
                  : rango ? (v.total < min ? 'bajo' : v.total > max ? 'alto' : 'ok')
                    : umbrales && v.total < umbrales.mev ? 'bajo' : umbrales && v.total > umbrales.mrv ? 'alto' : 'ok'
                const color = { sin: 'text-suave', bajo: 'text-alerta', alto: 'text-alerta', ok: 'text-exito' }[estado]
                const texto = rango
                  ? { sin: 'sin trabajo', bajo: 'bajo el rango', alto: 'sobre el rango', ok: 'en el rango' }[estado]
                  : { sin: 'sin trabajo', bajo: 'bajo el mínimo', alto: 'sobre el máximo', ok: 'en zona' }[estado]
                return (
                  <li key={v.codigo} className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={rango ? 'font-semibold' : 'text-suave'}>{nombreGrupo(v.codigo)}</span>
                    <span>
                      <span className="font-bold">{v.total}</span>
                      <span className="text-suave"> / {rango ? `${min}–${max}` : min} · {v.directas} directas</span>
                      <span className={` ml-2 text-xs ${color}`}>{texto}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="text-xs text-suave">Real / objetivo. Los compuestos reparten su volumen entre varios músculos (las indirectas cuentan la mitad). Se actualiza al cambiar series, ejercicios o reemplazos. Es una guía de partida: tu criterio manda.</p>
          </section>
          {planCompetencia ? (
            <p className="text-sm text-suave">Con plan de competencia, las curvas que valen son las del paso 3.</p>
          ) : (
            <Suspense fallback={<p role="status" className="text-sm text-suave">Cargando proyección…</p>}>
              <ProyeccionRutina
                dias={rutina.dias}
                musculos={datos.biblioteca.flatMap((e) => e.musculos.map((m) => ({ exercise_id: e.id, ...m })))}
                grupos={datos.grupos}
              />
            </Suspense>
          )}
          <button type="button" onClick={() => navigate(volverA)} className={BOTON_SEC}>Cancelar</button>
        </div>
      </main>
    </MarcoAdmin>
  )
}
