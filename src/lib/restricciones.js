// =====================================================================
// src/lib/restricciones.js — articulaciones que el asistente debe cuidar. Funciones puras.
//
// La biblioteca no guarda contraindicaciones: se deducen del NOMBRE del ejercicio. Es un
// filtro conservador de criterio propio, NO una valoración médica: el entrenador revisa
// siempre la rutina. Ajusta los patrones aquí.
// =====================================================================
const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const OLIMPICOS = 'arranque|snatch|envion|jerk|cargada|clean(?!.*sheet)'

export const ARTICULACIONES = [
  { valor: 'hombro', etiqueta: 'Hombro', alias: /hombro|manguito|supraespinoso|clavicula/,
    evita: /(press militar|press de hombro|push press|empuje de potencia|jerk|envion|arranque|snatch|sobre la cabeza|overhead|fondos|detras de la nuca|tras nuca|al menton|arnold|thruster|muscle.?up)/ },
  { valor: 'codo', etiqueta: 'Codo', alias: /codo|epicondil|epitrocle/,
    evita: /(press frances|rompecraneos|extension de triceps|extensiones de triceps|fondos|press cerrado|agarre cerrado|muscle.?up)/ },
  { valor: 'muneca', etiqueta: 'Muñeca', alias: /muneca|carpo|mano\b/,
    evita: new RegExp(`(^flexiones|curl de muneca|sentadilla frontal|front squat|thruster|plancha con|${OLIMPICOS})`) },
  { valor: 'lumbar', etiqueta: 'Zona lumbar', alias: /lumbar|espalda baja|hernia|disco|ciatic|columna/,
    evita: new RegExp(`(peso muerto|despegue|buenos dias|remo con barra|pendlay|t-bar|yates|sentadilla trasera|back squat|hiperextension|thruster|swing|tiron|${OLIMPICOS})`) },
  { valor: 'cadera', etiqueta: 'Cadera', alias: /cadera|ingle|pubis|psoas/,
    evita: new RegExp(`(hip thrust|sumo|zancada|bulgara|peso muerto|despegue|sentadilla profunda|pistol|copenhague|${OLIMPICOS})`) },
  { valor: 'rodilla', etiqueta: 'Rodilla', alias: /rodilla|menisco|ligamento cruzado|rotulian|patel/,
    evita: new RegExp(`(sentadilla|squat|zancada|bulgara|prensa de piernas|prensa con|extension de cuadriceps|pistol|salto|step-up|subida al cajon|burpee|nordico|nordic|thruster|${OLIMPICOS})`) },
  { valor: 'tobillo', etiqueta: 'Tobillo', alias: /tobillo|aquiles|\bpie\b|fascitis/,
    evita: new RegExp(`(salto|zancada|elevacion de talones|burpee|pistol|sentadilla profunda|step-up|subida al cajon|jerk|envion|arranque completo|cargada completa)`) },
]
// Con estas articulaciones el cardio queda siempre de bajo impacto.
export const SIN_IMPACTO = ['lumbar', 'cadera', 'rodilla', 'tobillo']

// Articulaciones marcadas que el ejercicio carga FUERTE («alta»), o por nombre mientras nadie lo haya revisado.
// Si el entrenador ya revisó el ejercicio (`articulaciones_revisadas`, migración 78) manda lo que marcó, no el nombre.
export const contraindicado = (ejercicio, zonas) => {
  if (ejercicio?.articulaciones_revisadas && Array.isArray(ejercicio.articulaciones)) {
    return ejercicio.articulaciones.some((a) => a.carga === 'alta' && zonas?.includes(a.articulacion))
  }
  const nombre = sinTildes(ejercicio?.nombre)
  return ARTICULACIONES.some((a) => zonas?.includes(a.valor) && a.evita.test(nombre))
}

// Articulaciones marcadas donde el ejercicio carga a nivel MEDIO (se permite, pero se avisa). Solo con ejercicio revisado.
export function cargaMediaEn(ejercicio, zonas) {
  if (!ejercicio?.articulaciones_revisadas || !Array.isArray(ejercicio.articulaciones)) return []
  return ejercicio.articulaciones.filter((a) => a.carga === 'media' && zonas?.includes(a.articulacion))
    .map((a) => ARTICULACIONES.find((z) => z.valor === a.articulacion)?.etiqueta ?? a.articulacion)
}

// Punto de partida para revisar un ejercicio: lo que el filtro por nombre ya descartaba, como carga «alta».
export const propuestaPorNombre = (ejercicio) => {
  const nombre = sinTildes(ejercicio?.nombre)
  return ARTICULACIONES.filter((a) => a.evita.test(nombre)).map((a) => ({ articulacion: a.valor, carga: 'alta' }))
}

// Sugerencia a partir de las lesiones ACTIVAS (athlete_injuries.zona es texto libre).
export function zonasDeLesiones(lesiones) {
  const textos = (lesiones ?? []).filter((l) => !l.fecha_fin).map((l) => sinTildes(l.zona))
  return ARTICULACIONES.filter((a) => textos.some((t) => a.alias.test(t))).map((a) => a.valor)
}
