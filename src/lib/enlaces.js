// =====================================================================
// enlaces — utilidades puras para enlaces externos.
// Regla (AGENTS.md §5): los enlaces externos (`video_url`) solo se abren si empiezan por http:// o https://.
// La base ya lo exige con un CHECK; esto es la segunda barrera en pantalla.
// =====================================================================
const ENLACE_WEB = /^https?:\/\/\S+$/i

// true si el texto es un enlace http(s) utilizable
export function esEnlaceWeb(valor) {
  return typeof valor === 'string' && ENLACE_WEB.test(valor.trim())
}
