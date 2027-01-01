// Pitido corto sin archivos de audio. Los teléfonos solo dejan sonar si el audio se creó en un toque:
// llamar `prepararSonido` al pulsar «Guardar serie». Si el navegador no puede, no hace nada.
let contexto = null

export function prepararSonido() {
  try {
    const Audio = window.AudioContext ?? window.webkitAudioContext
    if (!Audio) return
    contexto ??= new Audio()
    contexto.resume?.().catch(() => {})
  } catch { /* sin sonido */ }
}

export function pitar() {
  if (!contexto) return
  try {
    for (const inicio of [0, 0.25]) {
      const tono = contexto.createOscillator()
      const volumen = contexto.createGain()
      tono.frequency.value = 880
      volumen.gain.value = 0.25
      tono.connect(volumen).connect(contexto.destination)
      tono.start(contexto.currentTime + inicio)
      tono.stop(contexto.currentTime + inicio + 0.15)
    }
  } catch { /* sin sonido */ }
}
