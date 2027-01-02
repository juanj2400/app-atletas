// Nombre libre para la copia de una base: «X (copia)», «X (copia 2)»… (máx. 80, como el CHECK de la base).
export function nombreCopia(nombre, existentes) {
  const usados = new Set(existentes.map((n) => n.trim().toLowerCase()))
  for (let i = 1; ; i++) {
    const sufijo = i === 1 ? ' (copia)' : ` (copia ${i})`
    const candidato = `${nombre.trim().slice(0, 80 - sufijo.length).trim()}${sufijo}`
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
}
