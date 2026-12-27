// =====================================================================
// CheckIn — la encuesta diaria previa al entrenamiento. SE LLENA UNA SOLA VEZ AL DÍA.
//
// Secuencia:
//   0) Es OBLIGATORIO: mientras esté pendiente, PantallaAtleta redirige aquí cualquier otra
//      pantalla de la zona del atleta y oculta la barra inferior.
//   1) PantallaAtleta ya sabe si hoy está hecho (viene por el contexto del Outlet).
//   2) Si ya está hecho -> esta pantalla no se muestra: redirige a "Entrenar".
//   3) Si está pendiente -> se muestra el formulario.
//   4) Al guardar se hace un INSERT (ya no upsert). La base de datos solo le permite
//      al atleta CREAR el check-in, nunca modificarlo (migración 05).
//   5) Al terminar, se marca como hecho y se redirige a "Entrenar".
//   6) A las 12 a. m. cambia el día y vuelve a aparecer solo.
//
// Pregunta de calorías: solo se hace si el atleta tiene un plan nutricional VIGENTE
// (`nutrition_plans.vigente_hasta is null`). Sin plan no hay contra qué comparar: no se muestra,
// no se exige y el check-in se guarda con `cumplimiento_calorias` en null (la columna lo admite).
// Si no se puede saber (sin señal y sin copia guardada, o error de lectura) se conserva el flujo
// de siempre y se pregunta.
// =====================================================================
import { useEffect, useState } from 'react'
import { Navigate, useOutletContext } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { cargarConCache } from '../lib/cacheOffline'
import { aNumero } from '../lib/numeros'
import { registrar } from '../lib/colaOffline'
import { guardarCache } from '../lib/almacenLocal'
import { ANIMOS, CUMPLIMIENTO_CALORIAS } from '../lib/opciones'
import { admiteAlimentos, aPayloadAjuste } from '../lib/ajusteCheckin'
import Selector from '../components/Selector'
import AjusteCaloriasCheckIn from '../components/AjusteCaloriasCheckIn'

const SI_NO = [
  { valor: true, etiqueta: 'Sí' },
  { valor: false, etiqueta: 'No' },
]
const OPCIONES_ANIMO = ANIMOS.map((a) => ({ valor: a.valor, etiqueta: `${a.emoji} ${a.etiqueta}` }))
// caloriasAyer: 'cumplio' | 'menos' | 'mas' | null (sin responder)
const OPCIONES_CALORIAS = CUMPLIMIENTO_CALORIAS.map((o) => ({ valor: o.valor, etiqueta: o.etiqueta }))
const FORM_VACIO = { caloriasAyer: null, horas: '', peso: '', animo: null, recuperado: null, alimentos: [] }

