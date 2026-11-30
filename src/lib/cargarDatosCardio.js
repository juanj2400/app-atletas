// =====================================================================
// src/lib/cargarDatosCardio.js — datos del atleta para estimar las calorías del cardio.
//
// Reúne sexo, edad (desde la fecha de nacimiento, con la fecha LOCAL) y el peso más reciente conocido
// (misma regla que el plan nutricional: medición oficial o check-in). No escribe nada.
// `useDatosCardio(atletaId, { cache })`: el atleta usa cache = true (funciona sin señal con la última
// copia guardada); el entrenador lo lee directo. Estados: { cargando, datos: { sexo, edad, pesoKg } | null }.
// Un dato que falta llega como null: estimarCalorias dice cuál falta en vez de inventarlo.
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { cargarPesoReciente } from './cargarPesoReciente'
import { cargarConCache } from './cacheOffline'
import { edadEnFecha } from './cumpleanos'
import { fechaLocalISO } from './fechas'

export async function cargarDatosCardio(atletaId) {
  const [perfil, peso] = await Promise.all([
    supabase.from('profiles').select('sexo, fecha_nacimiento').eq('id', atletaId).maybeSingle(),
    cargarPesoReciente(atletaId),
  ])
  if (perfil.error || peso.error) return { error: perfil.error ?? new Error(peso.error) }
  const nacimiento = perfil.data?.fecha_nacimiento ?? null
  return {
    sexo: perfil.data?.sexo ?? null,
    edad: nacimiento ? edadEnFecha(nacimiento, fechaLocalISO()) : null,
    pesoKg: peso.peso ?? null,
  }
}

export function useDatosCardio(atletaId, { cache = false } = {}) {
  const [estado, setEstado] = useState({ cargando: true, datos: null })

  useEffect(() => {
    if (!atletaId) return undefined
    let cancelado = false
    const cargar = cache
      ? cargarConCache(atletaId, 'datos-cardio', () => cargarDatosCardio(atletaId))
      : cargarDatosCardio(atletaId)
    cargar.then((r) => {
      if (cancelado) return
      // Si falla la lectura, se muestra «sin datos» (estimarCalorias avisa qué falta); no se bloquea la pantalla.
      setEstado({ cargando: false, datos: r.error ? null : { sexo: r.sexo, edad: r.edad, pesoKg: r.pesoKg } })
    })
    return () => { cancelado = true }
  }, [atletaId, cache])

  return estado
}
