// =====================================================================
// src/lib/nombresDia.js — nombres de los días de una rutina.
// Funciones puras (no tocan la pantalla ni la base de datos):
//   - NOMBRES_DIA_PREDEFINIDOS: lista para el desplegable del editor.
//   - sugerirTituloDia(): arma un título inicial según los ejercicios del día
//     (halterofilia / fuerza / hipertrofia). El entrenador siempre puede editarlo.
// Los criterios (palabras clave por nombre de ejercicio) son propios y sencillos:
// se pueden ajustar en las constantes de abajo.
// =====================================================================
import { bloqueDe } from './bloques'

export const MAX_LARGO_NOMBRE_DIA = 80

// Desplegable de nombres preestablecidos (grupos para que la lista sea fácil de recorrer).
export const NOMBRES_DIA_PREDEFINIDOS = [
  { grupo: 'Por zona del cuerpo', nombres: ['Pierna', 'Tren inferior', 'Tren superior', 'Torso', 'Cuerpo completo', 'Core y estabilidad'] },
  { grupo: 'Por patrón de movimiento', nombres: ['Empuje (pecho, hombro, tríceps)', 'Tirón (espalda, bíceps)', 'Cadena posterior', 'Pecho y espalda', 'Hombro y brazos'] },
  { grupo: 'Por enfoque', nombres: ['Halterofilia', 'Fuerza', 'Hipertrofia', 'Halterofilia + hipertrofia', 'Técnica y movilidad', 'Descarga'] },
]

// Quita tildes y mayúsculas para comparar nombres ("Envión" = "envion").
const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// "Día 2" + "Pierna" -> "Día 2 · Pierna"  (mismo formato que el ejemplo del editor)
export const nombreConNumero = (numero, texto) => `Día ${numero} · ${texto}`

// Nombre para la COPIA de un día que se agrega al final de la rutina (`numero` = su posición nueva).
// "Día 2 · Pierna" -> "Día 5 · Pierna"; "Día 2" -> "Día 5"; "Pierna" -> "Día 5 · Pierna".
// Siempre cabe en MAX_LARGO_NOMBRE_DIA y nunca repite el número del original.
export function nombreParaCopia(nombre, numero) {
  const resto = String(nombre ?? '').replace(/^\s*d[ií]a\s*\d+\s*[·\-–:.]?\s*/i, '').trim()
  const completo = resto ? nombreConNumero(numero, resto) : `Día ${numero}`
  return completo.slice(0, MAX_LARGO_NOMBRE_DIA).trim()
}

// ¿El nombre actual es genérico ("Día 3", "dia", vacío)? Solo entonces se puede reemplazar sin preguntar.
export const esNombreGenerico = (nombre) => /^\s*(d[ií]a)?\s*\d*\s*$/i.test(nombre ?? '')

// Énfasis de halterofilia según los nombres: arranque (snatch) y/o cargada y envión (clean & jerk).
function enfasisHalterofilia(filas) {
  let snatch = 0
  let cleanJerk = 0
  for (const f of filas) {
    const n = normalizar(f.exercises?.nombre)
    if (/arranque|snatch/.test(n)) snatch += 1
    else if (/cargada|clean|envion|jerk/.test(n)) cleanJerk += 1
  }
  if (snatch === 0 && cleanJerk === 0) return 'Halterofilia'
  if (snatch > 0 && cleanJerk > 0) return 'Snatch + Clean & Jerk'
  return snatch > 0 ? 'Snatch' : 'Clean & Jerk'
}

// Levantamientos de fuerza reconocidos, en el orden en que se muestran.
const LEVANTAMIENTOS = [
  { nombre: 'Sentadilla', patron: /sentadilla|squat/ },
  { nombre: 'Press banca', patron: /press de banca|press banca|bench/ },
  { nombre: 'Peso muerto', patron: /peso muerto|deadlift/ },
  { nombre: 'Press militar', patron: /press militar|press de hombro|overhead press/ },
]

function enfasisFuerza(filas) {
  const nombres = LEVANTAMIENTOS
    .filter((l) => filas.some((f) => l.patron.test(normalizar(f.exercises?.nombre))))
    .map((l) => l.nombre)
  return nombres.length > 0 ? nombres.slice(0, 2).join(' + ') : 'Fuerza'
}

// Hipertrofia: el grupo muscular que más se repite (hasta 2). "Cuerpo completo" no cuenta como grupo
// y "Pecho/Tríceps" cuenta una vez para cada grupo. Se muestra con tildes, tal como está en la biblioteca.
function enfasisHipertrofia(filas) {
  const cuenta = new Map() // clave sin tildes -> { texto, n }
  for (const f of filas) {
    for (const parte of String(f.exercises?.grupo_muscular ?? '').split('/')) {
      const texto = parte.trim().toLowerCase()
      const clave = normalizar(texto)
      if (!clave || clave === 'cuerpo completo') continue
      cuenta.set(clave, { texto, n: (cuenta.get(clave)?.n ?? 0) + 1 })
    }
  }
  const grupos = [...cuenta.values()].sort((a, b) => b.n - a.n).slice(0, 2).map((g) => g.texto)
  return grupos.length > 0 ? `Hipertrofia ${grupos.join(' y ')}` : 'Hipertrofia'
}

// Título sugerido para un día a partir de sus ejercicios (cada fila trae `exercises` con
// nombre, grupo_muscular y tipo_ejercicio; y `bloque` si la rutina es híbrida).
// Ejemplo: arranque + sentadilla + remo/dominadas -> "Snatch + Sentadilla + Hipertrofia espalda".
// Devuelve '' si no hay ejercicios y tampoco hay objetivo de la rutina que sirva de respaldo.
export function sugerirTituloDia(filas, { hibrido = false, numero = null, objetivo = '' } = {}) {
  const lista = [...(filas ?? [])].sort((a, b) => a.orden - b.orden)
  const esHalterofilia = (f) => (hibrido && bloqueDe(f) === 'halterofilia') || f.exercises?.tipo_ejercicio === 'halterofilia'
  const halterofilia = lista.filter(esHalterofilia)
  const resto = lista.filter((f) => !esHalterofilia(f))
  const fuerza = resto.filter((f) => f.exercises?.tipo_ejercicio === 'fuerza')
  const hipertrofia = resto.filter((f) => f.exercises?.tipo_ejercicio !== 'fuerza')

  const partes = []
  if (halterofilia.length > 0) partes.push(enfasisHalterofilia(halterofilia))
  if (fuerza.length > 0) partes.push(enfasisFuerza(fuerza))
  if (hipertrofia.length > 0) partes.push(enfasisHipertrofia(hipertrofia))

  let texto = partes.join(' + ')
  if (!texto) texto = String(objetivo ?? '').trim() // respaldo: el enfoque general de la rutina
  if (!texto) return ''
  if (texto.length > MAX_LARGO_NOMBRE_DIA - 10) texto = `${texto.slice(0, MAX_LARGO_NOMBRE_DIA - 11).trimEnd()}…`
  return numero ? nombreConNumero(numero, texto) : texto
}
