// Micronutrientes por 100 g (migración 80). Metas diarias: DRI de las National Academies, adultos de 19 a 50 años.
// El sodio es un TOPE, no una meta. No cubre embarazo, lactancia ni condiciones médicas.
export const MICROS = [
  { campo: 'fibra_g', nombre: 'Fibra', unidad: 'g', hombre: 38, mujer: 25 },
  { campo: 'calcio_mg', nombre: 'Calcio', unidad: 'mg', hombre: 1000, mujer: 1000 },
  { campo: 'hierro_mg', nombre: 'Hierro', unidad: 'mg', hombre: 8, mujer: 18 },
  { campo: 'magnesio_mg', nombre: 'Magnesio', unidad: 'mg', hombre: 400, mujer: 310 },
  { campo: 'potasio_mg', nombre: 'Potasio', unidad: 'mg', hombre: 3400, mujer: 2600 },
  { campo: 'zinc_mg', nombre: 'Zinc', unidad: 'mg', hombre: 11, mujer: 8 },
  { campo: 'vitamina_c_mg', nombre: 'Vitamina C', unidad: 'mg', hombre: 90, mujer: 75 },
  { campo: 'vitamina_d_ug', nombre: 'Vitamina D', unidad: 'µg', hombre: 15, mujer: 15 },
  { campo: 'vitamina_b12_ug', nombre: 'Vitamina B12', unidad: 'µg', hombre: 2.4, mujer: 2.4 },
  { campo: 'folato_ug', nombre: 'Folato', unidad: 'µg', hombre: 400, mujer: 400 },
  { campo: 'sodio_mg', nombre: 'Sodio', unidad: 'mg', hombre: 2300, mujer: 2300, tope: true },
]
export const CAMPOS_MICROS = MICROS.map((m) => m.campo).join(', ')

export const claveAlimento = (nombre, estado) => `${String(nombre ?? '').trim().toLowerCase()}|${estado ?? 'n/a'}`

// filas: [{ gramos, micros }] (micros = fila de `foods` o undefined). Un dato vacío NO cuenta como cero:
// `conDato` dice cuántos alimentos lo tienen.
export function totalesMicros(filas) {
  return MICROS.map((m) => {
    const con = filas.filter((f) => f.micros?.[m.campo] != null)
    const total = con.reduce((t, f) => t + (Number(f.micros[m.campo]) * f.gramos) / 100, 0)
    return { ...m, total, conDato: con.length, alimentos: filas.length }
  })
}
