// =====================================================================
// src/lib/rangosReps.js — rangos de repeticiones de REFERENCIA para armar una rutina.
//
// El editor ofrece estos rangos en una lista desplegable agrupada; al elegir uno se rellenan las
// "Reps mín." y "Reps máx." (que siguen editables para cualquier otro valor).
//
// Base: el continuo repeticiones–objetivo de las guías de entrenamiento de fuerza (ACSM, 2009,
// «Progression models in resistance training for healthy adults»: fuerza y potencia con cargas
// altas y pocas repeticiones, hipertrofia ~6–12, resistencia muscular con repeticiones altas)
// y la práctica habitual de halterofilia (movimientos olímpicos con series cortas de 1–3 reps).
// Los rangos concretos son CRITERIO DE REFERENCIA, no una norma: ajústalos según el atleta.
// Son funciones/constantes puras (sin pantalla ni base de datos).
// =====================================================================

export const GRUPOS_RANGOS_REPS = [
  {
    grupo: 'Halterofilia y potencia',
    rangos: [
      { min: 1, max: 3, texto: 'Halterofilia pesada (arrancada, envión)' },
      { min: 2, max: 4, texto: 'Técnica y velocidad olímpica' },
      { min: 3, max: 6, texto: 'Potencia (saltos, lanzamientos, tirones)' },
    ],
  },
  {
    grupo: 'Fuerza · ejercicios compuestos',
    rangos: [
      { min: 1, max: 5, texto: 'Fuerza máxima (sentadilla, peso muerto, press)' },
      { min: 3, max: 5, texto: 'Fuerza' },
      { min: 4, max: 6, texto: 'Fuerza–hipertrofia' },
      { min: 5, max: 8, texto: 'Compuestos base de volumen' },
    ],
  },
  {
    grupo: 'Musculación (hipertrofia)',
    rangos: [
      { min: 6, max: 10, texto: 'Hipertrofia con carga alta' },
      { min: 8, max: 12, texto: 'Hipertrofia clásica' },
      { min: 10, max: 15, texto: 'Aislamiento y máquinas' },
    ],
  },
  {
    grupo: 'Resistencia muscular',
    rangos: [
      { min: 12, max: 15, texto: 'Resistencia moderada' },
      { min: 15, max: 20, texto: 'Resistencia muscular' },
      { min: 20, max: 30, texto: 'Resistencia alta (core, accesorios ligeros)' },
    ],
  },
]

// Valor del <option>: "8-12"
export const claveRango = (min, max) => `${min}-${max}`

// Texto de la opción: "8–12 reps · Hipertrofia clásica"
export const etiquetaRango = (r) => `${r.min}–${r.max} reps · ${r.texto}`

// ¿Los números escritos coinciden con algún rango de referencia? Devuelve su clave o '' ("Personalizado").
// Un mismo rango puede estar en dos grupos con otro nombre: la clave es solo "min-max", por eso
// el listado no repite ninguno (se comprueba en las pruebas).
export function claveRangoDe(min, max) {
  for (const g of GRUPOS_RANGOS_REPS) {
    if (g.rangos.some((r) => r.min === min && r.max === max)) return claveRango(min, max)
  }
  return ''
}

// "8-12" -> { min: 8, max: 12 } (o null si no es una clave válida)
export function rangoDeClave(clave) {
  const m = /^(\d+)-(\d+)$/.exec(String(clave))
  return m ? { min: Number(m[1]), max: Number(m[2]) } : null
}
