// =====================================================================
// src/lib/implementos.js — con qué se hace un ejercicio y el salto de carga que se sugiere.
// Funciones/constantes puras. Los mismos valores están en el CHECK de exercises.implemento
// (migración 40).
//
// El salto es solo una SUGERENCIA al agregar el ejercicio a una rutina: queda guardado en
// routine_exercises.incremento_kg y el entrenador puede cambiarlo a mano (botones o campo de
// «Cargas»). Un ejercicio sin implemento conserva el salto de siempre (2,5 kg).
// Los saltos son criterio práctico de gimnasio (poleas y máquinas suben de 5 kg en 5 kg;
// discos, barra y mancuernas en 2,5 kg), no una norma: se pueden ajustar aquí.
// =====================================================================
export const SALTO_POR_DEFECTO_KG = 2.5

export const IMPLEMENTOS = [
  { valor: 'barra', etiqueta: 'Barra', salto: 2.5 },
  { valor: 'mancuernas', etiqueta: 'Mancuernas', salto: 2.5 },
  { valor: 'polea', etiqueta: 'Polea', salto: 5 },
  { valor: 'maquina', etiqueta: 'Máquina', salto: 5 },
  { valor: 'disco', etiqueta: 'Disco', salto: 2.5 },
  { valor: 'peso_corporal', etiqueta: 'Peso corporal (lastre)', salto: 2.5 },
  { valor: 'otro', etiqueta: 'Otro', salto: 2.5 },
]

const buscar = (valor) => IMPLEMENTOS.find((i) => i.valor === valor) ?? null

// Salto sugerido en kg. null/undefined/desconocido -> 2,5.
export const saltoDeImplemento = (implemento) => buscar(implemento)?.salto ?? SALTO_POR_DEFECTO_KG

// "Polea" (o "Sin clasificar" si no hay implemento)
export const etiquetaImplemento = (implemento) => buscar(implemento)?.etiqueta ?? 'Sin clasificar'

// "Polea · salto sugerido 5 kg" (null si no hay implemento: no se inventa nada)
export function textoSaltoSugerido(implemento) {
  const i = buscar(implemento)
  if (!i) return null
  return `${i.etiqueta} · salto sugerido ${String(i.salto).replace('.', ',')} kg`
}
