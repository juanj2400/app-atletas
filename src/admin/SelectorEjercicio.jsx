// =====================================================================
// SelectorEjercicio — buscador sobre la biblioteca de ejercicios.
// Muestra advertencias si el ejercicio está en la lista negra (global o del atleta).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CAMPO, BOTON_SEC, TARJETA } from '../lib/estilos'
import FiltroCategoria from '../components/FiltroCategoria'
import { enCategoria } from '../lib/filtrosEjercicio'
import { coincideNombre, trabajaMusculo } from '../lib/buscarEjercicios'
import FiltroMusculo from '../components/FiltroMusculo'
import { SECCIONES, seccionDe } from '../lib/secciones'

const PAGINA = 30 // cuántos resultados se pintan de una vez; «Ver más» agrega otros tantos

// avisarRestringidos: pide confirmación si el ejercicio es restringido (lo usa el editor de rutinas).
// Se desactiva cuando el propio selector sirve para AGREGAR a la lista negra.
// grupoInicial: grupo muscular con el que arranca el filtro (al reemplazar, el del ejercicio actual).
// excluirId: ejercicio que no debe aparecer (al reemplazar, el que ya está en el día).
// seccion: 'principal' | 'pliometria' | 'estiramientos' fija qué se ofrece; sin ella se elige aquí arriba.
// pregunta: texto de la confirmación si el ejercicio es restringido o está en la lista negra.
export default function SelectorEjercicio({
  listaNegra, onElegir, onCerrar,
  avisarRestringidos = true, textoBoton = 'Agregar', titulo = 'Elegir ejercicio',
  grupoInicial = '', excluirId = null, pregunta = '¿Agregarlo de todos modos?',
  // Al reemplazar: true = solo isométricos, false = solo NO isométricos (la base no deja mezclarlos); null = todos.
  esIsometrico = null,
  soloIds = null, // Set: si se pasa, solo se ofrecen esos ejercicios (perfil de la rutina base)
  seccion = null,
  elegidos = null, // Set: los que ya están en la lista que se arma (el botón queda desactivado)
}) {
  const [ejercicios, setEjercicios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [grupo, setGrupo] = useState(grupoInicial)
  const [grupoElegido, setGrupoElegido] = useState(false) // false = el grupo es solo el sugerido
  const [seccionElegida, setSeccionElegida] = useState('principal')
  const [categoria, setCategoria] = useState('')
  const [musculo, setMusculo] = useState('')
  const [musculosCatalogo, setMusculosCatalogo] = useState([])
  const [limite, setLimite] = useState(PAGINA)

  useEffect(() => {
    supabase
      .from('exercises')
      .select('id, nombre, grupo_muscular, restringido, implemento, es_isometrico, tipo_ejercicio, basico_de, exercise_muscles(muscle, factor)')
      .eq('eliminado', false)
      .order('nombre')
      .then(({ data, error }) => {
        if (error) setError('No se pudo cargar la biblioteca de ejercicios.')
        else setEjercicios(data)
        setCargando(false)
      })
  }, [])

  // Si falla, el selector sigue funcionando sin el filtro por músculo.
  useEffect(() => {
    let cancelado = false
    supabase.from('muscle_groups').select('codigo, nombre, orden').order('orden').then(({ data }) => {
      if (!cancelado && data) setMusculosCatalogo(data)
    })
    return () => { cancelado = true }
  }, [])

  const seccionActiva = seccion ?? seccionElegida
  const alcance = ejercicios.filter((e) => e.id !== excluirId && (soloIds === null || soloIds.has(e.id)))
  const sirve = (e) => seccionDe(e) === seccionActiva && (esIsometrico === null || Boolean(e.es_isometrico) === esIsometrico)
  // Lo que este selector puede ofrecer (antes de buscar); las cuentas de las categorías salen de aquí.
  const disponibles = alcance.filter(sirve)
  // Lista de grupos sin repetir: Set elimina duplicados; filter(Boolean) quita los vacíos.
  const grupos = [...new Set(disponibles.map((e) => e.grupo_muscular).filter(Boolean))].sort()
  // El grupo sugerido al reemplazar no limita la búsqueda por nombre; el que elige el usuario sí.
  const grupoActivo = busqueda.trim() && !grupoElegido ? '' : grupos.includes(grupo) ? grupo : ''
  const coincidencias = disponibles
    .filter((e) => enCategoria(e, categoria) && trabajaMusculo(e.exercise_muscles, musculo) && (!grupoActivo || e.grupo_muscular === grupoActivo) && coincideNombre(e.nombre, busqueda))
  const resultados = coincidencias.slice(0, limite)
  // Coinciden por nombre pero no se pueden ofrecer aquí: se dice por qué en vez de no mostrar nada.
  const ocultos = busqueda.trim() ? alcance.filter((e) => !sirve(e) && coincideNombre(e.nombre, busqueda)).slice(0, 5) : []

  const motivo = (e) => {
    if (esIsometrico !== null && Boolean(e.es_isometrico) !== esIsometrico) {
      return e.es_isometrico
        ? 'se mide en segundos (isométrico) y no puede reemplazar a uno de repeticiones: quita el actual y agrégalo.'
        : 'se mide en repeticiones y no puede reemplazar a un isométrico: quita el actual y agrégalo.'
    }
    return `está en la sección «${SECCIONES.find((s) => s.valor === seccionDe(e)).titulo}».`
  }

  function cambiarSeccion(valor) {
    setSeccionElegida(valor)
    setGrupo(''); setGrupoElegido(false); setCategoria(''); setMusculo(''); setLimite(PAGINA)
  }

  function elegir(ejercicio) {
    const aviso = ejercicio.restringido
      ? 'Este ejercicio está marcado como restringido.'
      : listaNegra.has(ejercicio.id)
        ? 'Este ejercicio está en la lista negra de este atleta.'
        : null
    if (aviso && avisarRestringidos && !window.confirm(`${aviso} ${pregunta}`)) return
    onElegir(ejercicio)
  }

  return (
    <div className={`${TARJETA} flex flex-col gap-3 bg-hundido`}>
      <div className="flex items-center justify-between">
        <h4 className="font-semibold">{titulo}</h4>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cerrar</button>
      </div>

      {seccion === null && (
        <div role="group" aria-label="Sección" className="flex flex-wrap gap-2">
          {SECCIONES.map((s) => (
            <button key={s.valor} type="button" aria-pressed={seccionActiva === s.valor} onClick={() => cambiarSeccion(s.valor)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${seccionActiva === s.valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde'}`}>
              {s.titulo}
            </button>
          ))}
        </div>
      )}

      <input
        value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setLimite(PAGINA) }}
        placeholder="Buscar por nombre..." aria-label="Buscar ejercicio" className={CAMPO}
      />
      <select value={grupoActivo} onChange={(e) => { setGrupo(e.target.value); setGrupoElegido(true); setLimite(PAGINA) }} aria-label="Grupo muscular" className={CAMPO}>
        <option value="">Todos los grupos</option>
        {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
      </select>

      {seccionActiva === 'principal' && <>
      <FiltroMusculo grupos={musculosCatalogo} valor={musculo} onCambiar={(v) => { setMusculo(v); setGrupo(''); setLimite(PAGINA) }} />

      <FiltroCategoria ejercicios={disponibles} valor={categoria} onCambiar={(v) => { setCategoria(v); setGrupo(''); setLimite(PAGINA) }} />
      </>}

      {cargando && <p className="text-suave">Cargando ejercicios...</p>}
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!cargando && !error && resultados.length === 0 && (
        <p className="text-suave">No hay ejercicios que coincidan.</p>
      )}

      {ocultos.length > 0 && (
        <ul role="status" className="flex flex-col gap-1 text-sm text-suave">
          {ocultos.map((e) => <li key={e.id}>«{e.nombre}» {motivo(e)}</li>)}
        </ul>
      )}

      <ul className="flex flex-col gap-2">
        {resultados.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-borde bg-superficie p-3">
            <div>
              <p className="font-semibold">{e.nombre}</p>
              <p className="text-sm text-suave">{e.grupo_muscular || 'Sin grupo'}</p>
              {e.restringido && <p className="text-sm text-alerta">Restringido</p>}
              {!e.restringido && listaNegra.has(e.id) && (
                <p className="text-sm text-alerta">En la lista negra de este atleta</p>
              )}
            </div>
            <button type="button" onClick={() => elegir(e)} disabled={elegidos?.has(e.id)} className={BOTON_SEC}>
              {elegidos?.has(e.id) ? 'Añadido' : textoBoton}
            </button>
          </li>
        ))}
      </ul>

      {coincidencias.length > resultados.length && (
        <button type="button" onClick={() => setLimite((l) => l + PAGINA)} className={BOTON_SEC}>
          Ver más ({coincidencias.length - resultados.length} restantes)
        </button>
      )}
    </div>
  )
}
