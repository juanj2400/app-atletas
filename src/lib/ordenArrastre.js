// =====================================================================
// src/lib/ordenArrastre.js — cuentas del arrastre vertical para ordenar una lista (sin React ni DOM).
//
// El hook `useOrdenArrastrable` mide la lista al empezar a arrastrar y usa estas funciones:
//   - `destinoDeArrastre`: en qué posición caería el elemento arrastrado según cuánto se movió.
//   - `desplazamientoDe`: cuántos píxeles se corre cada vecino para dejarle sitio (mientras se arrastra el DOM
//     no cambia de orden: solo se mueven con `transform`; al soltar se guarda el orden nuevo).
//   - `moverElemento`: la lista con un elemento cambiado de posición.
// `rects` = [{ top, height }] en el orden actual, con `top` en coordenadas de documento (incluye el scroll).
// =====================================================================

// Copia de `lista` con el elemento de la posición `desde` puesto en la posición `hasta`.
export function moverElemento(lista, desde, hasta) {
  const copia = [...lista]
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= copia.length || hasta >= copia.length) return copia
  const [elemento] = copia.splice(desde, 1)
  copia.splice(hasta, 0, elemento)
  return copia
}

// Posición (0..n-1) donde quedaría el elemento `desde` si se suelta tras moverlo `dy` píxeles hacia abajo
// (negativo = hacia arriba): cuenta cuántos de los otros tienen su mitad por encima del centro del arrastrado.
export function destinoDeArrastre(rects, desde, dy) {
  if (!rects[desde]) return desde
  const centro = rects[desde].top + rects[desde].height / 2 + dy
  let hasta = 0
  rects.forEach((r, i) => {
    if (i !== desde && r.top + r.height / 2 < centro) hasta += 1
  })
  return hasta
}

// Separación media entre elementos consecutivos (0 si hay menos de 2).
function holgura(rects) {
  if (rects.length < 2) return 0
  const primero = rects[0].top
  const ultimo = rects[rects.length - 1].top
  const sumaAlturas = rects.slice(0, -1).reduce((suma, r) => suma + r.height, 0)
  return Math.max(0, (ultimo - primero - sumaAlturas) / (rects.length - 1))
}

// Píxeles que se corre el elemento `indice` mientras `desde` se arrastra hacia la posición `hasta`.
export function desplazamientoDe(rects, desde, hasta, indice) {
  if (indice === desde || !rects[desde]) return 0
  const espacio = rects[desde].height + holgura(rects)
  if (hasta > desde && indice > desde && indice <= hasta) return -espacio
  if (hasta < desde && indice >= hasta && indice < desde) return espacio
  return 0
}
