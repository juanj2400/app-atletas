// =====================================================================
// FormEjercicio — crear o editar un ejercicio de la biblioteca (solo entrenador).
// ejercicio = null  -> crear uno nuevo.   ejercicio = {...} -> editar.
// =====================================================================
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { CAMPO, BOTON, BOTON_SEC, TARJETA } from '../lib/estilos'
import { TIPOS_EJERCICIO } from '../lib/tiposEjercicio'
import { IMPLEMENTOS, textoSaltoSugerido } from '../lib/implementos'
import { OBJETIVOS_BASICOS, MAX_BASICOS_POR_OBJETIVO } from '../lib/basicos'

// Solo se aceptan enlaces http o https (un "javascript:..." podría ejecutar código al tocarlo).
// La base de datos aplica la misma regla (migración 09): aquí solo damos el aviso rápido.
const URL_VALIDA = /^https?:\/\/\S+$/i

export default function FormEjercicio({ ejercicio, gruposExistentes, onGuardado, onCancelar }) {
  const [f, setF] = useState({
    nombre: ejercicio?.nombre ?? '',
    grupo: ejercicio?.grupo_muscular ?? '',
    // En un ejercicio nuevo no hay tipo por defecto: el entrenador debe elegirlo a conciencia.
    tipo: ejercicio?.tipo_ejercicio ?? '',
    calcula1rm: ejercicio?.calcula_1rm ?? true, // false = solo récord (peso/reps), sin 1RM estimado
    isometrico: ejercicio?.es_isometrico ?? false, // true = se mide en segundos, no en repeticiones (migración 46)
    implemento: ejercicio?.implemento ?? '', // con qué se hace (migración 40); vacío = sin clasificar
    basico: ejercicio?.basico_de ?? '', // básico de fuerza/hipertrofia/resistencia (migración 40); vacío = no es básico
    descripcion: ejercicio?.descripcion ?? '',
    pista: ejercicio?.pista_sensacion ?? '', // «qué debo sentir» (migración 47)
    video: ejercicio?.video_url ?? '',
    restringido: ejercicio?.restringido ?? false,
  })
  const pre = ejercicio ? `ej-${ejercicio.id}` : 'ej-nuevo' // ids únicos: puede haber varios formularios a la vez
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (campo, valor) => { setF((a) => ({ ...a, [campo]: valor })); setError('') }

  async function guardar(evento) {
    evento.preventDefault()
    const nombre = f.nombre.trim()
    const video = f.video.trim()
    if (nombre.length < 2 || nombre.length > 80) return setError('El nombre debe tener entre 2 y 80 caracteres.')
    if (!TIPOS_EJERCICIO.some((t) => t.valor === f.tipo)) return setError('Elige el tipo de ejercicio (define si se estima su 1RM).')
    if (f.implemento && !IMPLEMENTOS.some((i) => i.valor === f.implemento)) return setError('Elige un implemento de la lista.')
    if (f.basico && !OBJETIVOS_BASICOS.some((o) => o.valor === f.basico)) return setError('Elige un objetivo de la lista para el básico.')
    if (f.grupo.trim().length > 40) return setError('El grupo muscular es demasiado largo (máximo 40 caracteres).')
    if (f.descripcion.length > 1000) return setError('La descripción es demasiado larga (máximo 1.000 caracteres).')
    if (f.pista.trim().length > 300) return setError('La pista «Qué debo sentir» admite hasta 300 caracteres.')
    if (video && !URL_VALIDA.test(video)) return setError('El enlace del video debe empezar por http:// o https://')

    const campos = {
      nombre,
      grupo_muscular: f.grupo.trim() || null,
      tipo_ejercicio: f.tipo,
      // Un isométrico nunca estima 1RM (la base también lo fuerza).
      calcula_1rm: f.isometrico ? false : f.calcula1rm,
      es_isometrico: f.isometrico,
      implemento: f.implemento || null,
      basico_de: f.basico || null,
      descripcion: f.descripcion.trim() || null,
      pista_sensacion: f.pista.trim() || null,
      video_url: video || null,
      restringido: f.restringido,
    }
    setGuardando(true)
    const { data, error: errorBD } = ejercicio
      ? await supabase.from('exercises').update(campos).eq('id', ejercicio.id).select('id')
      : await supabase.from('exercises').insert(campos).select('id')
    setGuardando(false)

    if (errorBD) {
      // 23505 = ya existe (el nombre es único)
      // P0001 = el trigger de la base avisa (en español) que ya hay 3 básicos de ese objetivo
      if (errorBD.code === 'P0001') return setError(errorBD.message)
      return setError(errorBD.code === '23505' ? 'Ya existe un ejercicio con ese nombre.' : 'No se pudo guardar el ejercicio.')
    }
    if (!data || data.length === 0) return setError('No se pudo guardar el ejercicio.')
    onGuardado(data[0].id, !ejercicio)
  }

  return (
    <form onSubmit={guardar} className={`${TARJETA} flex flex-col gap-2`}>
      <h4 className="font-bold">{ejercicio ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h4>

      <label htmlFor={`${pre}-nombre`} className="text-sm text-suave">Nombre</label>
      <input id={`${pre}-nombre`} value={f.nombre} onChange={(e) => cambiar('nombre', e.target.value)}
        placeholder="Ej: Remo con mancuerna" className={CAMPO} />

      <label htmlFor={`${pre}-grupo`} className="text-sm text-suave">Grupo muscular (opcional)</label>
      <input id={`${pre}-grupo`} list={`${pre}-grupos`} value={f.grupo} onChange={(e) => cambiar('grupo', e.target.value)}
        placeholder="Ej: Espalda" className={CAMPO} />
      <datalist id={`${pre}-grupos`}>
        {gruposExistentes.map((g) => <option key={g} value={g} />)}
      </datalist>

      <label htmlFor={`${pre}-tipo`} className="text-sm text-suave">Tipo de ejercicio</label>
      <select id={`${pre}-tipo`} value={f.tipo} onChange={(e) => cambiar('tipo', e.target.value)} className={CAMPO}>
        <option value="">Elige un tipo...</option>
        {TIPOS_EJERCICIO.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
      </select>
      <p className="-mt-0.5 text-xs text-suave">
        Compuesto, fuerza y halterofilia muestran 1RM estimado en los récords. Aislado solo guarda las mejores repeticiones con cada peso.
      </p>
      <label className="flex min-h-11 items-start gap-2 text-sm">
        <input type="checkbox" checked={f.isometrico} onChange={(e) => cambiar('isometrico', e.target.checked)} className="mt-1" />
        <span>
          Isométrico (plancha, sentadilla isométrica...): se mide en segundos, no en repeticiones. En la rutina solo llevará series, tiempo,
          peso (opcional) y descanso, y nunca estima 1RM. Una vez que esté en una rutina o tenga series registradas, ya no se podrá cambiar.
        </span>
      </label>
      {f.tipo !== 'aislado' && !f.isometrico && (
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <input type="checkbox" checked={f.calcula1rm} onChange={(e) => cambiar('calcula1rm', e.target.checked)} className="mt-1" />
          <span>
            Estimar 1RM (fórmula de Epley). Desmárcalo en accesorios con varias articulaciones que no son un levantamiento principal
            (por ejemplo, hiperextensiones): en Récords solo se guardará su mejor peso y repeticiones.
          </span>
        </label>
      )}

      <label htmlFor={`${pre}-impl`} className="text-sm text-suave">Implemento (opcional)</label>
      <select id={`${pre}-impl`} value={f.implemento} onChange={(e) => cambiar('implemento', e.target.value)} className={CAMPO}>
        <option value="">Sin clasificar (salto de 2,5 kg)</option>
        {IMPLEMENTOS.map((i) => <option key={i.valor} value={i.valor}>{i.etiqueta}</option>)}
      </select>
      <p className="-mt-0.5 text-xs text-suave">
        {textoSaltoSugerido(f.implemento) ?? 'Define con qué se hace.'} Solo sugiere el salto de carga al agregarlo a una rutina; en cada ejercicio de la rutina lo puedes cambiar a mano.
      </p>

      <label htmlFor={`${pre}-basico`} className="text-sm text-suave">Básico de (opcional)</label>
      <select id={`${pre}-basico`} value={f.basico} onChange={(e) => cambiar('basico', e.target.value)} className={CAMPO}>
        <option value="">No es un ejercicio básico</option>
        {OBJETIVOS_BASICOS.map((o) => <option key={o.valor} value={o.valor}>{o.titulo}</option>)}
      </select>
      <p className="-mt-0.5 text-xs text-suave">
        Máximo {MAX_BASICOS_POR_OBJETIVO} por objetivo. Los básicos salen como atajo al agregar ejercicios a un día.
      </p>

      <label htmlFor={`${pre}-pista`} className="text-sm text-suave">Qué debo sentir (opcional; lo ve el atleta)</label>
      <textarea id={`${pre}-pista`} rows={2} maxLength={300} value={f.pista} onChange={(e) => cambiar('pista', e.target.value)}
        placeholder="Ej.: Presiona la cadera contra el banco y aprieta el glúteo arriba"
        className="w-full rounded-xl border border-borde-campo bg-fondo p-3" />
      <p className="-mt-0.5 text-xs text-suave">
        Una pista corta de intención para la serie. El atleta la ve junto a los músculos del ejercicio (los defines en «Editar músculos»).
      </p>

      <label htmlFor={`${pre}-desc`} className="text-sm text-suave">Cómo se hace (opcional; solo lo ves tú, el atleta ya no lo ve)</label>
      <textarea id={`${pre}-desc`} rows={2} maxLength={1000} value={f.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)}
        className="w-full rounded-xl border border-borde-campo bg-fondo p-3" />

      <label htmlFor={`${pre}-video`} className="text-sm text-suave">Enlace de video (opcional)</label>
      <input id={`${pre}-video`} inputMode="url" value={f.video} onChange={(e) => cambiar('video', e.target.value)}
        placeholder="https://..." className={CAMPO} />

      <label className="flex min-h-11 items-start gap-2 text-sm">
        <input type="checkbox" checked={f.restringido} onChange={(e) => cambiar('restringido', e.target.checked)} className="mt-1" />
        <span>
          Restringido (lista negra global): el editor de rutinas avisará al usarlo y la IA no podrá sugerir cargas de este ejercicio para nadie.
        </span>
      </label>

      {error && <p role="alert" className="text-alerta">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={guardando} className={BOTON}>{guardando ? 'Guardando...' : 'Guardar ejercicio'}</button>
        <button type="button" onClick={onCancelar} className={BOTON_SEC}>Cancelar</button>
      </div>
    </form>
  )
}
