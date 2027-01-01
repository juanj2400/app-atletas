// Marcas de partida de arranque y envión a partir de los récords del atleta (`v_athlete_prs`). Puro.
// Solo cuentan los ejercicios competitivos (según su nombre) y sin pausa.
import { papelPorDefecto } from './planCompetencia.js'

const LEVANTAMIENTOS = { arranque: /arranque|snatch/i, envion: /envi[oó]n|jerk/i }

export function marcasDeRecords(records) {
  const salida = { arranque: null, envion: null }
  for (const r of records ?? []) {
    if (r.con_pausa || papelPorDefecto({ exercises: { nombre: r.ejercicio } }) !== 'competitivo') continue
    const clave = Object.keys(LEVANTAMIENTOS).find((k) => LEVANTAMIENTOS[k].test(r.ejercicio))
    const kg = Number(r.e1rm_kg ?? (r.repeticiones === 1 ? r.peso_kg : 0))
    if (clave && kg > (salida[clave]?.kg ?? 0)) salida[clave] = { kg, peso: Number(r.peso_kg), reps: r.repeticiones, fecha: r.fecha_pr, ejercicio: r.ejercicio }
  }
  return salida
}
