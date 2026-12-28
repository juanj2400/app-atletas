// =====================================================================
// src/lib/filtrosEjercicio.js — categorías para filtrar la biblioteca. Funciones puras.
//
// Cada ejercicio cae en UNA sola categoría (las cuentas suman el total). Gana la primera:
//  1. Estiramientos: grupo «Estiramiento» o «Movilidad» (migración 66).
//  2. Pliometría: grupo «Pliometría» (migración 81) o un salto reconocido por el nombre.
//  3. Halterofilia: tipo_ejercicio = 'halterofilia'.
//  4. Aislados: tipo_ejercicio = 'aislado'.
//  5. Compuestos: todo lo demás (tipos 'compuesto' y 'fuerza').
// =====================================================================
const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function categoriaDe(e) {
  const grupo = sinTildes(e.grupo_muscular)
  if (grupo === 'estiramiento' || grupo === 'movilidad') return 'estiramientos'
  if (grupo === 'pliometria' || /(salto|jump|burpee|pliometr)/.test(sinTildes(e.nombre))) return 'pliometria'
  if (e.tipo_ejercicio === 'halterofilia') return 'halterofilia'
  return e.tipo_ejercicio === 'aislado' ? 'aislados' : 'compuestos'
}

export const CATEGORIAS = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'compuestos', etiqueta: 'Compuestos' },
  { valor: 'aislados', etiqueta: 'Aislados' },
  { valor: 'halterofilia', etiqueta: 'Halterofilia' },
  { valor: 'pliometria', etiqueta: 'Pliometría' },
  { valor: 'estiramientos', etiqueta: 'Estiramientos' },
].map((c) => ({ ...c, cumple: (e) => c.valor === '' || categoriaDe(e) === c.valor }))

export const enCategoria = (ejercicio, valor) => (CATEGORIAS.find((c) => c.valor === valor) ?? CATEGORIAS[0]).cumple(ejercicio)
