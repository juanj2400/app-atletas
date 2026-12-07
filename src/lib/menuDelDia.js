// =====================================================================
// src/lib/menuDelDia.js — el MENÚ del atleta se ajusta al objetivo del DÍA (funciones PURAS).
//
// El entrenador arma el menú con los macros BASE del plan (`calorias_objetivo`). Pero el plan puede pedir menos en los
// días libres (sin entreno ni trabajo: `reduccion_dias_libres_pct`, que SOLO quita carbohidratos; proteína y grasas no
// se tocan). `objetivoDeFecha` ya calcula ese objetivo, pero el menú no cambiaba. Aquí se recalculan los gramos con el
// MISMO motor del entrenador (`calcularGramos` de dieta.js). Se corre dos veces (macros base y macros del día) y a cada
// alimento se le aplica la DIFERENCIA entre las dos corridas sobre los gramos que dejó el entrenador: así se conservan
// sus retoques y el redondeo que usó, y el motor compensa lo indirecto (si baja el arroz baja algo de proteína, y sube un
// poco el pollo para que la proteína siga igual). Los alimentos con gramos fijos o sin macros no se tocan.
// Es un cálculo al mostrar: no se guarda nada.
// =====================================================================
import { MACROS, calcularGramos, macroAsignado, objetivoDePlan, pesosDeComidas } from './dieta'
import { objetivoDeFecha, tablaSemana } from './planNutricional'

const MARGEN_G = 0.5 // diferencia de macros (en g) por debajo de la cual se considera que no cambió

// Aplica a `comidas` (de `armarComidas`) el objetivo del día `objetivoDia` = { proteina, carbohidratos, grasas } y
// devuelve comidas nuevas (no muta). Los alimentos cambiados traen `ajusteDia: { antes }` (gramos del menú base).
// Sin plan con macros, o si el día no cambia ningún macro, devuelve las mismas comidas.
export function ajustarMenuAlObjetivo(comidas, plan, objetivoDia) {
  const base = objetivoDePlan(plan)
  if (!base || !objetivoDia || comidas.length === 0) return comidas
  if (!MACROS.some((m) => Math.abs(Number(objetivoDia[m.clave]) - base[m.clave]) > MARGEN_G)) return comidas

  // Misma forma que el borrador del entrenador: clave por comida/alimento, gramos como texto con coma.
  const borrador = comidas.map((c) => ({
    clave: c.id,
    peso: String(c.pesoReparto ?? 1).replace('.', ','),
    alimentos: c.alimentos.map((a) => ({ ...a, clave: a.id, cantidad: String(a.cantidad).replace('.', ',') })),
  }))
  const objetivo = { proteina: Number(objetivoDia.proteina), carbohidratos: Number(objetivoDia.carbohidratos), grasas: Number(objetivoDia.grasas) }
  const pesos = pesosDeComidas(borrador)
  const gDia = calcularGramos({ comidas: borrador, objetivo, pesos, paso: 1 }).gramos
  const gBase = calcularGramos({ comidas: borrador, objetivo: base, pesos, paso: 1 }).gramos

  return comidas.map((c) => ({
    ...c,
    alimentos: c.alimentos.map((a) => {
      if (gDia[a.id] === undefined || gBase[a.id] === undefined || !a.base) return a
      const nuevo = Math.max(1, Math.round(Number(a.cantidad) + gDia[a.id] - gBase[a.id]))
      if (nuevo === Number(a.cantidad)) return a
      const b = a.base
      return {
        ...a,
        cantidad: nuevo,
        asignado: {
          calorias: macroAsignado(b.calorias, nuevo), proteina: macroAsignado(b.proteina_g, nuevo),
          carbohidratos: macroAsignado(b.carbohidratos_g, nuevo), grasas: macroAsignado(b.grasas_g, nuevo),
        },
        ajusteDia: { antes: Number(a.cantidad) },
      }
    }),
  }))
}

// El menú de `fechaISO` ajustado a su objetivo (lo normal: el menú base tal cual; en día libre con reducción, menos carbos).
export function menuDelDia(comidas, plan, fechaISO) {
  if (!plan) return comidas
  return ajustarMenuAlObjetivo(comidas, plan, objetivoDeFecha(plan, fechaISO))
}

// El menú del día MÁS EXIGENTE de la semana (el de menos calorías): un cambio «de hoy en adelante» debe caber también
// ahí, porque mañana puede ser un día libre aunque hoy sea de entreno.
export function menuMasEstricto(comidas, plan) {
  if (!plan) return comidas
  const dias = tablaSemana(plan).dias
  if (dias.length === 0) return comidas
  const menor = dias.reduce((a, d) => (d.kcal < a.kcal ? d : a), dias[0])
  return ajustarMenuAlObjetivo(comidas, plan, menor)
}
