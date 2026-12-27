// =====================================================================
// src/lib/filtrosEjercicio.js — categorías para filtrar la biblioteca. Funciones puras.
//
//  - Básicos: los que el entrenador marcó en «Básico de» (exercises.basico_de).
//  - Aislados: tipo_ejercicio = 'aislado', sin contar estiramientos ni movilidad.
//  - Estiramientos: grupo «Estiramiento» o «Movilidad» (migración 66).
//  - Halterofilia: tipo_ejercicio = 'halterofilia'.
//  - Pliometría: grupo «Pliometría» (migración 81) o un salto reconocido por el nombre
//    (así «Salto al cajón» aparece sin cambiarle el grupo, que usa el volumen).
// Las categorías no se excluyen: un salto aislado sale en Aislados y en Pliometría.
// =====================================================================
const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const esEstiramiento = (e) => ['estiramiento', 'movilidad'].includes(sinTildes(e.grupo_muscular))
const esPliometrico = (e) => sinTildes(e.grupo_muscular) === 'pliometria' || /(salto|jump|burpee|pliometr)/.test(sinTildes(e.nombre))

export const CATEGORIAS = [
  { valor: '', etiqueta: 'Todos', cumple: () => true },
  { valor: 'basicos', etiqueta: 'Básicos', cumple: (e) => Boolean(e.basico_de) },
  { valor: 'aislados', etiqueta: 'Aislados', cumple: (e) => e.tipo_ejercicio === 'aislado' && !esEstiramiento(e) },
  { valor: 'halterofilia', etiqueta: 'Halterofilia', cumple: (e) => e.tipo_ejercicio === 'halterofilia' },
  { valor: 'estiramientos', etiqueta: 'Estiramientos', cumple: esEstiramiento },
  { valor: 'pliometria', etiqueta: 'Pliometría', cumple: esPliometrico },
]

export const enCategoria = (ejercicio, valor) => (CATEGORIAS.find((c) => c.valor === valor) ?? CATEGORIAS[0]).cumple(ejercicio)
