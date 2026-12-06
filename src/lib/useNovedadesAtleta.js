// =====================================================================
// src/lib/useNovedadesAtleta.js — hook: novedades de UN atleta desde la última vez que el entrenador lo vio.
//
// Vive en DetalleAtleta (no en la tarjeta) para que cambiar de pestaña y volver a «Resumen» no lo recargue
// ni pierda el resumen. Pasos: (1) lee `athlete_seen` (cuándo lo viste), (2) consulta el detalle desde esa
// fecha, (3) tras 1,5 s con el resumen a la vista lo marca como visto (`marcar_atleta_visto`): el temporizador
// se cancela si sales antes, y evita que el modo estricto de React lo marque dos veces antes de mostrarlo.
// Si falla la lectura de `athlete_seen` (p. ej. falta aplicar la migración 42), devuelve `datos: null` y la ficha
// funciona igual, sin el resumen. Si falla una consulta del detalle, esa parte queda vacía y se avisa.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { ventanaDesde } from './novedades'

const MAX_FILAS_SERIES = 500 // para contar sesiones; el total de series sale del conteo exacto

export function useNovedadesAtleta(atletaId) {
  const [estado, setEstado] = useState({ cargando: true, vistoEn: null, datos: null, incompleto: false })

  useEffect(() => {
    let cancelado = false
    let temporizador = null

    async function cargar() {
      setEstado({ cargando: true, vistoEn: null, datos: null, incompleto: false })
      const visto = await supabase.from('athlete_seen').select('visto_en').eq('atleta_id', atletaId).maybeSingle()
      if (cancelado) return
      if (visto.error) { setEstado({ cargando: false, vistoEn: null, datos: null, incompleto: false }); return }
      const vistoEn = visto.data?.visto_en ?? null
      const desde = ventanaDesde(vistoEn)

      const [chk, ser, dias, cie, swp, prs] = await Promise.all([
        supabase.from('daily_check_ins')
          .select('fecha, horas_sueno, estado_animo, se_siente_recuperado, created_at')
          .eq('user_id', atletaId).gt('created_at', desde).order('created_at', { ascending: false }).limit(14),
        supabase.from('routine_logs').select('sesion_id', { count: 'exact' })
          .eq('user_id', atletaId).gt('realizado_en', desde).limit(MAX_FILAS_SERIES),
        supabase.from('routine_day_completions').select('id', { count: 'exact', head: true })
          .eq('user_id', atletaId).gt('completada_en', desde),
        supabase.from('exercise_closures')
          .select('nota, series_hechas, series_objetivo, cerrado_en, exercises ( nombre )', { count: 'exact' })
          .eq('user_id', atletaId).gt('cerrado_en', desde).order('cerrado_en', { ascending: false }).limit(5),
        supabase.from('meal_swaps')
          .select('accion, comida, alimento_original, alimento, food_id, creado_en', { count: 'exact' })
          .eq('user_id', atletaId).gt('creado_en', desde).order('creado_en', { ascending: false }).limit(3),
        supabase.from('v_athlete_prs').select('exercise_id', { count: 'exact', head: true })
          .eq('user_id', atletaId).eq('es_manual', false).gt('fecha_pr', desde), // lo que anota el entrenador no es novedad
      ])
      if (cancelado) return

      const sesiones = new Set((ser.data ?? []).map((f) => f.sesion_id).filter(Boolean)).size
      setEstado({
        cargando: false,
        vistoEn,
        incompleto: [chk, ser, dias, cie, swp, prs].some((r) => r.error),
        datos: {
          checkins: chk.data ?? [],
          series: { total: ser.count ?? 0, sesiones },
          dias: dias.count ?? 0,
          cierres: { total: cie.count ?? 0, filas: cie.data ?? [] },
          reemplazos: { total: swp.count ?? 0, filas: swp.data ?? [] },
          records: prs.count ?? 0,
        },
      })
      // Ya lo estás viendo: se marca como visto (sin bloquear ni avisar si falla).
      temporizador = setTimeout(() => { supabase.rpc('marcar_atleta_visto', { p_atleta: atletaId }).then(() => {}, () => {}) }, 1500)
    }

    cargar()
    return () => { cancelado = true; clearTimeout(temporizador) }
  }, [atletaId])

  return estado
}