export default function CheckIn() {
  const { perfil } = useAuth()
  // Datos que nos entrega PantallaAtleta (el "padre" de esta ruta).
  const { hoy, hecho, marcarHecho } = useOutletContext()

  const [form, setForm] = useState(FORM_VACIO)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [recienGuardado, setRecienGuardado] = useState(false)
  // null = averiguando | true = tiene plan vigente (o no se pudo saber) | false = sin plan vigente.
  const [tienePlan, setTienePlan] = useState(null)

  // Solo se averigua cuando el check-in está pendiente. Con internet lee y guarda copia; sin él usa la copia.
  useEffect(() => {
    if (hecho !== false) return undefined
    let cancelado = false
    cargarConCache(perfil.id, 'plan-activo', async () => {
      const { data, error } = await supabase
        .from('nutrition_plans').select('id').eq('user_id', perfil.id).is('vigente_hasta', null).maybeSingle()
      return error ? { error } : { tienePlan: Boolean(data) }
    }).then((r) => {
      if (cancelado) return
      // Ante error o sin copia: se pregunta (flujo actual), nunca se omite por duda.
      setTienePlan(r.error ? true : Boolean(r.tienePlan))
    })
    return () => { cancelado = true }
  }, [perfil.id, hecho])

  if (hecho === null || (hecho === false && tienePlan === null)) return <p className="text-suave">Cargando...</p>

  // Ya lo llenó: no se muestra más. `state` lleva un aviso de un solo uso a la pantalla siguiente.
  if (hecho) {
    return <Navigate to="/atleta/entrenar" replace state={{ checkInGuardado: recienGuardado }} />
  }

  function actualizar(campo, valor) {
    // Al cambiar a "cumplí las calorías" los alimentos anotados ya no aplican: se limpian.
    setForm((anterior) => ({
      ...anterior,
      [campo]: valor,
      ...(campo === 'caloriasAyer' && !admiteAlimentos(valor) ? { alimentos: [] } : {}),
    }))
    setError('')
  }

  async function guardar(evento) {
    evento.preventDefault()
    const horas = Math.round(parseFloat(String(form.horas).replace(',', '.')) * 10) / 10

    // La respuesta de calorías solo se exige si hay plan vigente.
    if ((tienePlan && form.caloriasAyer === null) || form.animo === null || form.recuperado === null || Number.isNaN(horas)) {
      return setError('Responde todas las preguntas antes de guardar.')
    }
    if (horas < 0 || horas > 24) return setError('Las horas de sueño deben estar entre 0 y 24.')

    // Peso OPCIONAL: vacío = no lo anotó (null, no es un error); texto raro = NaN (sí es error).
    // El mismo rango de las mediciones oficiales; la base de datos lo vuelve a exigir (migración 18).
    const peso = aNumero(form.peso)
    if (Number.isNaN(peso)) return setError('El peso debe ser un número, por ejemplo 82,4.')
    if (peso !== null && (peso < 20 || peso > 400)) return setError('El peso debe estar entre 20 y 400 kg.')

    setGuardando(true)
    // Con internet se guarda al instante; sin señal queda en el teléfono (cola) y se sube sola al
    // volver la conexión. En ambos casos el atleta puede seguir: el check-in ya está registrado.
    const r = await registrar({
      userId: perfil.id,
      tipo: 'checkin',
      fecha: hoy, // fecha local del celular
      payload: {
        user_id: perfil.id,
        fecha: hoy,
        // Solo se envía la columna nueva: un trigger de la base de datos mantiene al día el sí/no antiguo.
        // Sin plan vigente no se envía (queda null).
        ...(tienePlan ? { cumplimiento_calorias: form.caloriasAyer } : {}),
        horas_sueno: horas,
        peso_corporal_kg: peso === null ? null : Math.round(peso * 10) / 10, // 1 decimal, como la columna
        estado_animo: form.animo,
        se_siente_recuperado: form.recuperado,
        // Alimentos que explican el ajuste de calorías (solo con 'mas' o 'menos'). La base calcula las kcal.
        ...(tienePlan && admiteAlimentos(form.caloriasAyer) && form.alimentos.length > 0
          ? { alimentos_ajuste: aPayloadAjuste(form.alimentos) }
          : {}),
      },
    })
    setGuardando(false)

    // 'subido' incluye el caso "ya existía" (23505: lo llenó desde otro dispositivo): no es un fallo.
    if (r.estado === 'subido' || r.estado === 'en_cola') {
      if (r.estado === 'subido') guardarCache(perfil.id, `checkin:${hoy}`, { hecho: true })
      setRecienGuardado(true)
      marcarHecho()
    } else if (r.estado === 'sin_almacen') {
      setError('Sin conexión y este navegador no puede guardar el check-in en el teléfono. Conéctate e inténtalo de nuevo.')
    } else {
      setError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
      {/* Escritorio: en dos columnas (título, calorías y botón a todo el ancho) para no tener que bajar. */}
      <div className="md:col-span-2">
        <h2 className="text-xl font-bold">Check-in de hoy</h2>
        <p className="mt-1 text-sm text-suave">
          Respóndelo antes de entrenar. Solo se llena una vez al día y no se puede cambiar después.
        </p>
      </div>

      {tienePlan && (
      <fieldset className="rounded-2xl border border-borde bg-superficie p-4 md:col-span-2">
        <legend className="sr-only">Calorías de ayer</legend>
        <p className="font-semibold">¿Cómo fueron tus calorías de ayer?</p>
        <Selector opciones={OPCIONES_CALORIAS} valor={form.caloriasAyer} onChange={(v) => actualizar('caloriasAyer', v)} vertical />
        {admiteAlimentos(form.caloriasAyer) && (
          <AjusteCaloriasCheckIn tipo={form.caloriasAyer} items={form.alimentos} onChange={(lista) => actualizar('alimentos', lista)} />
        )}
      </fieldset>
      )}

      <div className="rounded-2xl border border-borde bg-superficie p-4">
        <label htmlFor="horas" className="font-semibold">Horas dormidas</label>
        <input
          id="horas"
          type="text"
          inputMode="decimal"
          placeholder="Ej: 7.5"
          value={form.horas}
          onChange={(e) => actualizar('horas', e.target.value)}
          className="mt-3 min-h-11 w-full rounded-xl border border-borde-campo bg-fondo px-3"
        />
      </div>

      <div className="rounded-2xl border border-borde bg-superficie p-4">
        <label htmlFor="peso-checkin" className="font-semibold">
          Peso corporal (kg) <span className="font-normal text-suave">· opcional</span>
        </label>
        <input
          id="peso-checkin"
          type="text"
          inputMode="decimal"
          placeholder="Ej: 82,4"
          value={form.peso}
          onChange={(e) => actualizar('peso', e.target.value)}
          className="mt-3 min-h-11 w-full rounded-xl border border-borde-campo bg-fondo px-3"
        />
        <p className="mt-2 text-xs text-suave">
          Tu entrenador lo verá en tu check-in. No reemplaza sus mediciones oficiales y no se puede cambiar después.
        </p>
      </div>

      <fieldset className="rounded-2xl border border-borde bg-superficie p-4">
        <legend className="sr-only">Estado de ánimo</legend>
        <p className="font-semibold">¿Cómo te sientes hoy?</p>
        <Selector opciones={OPCIONES_ANIMO} valor={form.animo} onChange={(v) => actualizar('animo', v)} />
      </fieldset>

      <fieldset className="rounded-2xl border border-borde bg-superficie p-4">
        <legend className="sr-only">Recuperación</legend>
        <p className="font-semibold">¿Te sientes recuperado?</p>
        <Selector opciones={SI_NO} valor={form.recuperado} onChange={(v) => actualizar('recuperado', v)} />
      </fieldset>

      {error && <p role="alert" className="text-alerta md:col-span-2">{error}</p>}

      <button
        type="submit"
        disabled={guardando}
        className="min-h-11 rounded-xl bg-primario px-4 font-semibold text-sobre-primario disabled:opacity-60 md:col-span-2"
      >
        {guardando ? 'Guardando...' : 'Guardar check-in'}
      </button>
    </form>
  )
}
