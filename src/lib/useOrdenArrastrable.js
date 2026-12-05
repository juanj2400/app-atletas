// =====================================================================
// useOrdenArrastrable — permite ordenar una lista vertical ARRASTRANDO un asa (con dedo o ratón) o con el
// teclado (↑/↓ sobre el asa). No usa librerías: eventos de puntero + `transform`.
//
// Uso: `const { orden, propsDe } = useOrdenArrastrable({ ids, activo, alSoltar })`
//   ids       ids de los elementos, en el orden que llega de la base de datos.
//   activo    false = no hace nada (`propsDe` devuelve null).
//   alSoltar  async (idsNuevos) => boolean. Se llama al soltar (o al mover con teclado) con el orden nuevo;
//             si devuelve false (falló el guardado), la lista vuelve al orden anterior.
// Devuelve `orden` (ids en el orden que se debe dibujar, ya con el cambio puesto mientras se guarda) y
// `propsDe(id)` con { refLi, estilo, arrastrando, asa } para pintar cada elemento:
//   refLi/estilo → al <li>;  asa → al botón-asa (touch-action: none solo ahí, así el resto de la pantalla
//   se sigue desplazando con el dedo);  arrastrando → true para el que se está moviendo.
// Mientras se arrastra, la pantalla se desplaza sola si el puntero se acerca al borde de arriba o de abajo.
// El orden en el DOM NO cambia durante el arrastre (solo se mueven con transform); al soltar se guarda.
// =====================================================================
import { useEffect, useRef, useState } from 'react'
import { destinoDeArrastre, desplazamientoDe, moverElemento } from './ordenArrastre'

const BORDE_SCROLL = 90 // px del borde de la pantalla donde la lista empieza a desplazarse sola
const PASO_SCROLL = 14  // px por fotograma

export default function useOrdenArrastrable({ ids, activo, alSoltar }) {
  const firma = ids.join('|')
  const [orden, setOrden] = useState(ids)
  const [firmaVista, setFirmaVista] = useState(firma)
  // Si la lista que llega cambia (se recargó la rutina, se quitó o agregó uno), se toma como orden nuevo.
  if (firma !== firmaVista) { setFirmaVista(firma); setOrden(ids) }

  const [arrastre, setArrastre] = useState(null) // { id, dy, desde, hasta, rects } mientras se arrastra
  const lis = useRef(new Map())
  const asas = useRef(new Map())
  const sesion = useRef(null)
  const enfocar = useRef(null)
  const alSoltarRef = useRef(alSoltar)
  useEffect(() => { alSoltarRef.current = alSoltar })

  // Después de mover con el teclado, el asa recupera el foco (al reordenar el DOM podría perderse).
  useEffect(() => {
    if (enfocar.current) {
      asas.current.get(enfocar.current)?.focus()
      enfocar.current = null
    }
  }, [orden])

  async function confirmar(nuevo, anterior) {
    setOrden(nuevo)
    let ok = false
    try {
      ok = await alSoltarRef.current(nuevo)
    } catch {
      ok = false
    }
    if (ok === false) setOrden(anterior)
  }

  function actualizar() {
    const s = sesion.current
    if (!s) return
    const dy = s.ultimoY + window.scrollY - s.inicioY
    setArrastre({ id: s.id, dy, desde: s.desde, hasta: destinoDeArrastre(s.rects, s.desde, dy), rects: s.rects })
  }

  function desplazarSola() {
    const s = sesion.current
    if (!s || s.raf) return
    const paso = () => {
      s.raf = 0
      if (sesion.current !== s) return
      let d = 0
      if (s.ultimoY < BORDE_SCROLL) d = -PASO_SCROLL
      else if (s.ultimoY > window.innerHeight - BORDE_SCROLL) d = PASO_SCROLL
      if (d !== 0) {
        window.scrollBy(0, d)
        actualizar()
        s.raf = requestAnimationFrame(paso)
      }
    }
    s.raf = requestAnimationFrame(paso)
  }

  function iniciar(id, e) {
    if (!activo || sesion.current || orden.length < 2) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const desde = orden.indexOf(id)
    if (desde < 0) return
    const rects = orden.map((x) => {
      const r = lis.current.get(x)?.getBoundingClientRect()
      return r ? { top: r.top + window.scrollY, height: r.height } : { top: 0, height: 0 }
    })
    e.currentTarget.setPointerCapture?.(e.pointerId)
    sesion.current = { id, desde, rects, inicioY: e.clientY + window.scrollY, ultimoY: e.clientY, pointerId: e.pointerId, raf: 0 }
    setArrastre({ id, dy: 0, desde, hasta: desde, rects })
  }

  function mover(e) {
    const s = sesion.current
    if (!s || e.pointerId !== s.pointerId) return
    s.ultimoY = e.clientY
    actualizar()
    desplazarSola()
  }

  function soltar(e) {
    const s = sesion.current
    if (!s || e.pointerId !== s.pointerId) return
    if (s.raf) cancelAnimationFrame(s.raf)
    sesion.current = null
    e.currentTarget.releasePointerCapture?.(s.pointerId)
    const dy = s.ultimoY + window.scrollY - s.inicioY
    const hasta = destinoDeArrastre(s.rects, s.desde, dy)
    setArrastre(null)
    if (e.type !== 'pointercancel' && hasta !== s.desde) confirmar(moverElemento(orden, s.desde, hasta), orden)
  }

  function teclado(id, e) {
    if (!activo) return
    const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (delta === 0) return
    e.preventDefault()
    const desde = orden.indexOf(id)
    const hasta = desde + delta
    if (desde < 0 || hasta < 0 || hasta >= orden.length) return
    enfocar.current = id
    confirmar(moverElemento(orden, desde, hasta), orden)
  }

  function propsDe(id) {
    if (!activo) return null
    const indice = orden.indexOf(id)
    let estilo = { transition: 'transform 150ms ease' }
    let arrastrando = false
    if (arrastre) {
      if (arrastre.id === id) {
        arrastrando = true
        estilo = { transform: `translateY(${arrastre.dy}px)`, transition: 'none' }
      } else {
        const d = desplazamientoDe(arrastre.rects, arrastre.desde, arrastre.hasta, indice)
        estilo = { transform: d ? `translateY(${d}px)` : undefined, transition: 'transform 150ms ease' }
      }
    }
    return {
      refLi: (el) => { if (el) lis.current.set(id, el); else lis.current.delete(id) },
      estilo,
      arrastrando,
      asa: {
        ref: (el) => { if (el) asas.current.set(id, el); else asas.current.delete(id) },
        onPointerDown: (e) => iniciar(id, e),
        onPointerMove: mover,
        onPointerUp: soltar,
        onPointerCancel: soltar,
        onKeyDown: (e) => teclado(id, e),
        style: { touchAction: 'none' },
      },
    }
  }

  return { orden, propsDe }
}
