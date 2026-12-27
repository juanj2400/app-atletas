// =====================================================================
// SelectorEjercicio — buscador sobre la biblioteca de ejercicios.
// Muestra advertencias si el ejercicio está en la lista negra (global o del atleta).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CAMPO, BOTON_SEC, TARJETA } from '../lib/estilos'
import FiltroCategoria from '../components/FiltroCategoria'
import { enCategoria } from '../lib/filtrosEjercicio'

// Quita tildes y mayúsculas para que "sentadilla" encuentre "Sentadilla" y "Bíceps" se halle con "biceps".
const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// avisarRestringidos: pide confirmación si el ejercicio es restringido (lo usa el editor de rutinas).
// Se desactiva cuando el propio selector sirve para AGREGAR a la lista negra.
// grupoInicial: grupo muscular con el que arranca el filtro (al reemplazar, el del ejercicio actual).
// excluirId: ejercicio que no debe aparecer (al reemplazar, el que ya está en el día).
// pregunta: texto de la confirmación si el ejercicio es restringido o está en la lista negra.
export default function SelectorEjercicio({
  listaNegra, onElegir, onCerrar,
  avisarRestringidos = true, textoBoton = 'Agregar', titulo = 'Elegir ejercicio',
  grupoInicial = '', excluirId = null, pregunta = '¿Agregarlo de todos modos?',
  // Al reemplazar: true = solo isométricos, false = solo NO isométricos (la base no deja mezclarlos); null = todos.
  esIsometrico = null,
}) {
  const [ejercicios, setEjercicios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [grupo, setGrupo] = useState(grupoInicial)
  const [categoria, setCategoria] = useState('')

  useEffect(() => {
    supabase
      .from('exercises')
      .select('id, nombre, grupo_muscular, restringido, implemento, es_isometrico, tipo_ejercicio, basico_de')
      .eq('eliminado', false)
      .order('nombre')
      .then(({ data, error }) => {
        if (error) setError('No se pudo cargar la biblioteca de ejercicios.')
        else setEjercicios(data)
        setCargando(false)
      })
  }, [])

  // Lista de grupos sin repetir: Set elimina duplicados; filter(Boolean) quita los vacíos.
  const grupos = [...new Set(ejercicios.map((e) => e.grupo_muscular).filter(Boolean))].sort()
  const texto = normalizar(busqueda)
  // Lo que este selector puede ofrecer (antes de buscar); las cuentas de las categorías salen de aquí.
  const disponibles = ejercicios.filter((e) => e.id !== excluirId && (esIsometrico === null || Boolean(e.es_isometrico) === esIsometrico))
  const resultados = disponibles
    .filter((e) => enCategoria(e, categoria) && (!grupo || e.grupo_muscular === grupo) && normalizar(e.nombre).includes(texto))
    .slice(0, 30) // mostramos máximo 30 para que la lista no sea eterna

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

      <input
        value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Buscar por nombre..." aria-label="Buscar ejercicio" className={CAMPO}
      />
      <select value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Grupo muscular" className={CAMPO}>
        <option value="">Todos los grupos</option>
        {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
      </select>

      <FiltroCategoria ejercicios={disponibles} valor={categoria} onCambiar={(v) => { setCategoria(v); setGrupo('') }} />

      {cargando && <p className="text-suave">Cargando ejercicios...</p>}
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!cargando && !error && resultados.length === 0 && (
        <p className="text-suave">No hay ejercicios que coincidan.</p>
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
            <button type="button" onClick={() => elegir(e)} className={BOTON_SEC}>{textoBoton}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
